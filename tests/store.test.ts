import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MeridianStore, sanitizeExternalUrl } from '../server/store.ts';

function makeTempStore(): { store: MeridianStore; filePath: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-test-'));
  const filePath = path.join(dir, 'store.json');
  const store = new MeridianStore(filePath);
  return {
    store,
    filePath,
    cleanup: () => {
      try {
        store.flushNow();
      } catch {
        // ignore
      }
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup errors
      }
    },
  };
}

describe('MeridianStore persistence and security', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
  });

  it('sanitizes unsafe URLs and blocks SVG data URLs', () => {
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeExternalUrl('data:image/svg+xml,<svg/>'), '');
    assert.equal(sanitizeExternalUrl('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
    assert.equal(sanitizeExternalUrl('/api/media/abc.png'), '/api/media/abc.png');
    assert.equal(sanitizeExternalUrl('data:image/png;base64,iVBOR'), 'data:image/png;base64,iVBOR');
  });

  it('seeds catalog data and persists mutations across reloads', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    const alice = ctx.store.getOrCreateProfile('u-alice', 'Alice Builder', 'alice@example.com');
    const post = ctx.store.createPost(alice.uid, {
      caption: 'Launching v1 today #buildinpublic',
      media: [{ url: 'https://example.com/v1.jpg', type: 'image', alt: 'v1 launch' }],
      postKind: 'image',
      hashtags: ['buildinpublic'],
    });
    ctx.store.flushNow();

    const reloaded = new MeridianStore(ctx.filePath);
    assert.ok(reloaded.getState().profiles.some((p) => p.uid === 'u-alice'));
    assert.ok(reloaded.getState().posts.some((p) => p.id === post.id));
  });

  it('enforces post ownership on edit/delete, handles polls, comments, and hiding', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob');

    const post = ctx.store.createPost('u-alice', {
      caption: 'Which stack?',
      media: [],
      postKind: 'image',
      pollQuestion: 'Best backend?',
      pollOptions: ['Node', 'Go', 'Rust'],
    });

    // Bob cannot edit or delete Alice's post
    const badEdit = ctx.store.updatePost(post.id, 'u-bob', { caption: 'hacked' });
    assert.equal(badEdit.code, 403);
    const badDelete = ctx.store.deletePost(post.id, 'u-bob');
    assert.equal(badDelete.code, 403);

    // Voting changes cleanly without double-counting
    ctx.store.voteOnPostPoll(post.id, 'u-bob', 'opt-1');
    ctx.store.voteOnPostPoll(post.id, 'u-bob', 'opt-1');
    let updated = ctx.store.getState().posts.find((p) => p.id === post.id)!;
    assert.equal(updated.pollOptions?.[0].votes, 1);
    ctx.store.voteOnPostPoll(post.id, 'u-bob', 'opt-2');
    updated = ctx.store.getState().posts.find((p) => p.id === post.id)!;
    assert.equal(updated.pollOptions?.[0].votes, 0);
    assert.equal(updated.pollOptions?.[1].votes, 1);

    // Like, save, threaded comment reply
    const like = ctx.store.togglePostLike(post.id, 'u-bob');
    assert.deepEqual(like, { liked: true, likesCount: 1 });
    const save = ctx.store.togglePostSave(post.id, 'u-bob');
    assert.deepEqual(save, { saved: true, savesCount: 1 });
    const c1 = ctx.store.addPostComment(post.id, 'u-bob', 'Node is great!');
    assert.ok(c1);
    const reply = ctx.store.addPostComment(post.id, 'u-alice', 'Agreed!', c1.id);
    assert.equal(reply?.parentCommentId, c1.id);
    assert.equal(ctx.store.getPostComments(post.id).length, 2);

    // Hide post hides from Bob's bootstrap only
    ctx.store.hidePost('u-bob', post.id);
    assert.ok(!ctx.store.getBootstrapPayload('u-bob').posts.some((p) => p.id === post.id));
    assert.ok(ctx.store.getBootstrapPayload('u-alice').posts.some((p) => p.id === post.id));

    // Owner delete removes post and associated comments
    const del = ctx.store.deletePost(post.id, 'u-alice');
    assert.equal(del.ok, true);
    assert.equal(ctx.store.getPostComments(post.id).length, 0);
  });

  it('auto-publishes scheduled posts when due and hides drafts from others', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob');

    const draft = ctx.store.createPost('u-alice', {
      caption: 'Secret draft',
      media: [],
      postKind: 'image',
      status: 'draft',
    });
    const futureMs = Date.now() + 60_000;
    const sched = ctx.store.createPost('u-alice', {
      caption: 'Scheduled announcement',
      media: [],
      postKind: 'image',
      status: 'scheduled',
      scheduledForMs: futureMs,
    });

    assert.ok(!ctx.store.getBootstrapPayload('u-bob').posts.some((p) => p.id === draft.id));
    assert.ok(!ctx.store.getBootstrapPayload('u-bob').posts.some((p) => p.id === sched.id));
    assert.ok(ctx.store.getBootstrapPayload('u-alice').posts.some((p) => p.id === sched.id));

    const published = ctx.store.publishDueScheduledPosts(futureMs + 5_000);
    assert.equal(published.length, 1);
    assert.equal(published[0].id, sched.id);
    assert.ok(ctx.store.getBootstrapPayload('u-bob').posts.some((p) => p.id === sched.id));
  });

  it('enforces story close-friends visibility, viewer-list privacy, and deletion', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-friend', 'Friend');
    ctx.store.getOrCreateProfile('u-stranger', 'Stranger');
    ctx.store.getState().closeFriends['u-alice'] = ['u-friend'];

    const story = ctx.store.createStory('u-alice', {
      mediaType: 'text',
      caption: 'Close friends update',
      audience: 'close_friends',
    });

    assert.ok(ctx.store.getBootstrapPayload('u-friend').stories.some((s) => s.id === story.id));
    assert.ok(!ctx.store.getBootstrapPayload('u-stranger').stories.some((s) => s.id === story.id));

    ctx.store.recordStoryView(story.id, 'u-friend');
    assert.equal(ctx.store.getStoryViews(story.id, 'u-stranger').code, 403);
    assert.equal(ctx.store.getStoryViews(story.id, 'u-alice').views?.length, 1);

    assert.equal(ctx.store.deleteStory(story.id, 'u-stranger').code, 403);
    assert.equal(ctx.store.deleteStory(story.id, 'u-alice').ok, true);
  });

  it('handles private-account follow requests and hashtag following', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.updateProfile('u-alice', { isPrivate: true });
    ctx.store.getOrCreateProfile('u-bob', 'Bob');

    const res = ctx.store.followOrRequest('u-bob', 'u-alice');
    assert.equal(res.status, 'requested');
    assert.equal(ctx.store.getFollowerCount('u-alice'), 0);

    const pending = ctx.store.getState().followRequests.filter((r) => r.targetId === 'u-alice');
    assert.equal(pending.length, 1);
    assert.equal(ctx.store.respondToFollowRequest(pending[0].id, 'u-bob', 'accepted').code, 403);
    assert.equal(ctx.store.respondToFollowRequest(pending[0].id, 'u-alice', 'accepted').ok, true);
    assert.equal(ctx.store.getFollowerCount('u-alice'), 1);

    const tags1 = ctx.store.toggleFollowHashtag('u-bob', '#ClimateTech');
    assert.deepEqual(tags1, ['climatetech']);
    const tags2 = ctx.store.toggleFollowHashtag('u-bob', 'climatetech');
    assert.deepEqual(tags2, []);
  });

  it('enforces messaging participant access, replies, unread counts, and unsend', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob');
    ctx.store.getOrCreateProfile('u-eve', 'Eve');

    const conv = ctx.store.createConversation('u-alice', {
      type: 'direct',
      title: 'Project chat',
      memberUids: ['u-bob'],
    });

    const m1 = ctx.store.sendMessage(conv.id, 'u-alice', {
      kind: 'text',
      text: 'Hey Bob, ready to ship?',
    });
    assert.ok(m1.message);

    // Eve cannot read or send
    assert.equal(ctx.store.getMessages(conv.id, 'u-eve').code, 403);
    assert.equal(ctx.store.sendMessage(conv.id, 'u-eve', { kind: 'text', text: 'sneak' }).code, 403);

    // Unread count tracks properly
    assert.equal(ctx.store.listConversations('u-bob')[0].unreadCount, 1);
    ctx.store.markConversationRead(conv.id, 'u-bob');
    assert.equal(ctx.store.listConversations('u-bob')[0].unreadCount, 0);

    // Reply-to & reactions & unsend
    const m2 = ctx.store.sendMessage(conv.id, 'u-bob', {
      kind: 'text',
      text: 'Yes, shipping now!',
      replyToId: m1.message.id,
      replyToText: m1.message.text,
      replyToSender: 'Alice',
    });
    assert.equal(m2.message?.replyToId, m1.message.id);
    const rxn = ctx.store.reactToMessage(conv.id, m1.message.id, 'u-bob', '🔥');
    assert.equal(rxn?.['u-bob'], '🔥');

    assert.equal(ctx.store.deleteMessage(conv.id, m1.message.id, 'u-bob').code, 403);
    assert.equal(ctx.store.deleteMessage(conv.id, m1.message.id, 'u-alice').ok, true);
    const afterUnsend = ctx.store.getMessages(conv.id, 'u-bob').messages!;
    assert.equal(afterUnsend[0].text, 'This message was unsent.');
  });

  it('tracks real analytics, exports user data, and anonymizes on account deletion', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob');
    const post = ctx.store.createPost('u-alice', {
      caption: 'Analytics check',
      media: [],
      postKind: 'image',
    });
    const vid = ctx.store.createVideo('u-alice', { title: 'Demo reel' });
    ctx.store.incrementProfileView('u-alice');
    ctx.store.incrementVideoView(vid.id);
    ctx.store.incrementPostMetric(post.id, 'viewsCount');
    ctx.store.togglePostLike(post.id, 'u-bob');
    ctx.store.addRecentSearch('u-alice', 'robotics');

    const analytics = ctx.store.getAnalytics('u-alice');
    assert.equal(analytics.profileViews, 1);
    assert.equal(analytics.videoViews, 1);
    assert.equal(analytics.postViews, 1);
    assert.equal(analytics.totalLikes, 1);
    assert.equal(analytics.publishedCount, 1);
    assert.equal(analytics.reelCount, 1);

    const exported = ctx.store.exportUserData('u-alice');
    assert.equal(exported.posts.length, 1);
    assert.deepEqual(exported.recentSearches, ['robotics']);

    const conv = ctx.store.createConversation('u-alice', {
      type: 'direct',
      title: 'Shared',
      memberUids: ['u-bob'],
    });
    ctx.store.sendMessage(conv.id, 'u-alice', { kind: 'text', text: 'Private note' });

    const delStats = ctx.store.deleteUserAccount('u-alice');
    assert.equal(delStats.deletedPosts, 1);
    assert.equal(delStats.deletedVideos, 1);
    assert.ok(!ctx.store.getState().profiles.some((p) => p.uid === 'u-alice'));
    const sharedMsgs = ctx.store.getMessages(conv.id, 'u-bob').messages!;
    assert.equal(sharedMsgs[0].senderName, 'Deleted Account');
    assert.equal(sharedMsgs[0].text, '[Message removed]');
  });

  it('persists AI memory, startup builder blueprints, and workspace collaboration with access control', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-founder', 'Founder One');
    ctx.store.getOrCreateProfile('u-outsider', 'Outsider');

    // AI memory CRUD
    const mem = ctx.store.addAiMemory('u-founder', {
      category: 'strategy',
      title: 'ICP Focus',
      content: 'Seed-stage climate hardware teams',
    });
    assert.equal(ctx.store.listAiMemories('u-founder').length, 1);
    assert.equal(ctx.store.listAiMemories('u-outsider').length, 0);
    const updated = ctx.store.updateAiMemory('u-founder', mem.id, { content: 'Series A climate teams' });
    assert.equal(updated?.content, 'Series A climate teams');
    assert.equal(ctx.store.deleteAiMemory('u-outsider', mem.id), false);
    assert.equal(ctx.store.deleteAiMemory('u-founder', mem.id), true);

    // Startup builder persistence & progress
    const bp = ctx.store.saveStartupBuilderProject('u-founder', {
      title: 'GridPulse',
      ideaDescription: 'Predict feeder congestion for microgrids',
      problem: 'Outages cost SMEs thousands',
      targetAudience: 'Microgrid operators',
      businessModel: 'SaaS per substation',
    });
    assert.ok(bp.progressPercent > 0);
    assert.equal(ctx.store.listStartupBuilderProjects('u-founder').length, 1);
    assert.equal(ctx.store.deleteStartupBuilderProject('u-outsider', bp.id), false);

    // Workspace access control + tasks/docs/discussions
    const ws = ctx.store.createWorkspace('u-founder', {
      name: 'GridPulse Core',
      description: 'MVP sprint board',
      industry: 'Climate Tech',
    });
    const denied = ctx.store.addWorkspaceTask(ws.id, 'u-outsider', { title: 'Sneak task' });
    assert.equal(denied.code, 403);
    const added = ctx.store.addWorkspaceTask(ws.id, 'u-founder', { title: 'Ship API', priority: 'high' });
    assert.ok(added.task);
    const moved = ctx.store.updateWorkspaceTask(ws.id, added.task.id, 'u-founder', { status: 'done' });
    assert.equal(moved.task?.status, 'done');
    const doc = ctx.store.addWorkspaceDoc(ws.id, 'u-founder', {
      title: 'Architecture',
      content: 'Node + JSON atomic store',
    });
    assert.ok(doc.doc);
    const disc = ctx.store.addWorkspaceDiscussion(ws.id, 'u-founder', 'Sprint kickoff notes');
    assert.ok(disc.discussion);
    assert.equal(ctx.store.deleteWorkspace(ws.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteWorkspace(ws.id, 'u-founder').ok, true);
  });

  it('supports launches, investors, opportunities, marketplace orders, learning bookmarks, endorsements, preferences, search, and admin audit logs', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-maker', 'Maker');
    ctx.store.getOrCreateProfile('u-buyer', 'Buyer');

    // Launches
    const launch = ctx.store.createProductLaunch('u-maker', {
      title: 'SolarScope',
      tagline: 'Roof insolation analytics',
      description: 'Instant satellite shading reports for installers.',
      category: 'SaaS',
      stage: 'Beta',
    });
    assert.equal(launch.upvotes.length, 1);
    const up = ctx.store.toggleLaunchUpvote(launch.id, 'u-buyer');
    assert.equal(up?.upvotes.length, 2);
    const fb = ctx.store.addLaunchFeedback(launch.id, 'u-buyer', 5, 'Super crisp onboarding');
    assert.equal(fb?.feedback.length, 1);

    // Investor (starts unverified until admin approves)
    const inv = ctx.store.createInvestorProfile('u-maker', {
      name: 'Ada Investor',
      firm: 'Northstar Ventures',
      role: 'Partner',
      stages: ['Seed'],
      sectors: ['Climate'],
      checkSize: '$250k',
      regions: ['Global'],
      thesis: 'Software for physical infrastructure',
    });
    assert.equal(inv.verified, false);
    const verifiedInv = ctx.store.adminSetInvestorVerified('admin-1', 'admin@example.com', inv.id, true);
    assert.equal(verifiedInv?.verified, true);

    // Opportunity
    const opp = ctx.store.createOpportunityListing('u-maker', {
      title: 'Global Climate Hackathon',
      organization: 'OpenGrid',
      type: 'Hackathon',
      deadlineIso: '2027-03-01',
      location: 'Remote',
      region: 'Global',
      eligibility: 'Open to builders',
      summary: '48-hour clean energy sprint.',
      sourceUrl: 'https://example.com/hackathon',
    });
    assert.ok(opp.id);

    // Marketplace service + order + ownership check
    const svc = ctx.store.createMarketplaceService('u-maker', {
      title: 'MVP UX Audit',
      category: 'Graphic Design',
      description: 'Full funnel review and Figma fixes',
      priceUsd: 400,
      deliveryDays: 5,
    });
    const ord = ctx.store.createMarketplaceOrder('u-buyer', svc.id, 'Please review our signup flow');
    assert.ok(ord.order);
    const updatedOrd = ctx.store.updateMarketplaceOrderStatus(ord.order.id, 'u-maker', 'accepted');
    assert.equal(updatedOrd.order?.status, 'accepted');
    ctx.store.addMarketplaceReview(svc.id, 'u-buyer', 5, 'Actionable feedback');

    // Learning bookmark
    const lr = ctx.store.createLearningResource('u-maker', {
      title: 'Pricing Playbook',
      category: 'Business',
      format: 'Playbook',
      durationLabel: '8 min read',
      summary: 'How to price B2B pilots.',
      content: 'Start with measurable ROI.',
    });
    const bm = ctx.store.toggleLearningBookmark(lr.id, 'u-buyer');
    assert.equal(bm?.bookmarks.length, 1);

    // Endorsement & preferences
    const end1 = ctx.store.toggleSkillEndorsement('u-maker', 'u-buyer', 'Product Design');
    assert.equal(end1.endorsed, true);
    assert.equal(end1.count, 1);
    ctx.store.saveFeedPreferences('u-buyer', {
      topics: ['Climate', 'AI'],
      preferredRoles: ['Founder'],
      language: 'en',
      timeZone: 'UTC',
    });
    assert.deepEqual(ctx.store.getFeedPreferences('u-buyer').topics, ['Climate', 'AI']);

    // Global search
    const hits = ctx.store.globalSearch('SolarScope');
    assert.equal(hits.launches.length, 1);

    // Admin overview & audit log
    const overview = ctx.store.getAdminOverview();
    assert.ok(overview.stats.launches >= 1);
    assert.ok(overview.auditLogs.length >= 1);
    assert.ok(Array.isArray(overview.posts));
    assert.ok(Array.isArray(overview.videos));
    assert.ok(Array.isArray(overview.launches));
    assert.ok(Array.isArray(overview.services));
  });

  it('persists profile achievements, private contact vault, and rich bootstrap viewerData', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice Builder', 'alice@meridian.test');
    const updatedProfile = ctx.store.updateProfile('u-alice', {
      achievements: ['  Shipped v2 Telemetry  ', 'Raised $500k Pre-Seed', ''],
    });
    assert.deepEqual(updatedProfile.achievements, ['Shipped v2 Telemetry', 'Raised $500k Pre-Seed']);

    const contact = ctx.store.savePrivateContact('u-alice', {
      email: 'private@meridian.test',
      phone: '+1 555 0100',
      contactVisibility: 'nobody',
      hideEmail: true,
      hidePhone: false,
    });
    assert.equal(contact.email, 'private@meridian.test');
    assert.equal(contact.contactVisibility, 'nobody');
    assert.equal(contact.hidePhone, false);

    const vid = ctx.store.createVideo('u-alice', { title: 'Product Walkthrough' });
    ctx.store.toggleVideoLike(vid.id, 'u-alice');
    ctx.store.toggleVideoSave(vid.id, 'u-alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob Host');
    const comm = ctx.store.createCommunity('u-bob', { name: 'Founders Circle', topic: 'Tech', kind: 'Community' });
    ctx.store.toggleCommunityMembership(comm.id, 'u-alice');
    const evt = ctx.store.createEvent('u-bob', { title: 'Demo Night', location: 'San Francisco', category: 'Pitch' });
    ctx.store.toggleEventRsvp(evt.id, 'u-alice');
    const post = ctx.store.createPost('u-alice', { caption: 'Hello', media: [], postKind: 'image' });
    ctx.store.savePostToCollection('u-alice', null, 'Saved Decks', post.id);

    const boot = ctx.store.getBootstrapPayload('u-alice');
    assert.ok(boot.viewerData);
    assert.deepEqual(boot.viewerData.likedVideoIds, [vid.id]);
    assert.deepEqual(boot.viewerData.savedVideoIds, [vid.id]);
    assert.equal(boot.viewerData.privateContact.email, 'private@meridian.test');
    assert.ok(boot.viewerData.joinedCommunityIds.includes(comm.id));
    assert.ok(boot.viewerData.rsvpEventIds.includes(evt.id));
    assert.ok(boot.viewerData.savedCollections.some((c) => c.name === 'Saved Decks' && c.postIds.includes(post.id)));
  });

  it('enforces workspace member invite/remove, doc edit/delete, and Ventures owner deletes', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-owner', 'Owner');
    const member = ctx.store.getOrCreateProfile('u-mate', 'Mate');
    ctx.store.updateProfile('u-mate', { handle: 'mate_dev' });
    ctx.store.getOrCreateProfile('u-outsider', 'Outsider');

    const ws = ctx.store.createWorkspace('u-owner', { name: 'Core Labs', description: 'R&D', industry: 'AI' });
    const invite = ctx.store.addWorkspaceMember(ws.id, 'u-owner', '@mate_dev');
    assert.ok(invite.workspace?.memberIds.includes(member.uid));
    const docRes = ctx.store.addWorkspaceDoc(ws.id, 'u-mate', { title: 'Spec v1', content: 'Draft' });
    assert.ok(docRes.doc);
    const editRes = ctx.store.updateWorkspaceDoc(ws.id, docRes.doc.id, 'u-owner', { title: 'Spec v2' });
    assert.equal(editRes.doc?.title, 'Spec v2');
    assert.equal(ctx.store.deleteWorkspaceDoc(ws.id, docRes.doc.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteWorkspaceDoc(ws.id, docRes.doc.id, 'u-owner').ok, true);

    assert.equal(ctx.store.removeWorkspaceMember(ws.id, 'u-mate', 'u-owner').code, 400);
    assert.equal(ctx.store.removeWorkspaceMember(ws.id, 'u-owner', 'u-mate').workspace?.memberIds.includes('u-mate'), false);

    // Ventures owner deletes + 403 non-owner check
    const launch = ctx.store.createProductLaunch('u-owner', {
      title: 'LaunchX', tagline: 'Fast', description: 'Desc', category: 'SaaS', stage: 'Beta',
    });
    assert.equal(ctx.store.deleteProductLaunch(launch.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteProductLaunch(launch.id, 'u-owner').ok, true);

    const inv = ctx.store.createInvestorProfile('u-owner', {
      name: 'Inv', firm: 'Firm', role: 'GP', stages: ['Seed'], sectors: ['AI'], checkSize: '$100k', regions: ['Global'], thesis: 'Thesis',
    });
    assert.equal(ctx.store.deleteInvestorProfile(inv.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteInvestorProfile(inv.id, 'u-owner').ok, true);

    const opp = ctx.store.createOpportunityListing('u-owner', {
      title: 'Grant', organization: 'Org', type: 'Grant', deadlineIso: '2027-01-01', location: 'Remote', region: 'Global', eligibility: 'All', summary: 'Sum', sourceUrl: 'https://example.com',
    });
    assert.equal(ctx.store.deleteOpportunityListing(opp.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteOpportunityListing(opp.id, 'u-owner').ok, true);

    const svc = ctx.store.createMarketplaceService('u-owner', {
      title: 'Audit', category: 'Software Development', description: 'Desc', priceUsd: 200, deliveryDays: 3,
    });
    assert.equal(ctx.store.deleteMarketplaceService(svc.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteMarketplaceService(svc.id, 'u-owner').ok, true);

    const lr = ctx.store.createLearningResource('u-owner', {
      title: 'Guide', category: 'Business', format: 'Guide', durationLabel: '5m', summary: 'Sum', content: 'Body',
    });
    assert.equal(ctx.store.deleteLearningResource(lr.id, 'u-outsider').code, 403);
    assert.equal(ctx.store.deleteLearningResource(lr.id, 'u-owner').ok, true);
  });

  it('handles conversation guards, notifications mark-all-read, DM notes, connections, and admin content removal', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-a', 'Alpha');
    ctx.store.getOrCreateProfile('u-b', 'Beta');
    ctx.store.getOrCreateProfile('u-c', 'Charlie');

    const conv = ctx.store.createConversation('u-a', {
      type: 'direct',
      title: 'AB',
      memberUids: ['u-b'],
      requestStatus: 'pending',
    });
    assert.equal(ctx.store.isConversationParticipant(conv.id, 'u-a'), true);
    assert.equal(ctx.store.isConversationParticipant(conv.id, 'u-c'), false);
    assert.equal(ctx.store.getReadReceipts(conv.id, 'u-c').code, 403);
    ctx.store.markConversationRead(conv.id, 'u-b');
    assert.equal(ctx.store.getReadReceipts(conv.id, 'u-a').receipts?.length, 1);
    assert.equal(ctx.store.updateConversationRequestStatus(conv.id, 'u-c', 'accepted').code, 403);
    assert.equal(ctx.store.updateConversationRequestStatus(conv.id, 'u-b', 'accepted').conversation?.requestStatus, 'accepted');

    // Notifications + markAllNotificationsRead
    ctx.store.sendConnectionRequest('u-a', 'u-b', 'Beta', 'Let us collaborate');
    assert.ok(ctx.store.getBootstrapPayload('u-b').viewerData!.notifications.some((n) => !n.read));
    ctx.store.markAllNotificationsRead('u-b');
    assert.ok(ctx.store.getBootstrapPayload('u-b').viewerData!.notifications.every((n) => n.read));

    // DM Notes create & delete
    const note = ctx.store.createDmNote('u-a', 'Building Meridian!', 'Synthwave');
    assert.equal(ctx.store.deleteDmNote(note.id, 'u-b'), false);
    assert.equal(ctx.store.deleteDmNote(note.id, 'u-a'), true);

    // Admin content deletion
    const post = ctx.store.createPost('u-a', { caption: 'Spam test', media: [], postKind: 'image' });
    assert.equal(ctx.store.adminDeleteContent('u-admin', 'admin@example.com', 'post', post.id), true);
    assert.ok(!ctx.store.getState().posts.some((p) => p.id === post.id));

    // Full account cleanup clears notifications, private contacts, connections, and AI memories
    ctx.store.addAiMemory('u-a', { category: 'goal', title: 'Launch', content: 'Q2 release' });
    ctx.store.deleteUserAccount('u-a');
    assert.equal(ctx.store.listAiMemories('u-a').length, 0);
    assert.equal(ctx.store.listConnections('u-a').length, 0);
    assert.equal(ctx.store.getState().privateContacts['u-a'], undefined);
  });

  it('rejects AI calls explicitly when GEMINI_API_KEY is unconfigured instead of returning mock data', async () => {
    const { runNetworkingAssistant } = await import('../server/ai.ts');
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await assert.rejects(
        () =>
          runNetworkingAssistant({
            message: 'Find climate co-founders',
            history: [],
            userContext: 'Founder',
            directorySummary: '[]',
          }),
        /GEMINI_API_KEY/
      );
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it('supports post reposting, max-3 pinned posts enforcement, analytics tracking, and account cleanup', () => {
    const ctx = makeTempStore();
    cleanups.push(ctx.cleanup);

    ctx.store.getOrCreateProfile('u-alice', 'Alice');
    ctx.store.getOrCreateProfile('u-bob', 'Bob');

    const p1 = ctx.store.createPost('u-alice', { caption: 'Post 1', media: [], postKind: 'image' });
    const p2 = ctx.store.createPost('u-alice', { caption: 'Post 2', media: [], postKind: 'image' });
    const p3 = ctx.store.createPost('u-alice', { caption: 'Post 3', media: [], postKind: 'image' });
    const p4 = ctx.store.createPost('u-alice', { caption: 'Post 4', media: [], postKind: 'image' });
    // Ensure distinct createdAtMs ordering so oldest pinned post is predictable
    p1.createdAtMs = 1000;
    p2.createdAtMs = 2000;
    p3.createdAtMs = 3000;
    p4.createdAtMs = 4000;

    // Non-owner cannot pin
    const forbiddenPin = ctx.store.togglePostPin(p1.id, 'u-bob');
    assert.equal(forbiddenPin.code, 403);

    // Owner can pin up to 3 posts; pinning a 4th unpins the oldest
    assert.equal(ctx.store.togglePostPin(p1.id, 'u-alice').pinned, true);
    assert.equal(ctx.store.togglePostPin(p2.id, 'u-alice').pinned, true);
    assert.equal(ctx.store.togglePostPin(p3.id, 'u-alice').pinned, true);
    assert.equal(ctx.store.togglePostPin(p4.id, 'u-alice').pinned, true);
    assert.equal(p1.pinned, false);
    assert.equal(p2.pinned, true);
    assert.equal(p3.pinned, true);
    assert.equal(p4.pinned, true);
    // Toggling p4 off unpins it
    assert.equal(ctx.store.togglePostPin(p4.id, 'u-alice').pinned, false);

    // Repost increments count, notifies owner, populates viewerData.repostedPostIds, and updates analytics
    const rep1 = ctx.store.togglePostRepost(p2.id, 'u-bob');
    assert.deepEqual(rep1, { reposted: true, repostsCount: 1 });
    assert.ok(ctx.store.getBootstrapPayload('u-bob').viewerData!.repostedPostIds.includes(p2.id));
    assert.ok(
      ctx.store.getBootstrapPayload('u-alice').viewerData!.notifications.some((n) =>
        n.summary.includes('reposted your post')
      )
    );
    assert.equal(ctx.store.getAnalytics('u-alice').totalReposts, 1);

    // Un-reposting decrements cleanly
    const rep2 = ctx.store.togglePostRepost(p2.id, 'u-bob');
    assert.deepEqual(rep2, { reposted: false, repostsCount: 0 });
    assert.equal(ctx.store.getAnalytics('u-alice').totalReposts, 0);

    // Re-repost then deletePost & deleteUserAccount clean up postReposts entries
    ctx.store.togglePostRepost(p2.id, 'u-bob');
    ctx.store.deletePost(p2.id, 'u-alice');
    assert.equal(ctx.store.getState().postReposts[p2.id], undefined);
    ctx.store.togglePostRepost(p3.id, 'u-bob');
    ctx.store.deleteUserAccount('u-bob');
    assert.ok(!ctx.store.getState().postReposts[p3.id].includes('u-bob'));
  });
});
