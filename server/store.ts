import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActivityLogRecord,
  AdminAuditEntry,
  AIMemoryItem,
  AmbitionVideo,
  ChatMessageRecord,
  CollaborationOpportunity,
  CommunityPostRecord,
  CommunityRecord,
  ConnectionRecord,
  ConversationRecord,
  DmNoteRecord,
  FeedPreferences,
  FollowRequestRecord,
  InvestorProfileRecord,
  LearningResource,
  MarketplaceOrder,
  MarketplaceService,
  MentorshipRecord,
  NetworkingEventRecord,
  NotificationRecord,
  NotificationSettings,
  OpportunityListing,
  PostComment,
  ProductLaunchRecord,
  ProjectInterestRecord,
  ProjectShowcase,
  ProjectUpdateRecord,
  ReadReceipt,
  SafetyReportRecord,
  SavedCollectionRecord,
  SkillEndorsement,
  SocialPost,
  StartupBuilderProject,
  StoryHighlight,
  StoryReaction,
  StoryRecord,
  StoryView,
  UserPrivateContact,
  UserProfile,
  VideoComment,
  WorkspaceDiscussion,
  WorkspaceDoc,
  WorkspaceRecord,
  WorkspaceTask,
} from '../src/shared/types.ts';
import {
  CATALOG_COMMUNITIES,
  CATALOG_EVENTS,
  CATALOG_HIGHLIGHTS,
  CATALOG_NOTES,
  CATALOG_OPPORTUNITIES,
  CATALOG_POSTS,
  CATALOG_PROJECTS,
  CATALOG_PROFILES,
  CATALOG_STORIES,
  CATALOG_VIDEOS,
} from './catalog.ts';

export interface MeridianStoreState {
  version: number;
  profiles: UserProfile[];
  privateContacts: Record<string, UserPrivateContact>;
  profileViews: Record<string, number>;
  posts: SocialPost[];
  postComments: Record<string, PostComment[]>;
  postLikes: Record<string, string[]>; // postId -> uid[]
  postSaves: Record<string, string[]>; // postId -> uid[]
  postReposts: Record<string, string[]>; // postId -> uid[]
  postPollVotes: Record<string, Record<string, string>>; // postId -> { uid: optionId }
  hiddenPosts: Record<string, string[]>; // uid -> postId[]
  videos: AmbitionVideo[];
  videoComments: Record<string, VideoComment[]>;
  videoLikes: Record<string, string[]>; // videoId -> uid[]
  videoSaves: Record<string, string[]>; // videoId -> uid[]
  stories: StoryRecord[];
  storyViews: Record<string, StoryView[]>;
  storyReactions: Record<string, StoryReaction[]>;
  storyPollVotes: Record<string, Record<string, 'A' | 'B'>>; // storyId -> { uid: 'A'|'B' }
  highlights: StoryHighlight[];
  notes: DmNoteRecord[];
  savedCollections: Record<string, SavedCollectionRecord[]>;
  closeFriends: Record<string, string[]>;
  following: Record<string, string[]>; // uid -> targetUid[]
  followers: Record<string, string[]>; // uid -> followerUid[]
  followRequests: FollowRequestRecord[];
  followedHashtags: Record<string, string[]>; // uid -> hashtag[]
  blockedUsers: Record<string, string[]>;
  restrictedUsers: Record<string, string[]>;
  connections: ConnectionRecord[];
  conversations: ConversationRecord[];
  messages: Record<string, ChatMessageRecord[]>;
  readReceipts: Record<string, ReadReceipt[]>;
  projects: ProjectShowcase[];
  projectUpdates: Record<string, ProjectUpdateRecord[]>;
  projectInterests: Record<string, ProjectInterestRecord[]>;
  opportunities: CollaborationOpportunity[];
  opportunityResponses: Record<string, Array<{ userId: string; userName: string; pitch: string; createdAtMs: number }>>;
  communities: CommunityRecord[];
  communityPosts: Record<string, CommunityPostRecord[]>;
  communityMembers: Record<string, string[]>;
  events: NetworkingEventRecord[];
  eventAttendees: Record<string, string[]>;
  mentorships: MentorshipRecord[];
  notifications: Record<string, NotificationRecord[]>;
  notificationSettings: Record<string, NotificationSettings>;
  reports: SafetyReportRecord[];
  verifications: Array<{
    id: string;
    uid: string;
    fullName: string;
    affiliation: string;
    proofUrl: string;
    status: 'pending' | 'approved' | 'rejected';
    createdAtMs: number;
  }>;
  activityLogs: Record<string, ActivityLogRecord[]>;
  recentSearches: Record<string, string[]>;
  aiMemories: Record<string, AIMemoryItem[]>;
  startupBuilderProjects: StartupBuilderProject[];
  workspaces: WorkspaceRecord[];
  productLaunches: ProductLaunchRecord[];
  investorProfiles: InvestorProfileRecord[];
  opportunityListings: OpportunityListing[];
  marketplaceServices: MarketplaceService[];
  marketplaceOrders: MarketplaceOrder[];
  learningResources: LearningResource[];
  endorsements: SkillEndorsement[];
  feedPreferences: Record<string, FeedPreferences>;
  adminAuditLogs: AdminAuditEntry[];
}

const DEFAULT_NOTIF_SETTINGS: NotificationSettings = {
  likes: true,
  comments: true,
  follows: true,
  mentions: true,
  messages: true,
  storyReplies: true,
};

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

export function sanitizeExternalUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    if (trimmed.toLowerCase().startsWith('data:image/svg')) return '';
    return trimmed;
  }
  return '';
}

function makeSeedState(): MeridianStoreState {
  const posts: SocialPost[] = CATALOG_POSTS.map((p) => ({
    ...p,
    status: 'published',
    viewsCount: 0,
    impressionsCount: 0,
  }));

  const stories: StoryRecord[] = CATALOG_STORIES.map((s) => ({
    ...s,
    createdAtMs: Date.now() - 2 * 3600_000,
    expiresAtMs: Date.now() + 22 * 3600_000,
  }));

  const notes: DmNoteRecord[] = CATALOG_NOTES.map((n) => ({
    ...n,
    createdAtMs: Date.now() - 3600_000,
    expiresAtMs: Date.now() + 23 * 3600_000,
  }));

  return {
    version: 1,
    profiles: CATALOG_PROFILES.map((p) => ({ ...p })),
    privateContacts: {},
    profileViews: {},
    posts,
    postComments: {},
    postLikes: {},
    postSaves: {},
    postReposts: {},
    postPollVotes: {},
    hiddenPosts: {},
    videos: CATALOG_VIDEOS.map((v) => ({ ...v, viewsCount: v.viewsCount || 0 })),
    videoComments: {},
    videoLikes: {},
    videoSaves: {},
    stories,
    storyViews: {},
    storyReactions: {},
    storyPollVotes: {},
    highlights: CATALOG_HIGHLIGHTS.map((h) => ({ ...h })),
    notes,
    savedCollections: {},
    closeFriends: {},
    following: {},
    followers: {},
    followRequests: [],
    followedHashtags: {},
    blockedUsers: {},
    restrictedUsers: {},
    connections: [],
    conversations: [],
    messages: {},
    readReceipts: {},
    projects: CATALOG_PROJECTS.map((p) => ({ ...p })),
    projectUpdates: {},
    projectInterests: {},
    opportunities: CATALOG_OPPORTUNITIES.map((o) => ({ ...o })),
    opportunityResponses: {},
    communities: CATALOG_COMMUNITIES.map((c) => ({ ...c })),
    communityPosts: {},
    communityMembers: {},
    events: CATALOG_EVENTS.map((e) => ({ ...e })),
    eventAttendees: {},
    mentorships: [],
    notifications: {},
    notificationSettings: {},
    reports: [],
    verifications: [],
    activityLogs: {},
    recentSearches: {},
    aiMemories: {},
    startupBuilderProjects: [],
    workspaces: [],
    productLaunches: [],
    investorProfiles: [],
    opportunityListings: [],
    marketplaceServices: [],
    marketplaceOrders: [],
    learningResources: [
      {
        id: 'learn-customer-discovery',
        authorId: 'meridian-editorial',
        authorName: 'Meridian Playbooks',
        title: 'Running 15-Minute Customer Discovery Interviews',
        category: 'Entrepreneurship',
        format: 'Playbook',
        durationLabel: '8 min read',
        summary: 'How to ask non-leading questions about past behavior before writing code or raising capital.',
        content:
          'Focus interviews on concrete workflows from the last 30 days rather than hypothetical opinions. Ask what workarounds people already pay for with time or money, document exact phrases, and validate whether the pain repeats weekly before committing to an MVP.',
        resourceUrl: '',
        bookmarks: [],
        createdAtMs: Date.now() - 86400_000 * 5,
      },
      {
        id: 'learn-mvp-roadmap',
        authorId: 'meridian-editorial',
        authorName: 'Meridian Playbooks',
        title: 'Scoping a 30-Day Launchable MVP',
        category: 'Business',
        format: 'Guide',
        durationLabel: '6 min read',
        summary: 'Turn a wide startup vision into one testable core loop, clear metrics, and a launch checklist.',
        content:
          'Write down the single user outcome that proves value. Cut secondary settings, pick a reliable deployment stack, recruit 5-10 early testers directly from communities, and track weekly retention and qualitative feedback instead of vanity pageviews.',
        resourceUrl: '',
        bookmarks: [],
        createdAtMs: Date.now() - 86400_000 * 3,
      },
    ],
    endorsements: [],
    feedPreferences: {},
    adminAuditLogs: [],
  };
}

export class MeridianStore {
  private readonly filePath: string;
  private state: MeridianStoreState;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(customFilePath?: string) {
    this.filePath = customFilePath || path.resolve(process.cwd(), 'data', 'meridian-store.json');
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): MeridianStoreState {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<MeridianStoreState>;
        const seed = makeSeedState();
        return {
          ...seed,
          ...parsed,
          version: 1,
        };
      } catch {
        // Corrupted store file fallback to fresh seed
        return makeSeedState();
      }
    }
    const seeded = makeSeedState();
    this.writeAtomic(seeded);
    return seeded;
  }

  private writeAtomic(data: MeridianStoreState): void {
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  public scheduleSave(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, 150);
    this.flushTimer.unref?.();
  }

  public flushNow(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.writeAtomic(this.state);
  }

  public getState(): MeridianStoreState {
    return this.state;
  }

  private logActivity(userId: string, action: string, summary: string, targetType?: string, targetId?: string): void {
    const list = this.state.activityLogs[userId] || [];
    list.unshift({
      id: createId('act'),
      userId,
      action,
      targetType,
      targetId,
      summary: summary.slice(0, 220),
      createdAtMs: Date.now(),
    });
    this.state.activityLogs[userId] = list.slice(0, 200);
  }

  public pushNotification(params: {
    recipientId: string;
    senderId: string;
    senderName: string;
    type: NotificationRecord['type'];
    summary: string;
  }): NotificationRecord | null {
    if (!params.recipientId || params.recipientId === params.senderId) return null;
    const settings = this.state.notificationSettings[params.recipientId] || DEFAULT_NOTIF_SETTINGS;
    if (params.type === 'like' && !settings.likes) return null;
    if (params.type === 'comment' && !settings.comments) return null;
    if (params.type === 'follow' && !settings.follows) return null;
    if (params.type === 'mention' && !settings.mentions) return null;
    if (params.type === 'message' && !settings.messages) return null;
    if (params.type === 'story_reply' && !settings.storyReplies) return null;

    const list = this.state.notifications[params.recipientId] || [];
    // Duplicate prevention: ignore identical unread notification in last 10 minutes
    const duplicate = list.find(
      (n) =>
        !n.read &&
        n.senderId === params.senderId &&
        n.type === params.type &&
        n.summary === params.summary &&
        Date.now() - n.createdAtMs < 600_000
    );
    if (duplicate) return duplicate;

    const notif: NotificationRecord = {
      id: createId('notif'),
      recipientId: params.recipientId,
      senderId: params.senderId,
      senderName: params.senderName,
      type: params.type,
      summary: params.summary.slice(0, 240),
      read: false,
      createdAtMs: Date.now(),
    };
    list.unshift(notif);
    this.state.notifications[params.recipientId] = list.slice(0, 150);
    this.scheduleSave();
    return notif;
  }

  // ---------- Scheduled Post Publishing ----------
  public publishDueScheduledPosts(nowMs = Date.now()): SocialPost[] {
    const published: SocialPost[] = [];
    for (const post of this.state.posts) {
      if (post.status === 'scheduled' && post.scheduledForMs && post.scheduledForMs <= nowMs) {
        post.status = 'published';
        post.createdAtMs = nowMs;
        post.updatedAtMs = nowMs;
        published.push(post);
        this.logActivity(post.ownerId, 'post.scheduled_published', `Scheduled post published: ${post.caption.slice(0, 60)}`, 'post', post.id);
      }
    }
    if (published.length > 0) this.scheduleSave();
    return published;
  }

  // ---------- Profiles ----------
  public getOrCreateProfile(uid: string, name: string, email?: string, avatarUrl?: string): UserProfile {
    let profile = this.state.profiles.find((p) => p.uid === uid);
    if (!profile) {
      const cleanName = (name || email?.split('@')[0] || 'Builder').slice(0, 80);
      const baseHandle = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'builder';
      const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase();
      profile = {
        uid,
        name: cleanName,
        handle: `${baseHandle}_${suffix}`,
        headline: 'Builder & Innovator',
        avatarUrl: sanitizeExternalUrl(avatarUrl) || '/src/assets/images/founder_recording_intro_1798276805370.jpg',
        coverUrl: '',
        introVideoUrl: '',
        introPosterUrl: '',
        introDurationSec: 0,
        bio: 'Exploring new ventures on Meridian.',
        ambitions: 'Build meaningful products with talented collaborators.',
        vision: 'Technology should empower communities globally.',
        skills: ['Product Strategy', 'Full-Stack Development'],
        interests: ['Startups', 'AI', 'Global Collaboration'],
        lookingFor: ['Co-Founder', 'Collaborator'],
        education: '',
        experience: '',
        achievements: [],
        currentProject: '',
        industry: 'Software & AI',
        category: 'Founder',
        city: 'San Francisco',
        country: 'United States',
        region: 'North America',
        socialLinkedin: '',
        socialGithub: '',
        socialWebsite: '',
        isPrivate: false,
        showOnlineStatus: true,
        socialVisibility: 'everyone',
        messagePrivacy: 'everyone',
        verified: false,
      };
      this.state.profiles.unshift(profile);
      this.scheduleSave();
    }
    return profile;
  }

  public updateProfile(uid: string, patch: Partial<UserProfile>): UserProfile {
    const existing = this.getOrCreateProfile(uid, patch.name || 'Builder');
    const updated: UserProfile = {
      ...existing,
      ...patch,
      uid: existing.uid,
      verified: existing.verified, // never self-assign verification
      achievements: Array.isArray(patch.achievements)
        ? patch.achievements.map((a) => String(a).trim().slice(0, 240)).filter(Boolean).slice(0, 15)
        : existing.achievements,
      avatarUrl: patch.avatarUrl !== undefined ? sanitizeExternalUrl(patch.avatarUrl) || existing.avatarUrl : existing.avatarUrl,
      coverUrl: patch.coverUrl !== undefined ? sanitizeExternalUrl(patch.coverUrl) : existing.coverUrl,
      socialLinkedin: patch.socialLinkedin !== undefined ? sanitizeExternalUrl(patch.socialLinkedin) : existing.socialLinkedin,
      socialGithub: patch.socialGithub !== undefined ? sanitizeExternalUrl(patch.socialGithub) : existing.socialGithub,
      socialWebsite: patch.socialWebsite !== undefined ? sanitizeExternalUrl(patch.socialWebsite) : existing.socialWebsite,
      handle: patch.handle
        ? patch.handle.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30) || existing.handle
        : existing.handle,
    };
    const idx = this.state.profiles.findIndex((p) => p.uid === uid);
    if (idx >= 0) this.state.profiles[idx] = updated;
    else this.state.profiles.unshift(updated);

    // Sync denormalized author fields on owned posts
    for (const post of this.state.posts) {
      if (post.ownerId === uid) {
        post.authorName = updated.name;
        post.authorHandle = updated.handle;
        post.authorAvatarUrl = updated.avatarUrl;
        post.authorHeadline = updated.headline;
      }
    }
    this.logActivity(uid, 'profile.updated', 'Updated profile details', 'user', uid);
    this.scheduleSave();
    return updated;
  }

  public getPrivateContact(uid: string, fallbackEmail = ''): UserPrivateContact {
    return (
      this.state.privateContacts[uid] || {
        uid,
        email: fallbackEmail || '',
        phone: '',
        contactVisibility: 'connections',
        hideEmail: true,
        hidePhone: true,
      }
    );
  }

  public savePrivateContact(uid: string, input: Partial<UserPrivateContact>): UserPrivateContact {
    const existing = this.getPrivateContact(uid);
    const updated: UserPrivateContact = {
      uid,
      email: input.email !== undefined ? input.email.trim().slice(0, 160) : existing.email,
      phone: input.phone !== undefined ? input.phone.trim().slice(0, 40) : existing.phone,
      contactVisibility: input.contactVisibility === 'nobody' ? 'nobody' : 'connections',
      hideEmail: input.hideEmail !== undefined ? Boolean(input.hideEmail) : existing.hideEmail,
      hidePhone: input.hidePhone !== undefined ? Boolean(input.hidePhone) : existing.hidePhone,
    };
    this.state.privateContacts[uid] = updated;
    this.scheduleSave();
    return updated;
  }

  public getPublicProfiles(): UserProfile[] {
    return this.state.profiles.filter((p) => !p.isPrivate);
  }

  public getFollowerCount(uid: string): number {
    return (this.state.followers[uid] || []).length;
  }

  public getFollowingCount(uid: string): number {
    return (this.state.following[uid] || []).length;
  }

  public incrementProfileView(uid: string): number {
    this.state.profileViews[uid] = (this.state.profileViews[uid] || 0) + 1;
    this.scheduleSave();
    return this.state.profileViews[uid];
  }

  // ---------- Bootstrap ----------
  public getBootstrapPayload(viewerUid?: string) {
    this.publishDueScheduledPosts();
    const now = Date.now();
    const hidden = new Set(viewerUid ? this.state.hiddenPosts[viewerUid] || [] : []);
    const blocked = new Set(viewerUid ? this.state.blockedUsers[viewerUid] || [] : []);
    const closeFriendsOwners = new Set<string>();
    if (viewerUid) {
      for (const [ownerId, list] of Object.entries(this.state.closeFriends)) {
        if (list.includes(viewerUid)) closeFriendsOwners.add(ownerId);
      }
    }

    const posts = this.state.posts
      .filter((p) => {
        if (p.status === 'draft' || p.status === 'scheduled') {
          return viewerUid ? p.ownerId === viewerUid : false;
        }
        if (hidden.has(p.id) || blocked.has(p.ownerId)) return false;
        if (p.visibility === 'private') return viewerUid === p.ownerId;
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const stories = this.state.stories.filter((s) => {
      if (s.expiresAtMs <= now) return false;
      if (blocked.has(s.ownerId)) return false;
      if (s.audience === 'close_friends') {
        return viewerUid ? s.ownerId === viewerUid || closeFriendsOwners.has(s.ownerId) : false;
      }
      return true;
    });

    const videos = this.state.videos
      .filter((v) => !blocked.has(v.ownerId) && (v.visibility !== 'private' || v.ownerId === viewerUid))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const notes = this.state.notes.filter((n) => n.expiresAtMs > now && !blocked.has(n.ownerId));

    return {
      profiles: this.state.profiles.filter((p) => !p.isPrivate || p.uid === viewerUid),
      posts,
      videos,
      stories,
      highlights: this.state.highlights,
      notes,
      projects: this.state.projects,
      opportunities: this.state.opportunities.filter((o) => o.status === 'open'),
      communities: this.state.communities,
      events: this.state.events,
      viewerData: viewerUid
        ? {
            likedPostIds: Object.entries(this.state.postLikes)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            savedPostIds: Object.entries(this.state.postSaves)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            repostedPostIds: Object.entries(this.state.postReposts || {})
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            likedVideoIds: Object.entries(this.state.videoLikes)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            savedVideoIds: Object.entries(this.state.videoSaves)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            followingIds: this.state.following[viewerUid] || [],
            followerIds: this.state.followers[viewerUid] || [],
            blockedIds: this.state.blockedUsers[viewerUid] || [],
            restrictedIds: this.state.restrictedUsers[viewerUid] || [],
            closeFriendIds: this.state.closeFriends[viewerUid] || [],
            followedHashtags: this.state.followedHashtags[viewerUid] || [],
            hiddenPostIds: this.state.hiddenPosts[viewerUid] || [],
            recentSearches: this.state.recentSearches[viewerUid] || [],
            savedCollections: this.getSavedCollections(viewerUid),
            notifications: this.state.notifications[viewerUid] || [],
            notificationSettings: this.state.notificationSettings[viewerUid] || DEFAULT_NOTIF_SETTINGS,
            followRequests: this.state.followRequests.filter(
              (r) => r.targetId === viewerUid && r.status === 'pending'
            ),
            activityLogs: this.state.activityLogs[viewerUid] || [],
            profileViews: this.state.profileViews[viewerUid] || 0,
            privateContact: this.getPrivateContact(viewerUid),
            feedPreferences: this.getFeedPreferences(viewerUid),
            joinedCommunityIds: Object.entries(this.state.communityMembers)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
            rsvpEventIds: Object.entries(this.state.eventAttendees)
              .filter(([, uids]) => uids.includes(viewerUid))
              .map(([id]) => id),
          }
        : null,
    };
  }

  // ---------- Posts ----------
  public createPost(uid: string, input: {
    caption: string;
    media: Array<{ url: string; type: 'image' | 'video'; alt?: string }>;
    postKind: 'image' | 'video' | 'carousel';
    hashtags?: string[];
    mentions?: string[];
    taggedUids?: string[];
    coAuthorHandle?: string;
    location?: string;
    musicTrackId?: SocialPost['musicTrackId'];
    musicTitle?: string;
    filterPreset?: SocialPost['filterPreset'];
    aspectRatio?: SocialPost['aspectRatio'];
    hideLikeCount?: boolean;
    commentsDisabled?: boolean;
    visibility?: SocialPost['visibility'];
    status?: 'published' | 'draft' | 'scheduled';
    scheduledForMs?: number;
    pollQuestion?: string;
    pollOptions?: string[];
    isQa?: boolean;
  }): SocialPost {
    const author = this.getOrCreateProfile(uid, 'Builder');
    const safeMedia = (input.media || [])
      .map((m) => ({ url: sanitizeExternalUrl(m.url), type: m.type, alt: m.alt?.slice(0, 300) }))
      .filter((m) => Boolean(m.url));

    const status =
      input.status === 'scheduled' && input.scheduledForMs && input.scheduledForMs > Date.now()
        ? 'scheduled'
        : input.status === 'draft'
        ? 'draft'
        : 'published';

    const pollOptions =
      input.pollQuestion && input.pollOptions && input.pollOptions.filter(Boolean).length >= 2
        ? input.pollOptions
            .map((label) => label.trim())
            .filter(Boolean)
            .slice(0, 4)
            .map((label, i) => ({ id: `opt-${i + 1}`, label: label.slice(0, 80), votes: 0 }))
        : undefined;

    const post: SocialPost = {
      id: createId('post'),
      ownerId: author.uid,
      authorName: author.name,
      authorHandle: author.handle,
      authorHeadline: author.headline || author.city || 'Builder',
      authorAvatarUrl: author.avatarUrl,
      authorVerified: author.verified,
      coAuthorHandle: input.coAuthorHandle?.replace(/^@/, '').slice(0, 32) || undefined,
      caption: input.caption.slice(0, 2200),
      media: safeMedia,
      postKind: input.postKind,
      hashtags: (input.hashtags || []).slice(0, 20),
      mentions: (input.mentions || []).slice(0, 15),
      taggedUids: (input.taggedUids || []).slice(0, 15),
      location: input.location?.slice(0, 100),
      musicTrackId: input.musicTrackId,
      musicTitle: input.musicTitle?.slice(0, 80),
      filterPreset: input.filterPreset || 'normal',
      aspectRatio: input.aspectRatio || 'square',
      hideLikeCount: Boolean(input.hideLikeCount),
      commentsDisabled: Boolean(input.commentsDisabled),
      visibility: input.visibility || 'public',
      status,
      scheduledForMs: status === 'scheduled' ? input.scheduledForMs : undefined,
      pollQuestion: pollOptions ? input.pollQuestion?.slice(0, 160) : undefined,
      pollOptions,
      isQa: Boolean(input.isQa),
      likesCount: 0,
      commentsCount: 0,
      savesCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      impressionsCount: 0,
      createdAtMs: Date.now(),
    };

    this.state.posts.unshift(post);
    this.logActivity(
      uid,
      status === 'draft' ? 'post.draft_created' : status === 'scheduled' ? 'post.scheduled' : 'post.published',
      `${status === 'draft' ? 'Saved draft' : status === 'scheduled' ? 'Scheduled post' : 'Published post'}: ${post.caption.slice(0, 60)}`,
      'post',
      post.id
    );

    if (status === 'published' && post.mentions.length > 0) {
      for (const handle of post.mentions) {
        const mentioned = this.state.profiles.find((p) => p.handle.toLowerCase() === handle.toLowerCase());
        if (mentioned) {
          this.pushNotification({
            recipientId: mentioned.uid,
            senderId: author.uid,
            senderName: author.name,
            type: 'mention',
            summary: `${author.name} mentioned you in a post.`,
          });
        }
      }
    }
    this.scheduleSave();
    return post;
  }

  public updatePost(
    postId: string,
    actorUid: string,
    patch: {
      caption?: string;
      location?: string;
      hashtags?: string[];
      hideLikeCount?: boolean;
      commentsDisabled?: boolean;
      visibility?: SocialPost['visibility'];
      status?: 'published' | 'draft' | 'scheduled';
      scheduledForMs?: number;
    }
  ): { post?: SocialPost; error?: string; code?: number } {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { error: 'Post not found.', code: 404 };
    if (post.ownerId !== actorUid) return { error: 'You can only edit your own posts.', code: 403 };

    if (patch.caption !== undefined) post.caption = patch.caption.slice(0, 2200);
    if (patch.location !== undefined) post.location = patch.location.slice(0, 100);
    if (patch.hashtags !== undefined) post.hashtags = patch.hashtags.slice(0, 20);
    if (patch.hideLikeCount !== undefined) post.hideLikeCount = Boolean(patch.hideLikeCount);
    if (patch.commentsDisabled !== undefined) post.commentsDisabled = Boolean(patch.commentsDisabled);
    if (patch.visibility !== undefined) post.visibility = patch.visibility;
    if (patch.status !== undefined) {
      post.status = patch.status;
      if (patch.status === 'published') {
        post.createdAtMs = Date.now();
        post.scheduledForMs = undefined;
      } else if (patch.status === 'scheduled' && patch.scheduledForMs) {
        post.scheduledForMs = patch.scheduledForMs;
      }
    }
    post.updatedAtMs = Date.now();
    this.logActivity(actorUid, 'post.edited', `Edited post: ${post.caption.slice(0, 60)}`, 'post', post.id);
    this.scheduleSave();
    return { post };
  }

  public deletePost(postId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.posts.findIndex((p) => p.id === postId);
    if (idx < 0) return { ok: false, error: 'Post not found.', code: 404 };
    if (this.state.posts[idx].ownerId !== actorUid) {
      return { ok: false, error: 'You can only delete your own posts.', code: 403 };
    }
    const [removed] = this.state.posts.splice(idx, 1);
    delete this.state.postComments[postId];
    delete this.state.postLikes[postId];
    delete this.state.postSaves[postId];
    if (this.state.postReposts) delete this.state.postReposts[postId];
    delete this.state.postPollVotes[postId];
    this.logActivity(actorUid, 'post.deleted', `Deleted post: ${removed.caption.slice(0, 60)}`, 'post', postId);
    this.scheduleSave();
    return { ok: true };
  }

  public togglePostLike(postId: string, uid: string): { liked: boolean; likesCount: number } | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return null;
    const list = this.state.postLikes[postId] || [];
    const idx = list.indexOf(uid);
    let liked = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      post.likesCount = Math.max(0, post.likesCount - 1);
      liked = false;
    } else {
      list.push(uid);
      post.likesCount += 1;
      liked = true;
      const liker = this.getOrCreateProfile(uid, 'Member');
      this.pushNotification({
        recipientId: post.ownerId,
        senderId: uid,
        senderName: liker.name,
        type: 'like',
        summary: `${liker.name} liked your post.`,
      });
    }
    this.state.postLikes[postId] = list;
    this.scheduleSave();
    return { liked, likesCount: post.likesCount };
  }

  public togglePostSave(postId: string, uid: string): { saved: boolean; savesCount: number } | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return null;
    const list = this.state.postSaves[postId] || [];
    const idx = list.indexOf(uid);
    let saved = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      post.savesCount = Math.max(0, (post.savesCount || 0) - 1);
      saved = false;
    } else {
      list.push(uid);
      post.savesCount = (post.savesCount || 0) + 1;
      saved = true;
    }
    this.state.postSaves[postId] = list;
    this.scheduleSave();
    return { saved, savesCount: post.savesCount };
  }

  public togglePostRepost(postId: string, uid: string): { reposted: boolean; repostsCount: number } | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return null;
    if (!this.state.postReposts) this.state.postReposts = {};
    const list = this.state.postReposts[postId] || [];
    const idx = list.indexOf(uid);
    let reposted = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      post.repostsCount = Math.max(0, (post.repostsCount || 0) - 1);
      reposted = false;
    } else {
      list.push(uid);
      post.repostsCount = (post.repostsCount || 0) + 1;
      reposted = true;
      const actor = this.getOrCreateProfile(uid, 'Member');
      this.pushNotification({
        recipientId: post.ownerId,
        senderId: uid,
        senderName: actor.name,
        type: 'like',
        summary: `${actor.name} reposted your post to their network.`,
      });
      this.logActivity(uid, 'post.reposted', `Reposted ${post.authorName}'s post`, 'post', postId);
    }
    this.state.postReposts[postId] = list;
    this.scheduleSave();
    return { reposted, repostsCount: post.repostsCount || 0 };
  }

  public togglePostPin(
    postId: string,
    actorUid: string
  ): { pinned?: boolean; error?: string; code?: number } {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { error: 'Post not found.', code: 404 };
    if (post.ownerId !== actorUid) return { error: 'You can only pin your own posts.', code: 403 };
    const nextPinned = !post.pinned;
    if (nextPinned) {
      const currentlyPinned = this.state.posts
        .filter((p) => p.ownerId === actorUid && p.pinned && p.id !== postId)
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      if (currentlyPinned.length >= 3) {
        currentlyPinned[0].pinned = false;
      }
    }
    post.pinned = nextPinned;
    post.updatedAtMs = Date.now();
    this.logActivity(actorUid, nextPinned ? 'post.pinned' : 'post.unpinned', `${nextPinned ? 'Pinned' : 'Unpinned'} post: ${post.caption.slice(0, 50)}`, 'post', postId);
    this.scheduleSave();
    return { pinned: nextPinned };
  }

  public incrementPostMetric(postId: string, field: 'sharesCount' | 'viewsCount' | 'impressionsCount'): number | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return null;
    post[field] = (post[field] || 0) + 1;
    this.scheduleSave();
    return post[field] || 0;
  }

  public hidePost(uid: string, postId: string): string[] {
    const list = this.state.hiddenPosts[uid] || [];
    if (!list.includes(postId)) {
      list.push(postId);
      this.state.hiddenPosts[uid] = list;
      this.scheduleSave();
    }
    return list;
  }

  public voteOnPostPoll(postId: string, uid: string, optionId: string): SocialPost | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post || !post.pollOptions) return null;
    const target = post.pollOptions.find((o) => o.id === optionId);
    if (!target) return null;
    const votes = this.state.postPollVotes[postId] || {};
    const prev = votes[uid];
    if (prev === optionId) return post;
    if (prev) {
      const prevOpt = post.pollOptions.find((o) => o.id === prev);
      if (prevOpt) prevOpt.votes = Math.max(0, prevOpt.votes - 1);
    }
    target.votes += 1;
    votes[uid] = optionId;
    this.state.postPollVotes[postId] = votes;
    this.scheduleSave();
    return post;
  }

  public getPostComments(postId: string): PostComment[] {
    return (this.state.postComments[postId] || []).slice().sort((a, b) => a.createdAtMs - b.createdAtMs);
  }

  public addPostComment(postId: string, authorUid: string, text: string, parentCommentId?: string): PostComment | null {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post || post.commentsDisabled) return null;
    const author = this.getOrCreateProfile(authorUid, 'Member');
    const comment: PostComment = {
      id: createId('cmt'),
      postId,
      parentCommentId: parentCommentId || undefined,
      authorId: author.uid,
      authorName: author.name,
      authorAvatarUrl: author.avatarUrl,
      text: text.trim().slice(0, 800),
      likesCount: 0,
      createdAtMs: Date.now(),
    };
    const list = this.state.postComments[postId] || [];
    list.push(comment);
    this.state.postComments[postId] = list;
    post.commentsCount += 1;
    this.pushNotification({
      recipientId: post.ownerId,
      senderId: author.uid,
      senderName: author.name,
      type: 'comment',
      summary: `${author.name} commented: "${comment.text.slice(0, 60)}"`,
    });
    this.logActivity(authorUid, 'comment.created', `Commented on a post: "${comment.text.slice(0, 50)}"`, 'post', postId);
    this.scheduleSave();
    return comment;
  }

  // ---------- Stories & Highlights ----------
  public createStory(uid: string, input: Partial<StoryRecord>): StoryRecord {
    const owner = this.getOrCreateProfile(uid, 'Member');
    const now = Date.now();
    const story: StoryRecord = {
      id: createId('story'),
      ownerId: owner.uid,
      authorName: owner.name,
      authorHandle: owner.handle,
      authorAvatarUrl: owner.avatarUrl,
      authorVerified: owner.verified,
      mediaType: input.mediaType || 'text',
      mediaUrl: sanitizeExternalUrl(input.mediaUrl),
      bgGradient: input.bgGradient,
      caption: (input.caption || '').slice(0, 300),
      audience: input.audience === 'close_friends' ? 'close_friends' : 'everyone',
      pollQuestion: input.pollQuestion?.slice(0, 140),
      pollOptionA: input.pollOptionA?.slice(0, 60),
      pollOptionB: input.pollOptionB?.slice(0, 60),
      pollVotesA: 0,
      pollVotesB: 0,
      durationSec: input.durationSec || 6,
      viewsCount: 0,
      createdAtMs: now,
      expiresAtMs: now + 24 * 3600_000,
    };
    this.state.stories.unshift(story);
    this.logActivity(uid, 'story.created', 'Shared a 24-hour story', 'story', story.id);
    this.scheduleSave();
    return story;
  }

  public deleteStory(storyId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.stories.findIndex((s) => s.id === storyId);
    if (idx < 0) return { ok: false, error: 'Story not found.', code: 404 };
    if (this.state.stories[idx].ownerId !== actorUid) {
      return { ok: false, error: 'You can only delete your own stories.', code: 403 };
    }
    this.state.stories.splice(idx, 1);
    delete this.state.storyViews[storyId];
    delete this.state.storyReactions[storyId];
    delete this.state.storyPollVotes[storyId];
    this.scheduleSave();
    return { ok: true };
  }

  public recordStoryView(storyId: string, viewerUid: string): void {
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return;
    const list = this.state.storyViews[storyId] || [];
    if (!list.some((v) => v.viewerId === viewerUid)) {
      const viewer = this.getOrCreateProfile(viewerUid, 'Member');
      list.push({
        viewerId: viewer.uid,
        viewerName: viewer.name,
        viewerAvatarUrl: viewer.avatarUrl,
        viewedAtMs: Date.now(),
      });
      this.state.storyViews[storyId] = list;
      story.viewsCount = list.length;
      this.scheduleSave();
    }
  }

  public getStoryViews(storyId: string, requesterUid: string): { views?: StoryView[]; error?: string; code?: number } {
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return { error: 'Story not found.', code: 404 };
    if (story.ownerId !== requesterUid) return { error: 'Only the story owner can inspect viewers.', code: 403 };
    return { views: this.state.storyViews[storyId] || [] };
  }

  public voteOnStoryPoll(storyId: string, uid: string, choice: 'A' | 'B'): StoryRecord | null {
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return null;
    const votes = this.state.storyPollVotes[storyId] || {};
    const prev = votes[uid];
    if (prev === choice) return story;
    if (prev === 'A') story.pollVotesA = Math.max(0, (story.pollVotesA || 0) - 1);
    if (prev === 'B') story.pollVotesB = Math.max(0, (story.pollVotesB || 0) - 1);
    if (choice === 'A') story.pollVotesA = (story.pollVotesA || 0) + 1;
    else story.pollVotesB = (story.pollVotesB || 0) + 1;
    votes[uid] = choice;
    this.state.storyPollVotes[storyId] = votes;
    this.scheduleSave();
    return story;
  }

  public reactToStory(storyId: string, uid: string, emoji: string): StoryReaction | null {
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return null;
    const user = this.getOrCreateProfile(uid, 'Member');
    const rxn: StoryReaction = {
      id: createId('rxn'),
      storyId,
      userId: user.uid,
      userName: user.name,
      emoji: emoji.slice(0, 8),
      createdAtMs: Date.now(),
    };
    const list = this.state.storyReactions[storyId] || [];
    list.push(rxn);
    this.state.storyReactions[storyId] = list;
    this.pushNotification({
      recipientId: story.ownerId,
      senderId: user.uid,
      senderName: user.name,
      type: 'reaction',
      summary: `${user.name} reacted ${rxn.emoji} to your story.`,
    });
    this.scheduleSave();
    return rxn;
  }

  public createHighlight(uid: string, title: string, coverUrl: string, storyIds: string[]): StoryHighlight {
    const owner = this.getOrCreateProfile(uid, 'Member');
    const hl: StoryHighlight = {
      id: createId('hl'),
      ownerId: owner.uid,
      title: title.slice(0, 48),
      coverUrl: sanitizeExternalUrl(coverUrl) || owner.avatarUrl,
      storyIds: storyIds.slice(0, 30),
      createdAtMs: Date.now(),
    };
    this.state.highlights.unshift(hl);
    this.scheduleSave();
    return hl;
  }

  public deleteHighlight(highlightId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.highlights.findIndex((h) => h.id === highlightId);
    if (idx < 0) return { ok: false, error: 'Highlight not found.', code: 404 };
    if (this.state.highlights[idx].ownerId !== actorUid) {
      return { ok: false, error: 'You can only delete your own highlights.', code: 403 };
    }
    this.state.highlights.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Videos / Reels ----------
  public createVideo(uid: string, input: Partial<AmbitionVideo>): AmbitionVideo {
    const owner = this.getOrCreateProfile(uid, 'Member');
    const video: AmbitionVideo = {
      id: createId('vid'),
      ownerId: owner.uid,
      authorName: owner.name,
      authorHeadline: owner.headline || owner.city,
      authorAvatarUrl: owner.avatarUrl,
      authorVerified: owner.verified,
      title: (input.title || 'Untitled Reel').slice(0, 140),
      summary: (input.summary || '').slice(0, 1000),
      videoUrl: sanitizeExternalUrl(input.videoUrl),
      posterUrl: sanitizeExternalUrl(input.posterUrl),
      durationSec: input.durationSec || 15,
      category: input.category || 'Founder Intro',
      industry: input.industry || owner.industry,
      tags: (input.tags || []).slice(0, 15),
      city: owner.city,
      country: owner.country,
      visibility: input.visibility || 'public',
      likesCount: 0,
      commentsCount: 0,
      savesCount: 0,
      viewsCount: 0,
      captionText: input.captionText?.slice(0, 1000),
      musicTrackId: input.musicTrackId,
      musicTitle: input.musicTitle?.slice(0, 80),
      createdAtMs: Date.now(),
    };
    this.state.videos.unshift(video);
    this.logActivity(uid, 'reel.published', `Published reel: ${video.title}`, 'video', video.id);
    this.scheduleSave();
    return video;
  }

  public deleteVideo(videoId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.videos.findIndex((v) => v.id === videoId);
    if (idx < 0) return { ok: false, error: 'Reel not found.', code: 404 };
    if (this.state.videos[idx].ownerId !== actorUid) {
      return { ok: false, error: 'You can only delete your own reels.', code: 403 };
    }
    this.state.videos.splice(idx, 1);
    delete this.state.videoComments[videoId];
    delete this.state.videoLikes[videoId];
    delete this.state.videoSaves[videoId];
    this.scheduleSave();
    return { ok: true };
  }

  public toggleVideoLike(videoId: string, uid: string): { liked: boolean; likesCount: number } | null {
    const video = this.state.videos.find((v) => v.id === videoId);
    if (!video) return null;
    const list = this.state.videoLikes[videoId] || [];
    const idx = list.indexOf(uid);
    let liked = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      video.likesCount = Math.max(0, video.likesCount - 1);
    } else {
      list.push(uid);
      video.likesCount += 1;
      liked = true;
    }
    this.state.videoLikes[videoId] = list;
    this.scheduleSave();
    return { liked, likesCount: video.likesCount };
  }

  public incrementVideoView(videoId: string): number | null {
    const video = this.state.videos.find((v) => v.id === videoId);
    if (!video) return null;
    video.viewsCount = (video.viewsCount || 0) + 1;
    this.scheduleSave();
    return video.viewsCount;
  }

  public toggleVideoSave(videoId: string, uid: string): { saved: boolean; savesCount: number } | null {
    const video = this.state.videos.find((v) => v.id === videoId);
    if (!video) return null;
    const list = this.state.videoSaves[videoId] || [];
    const idx = list.indexOf(uid);
    let saved = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      video.savesCount = Math.max(0, (video.savesCount || 0) - 1);
    } else {
      list.push(uid);
      video.savesCount = (video.savesCount || 0) + 1;
      saved = true;
    }
    this.state.videoSaves[videoId] = list;
    this.scheduleSave();
    return { saved, savesCount: video.savesCount };
  }

  public getVideoComments(videoId: string): VideoComment[] {
    return (this.state.videoComments[videoId] || []).slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public addVideoComment(videoId: string, authorUid: string, text: string): VideoComment | null {
    const video = this.state.videos.find((v) => v.id === videoId);
    if (!video) return null;
    const author = this.getOrCreateProfile(authorUid, 'Member');
    const cmt: VideoComment = {
      id: createId('vcmt'),
      videoId,
      authorId: author.uid,
      authorName: author.name,
      text: text.trim().slice(0, 600),
      createdAtMs: Date.now(),
    };
    const list = this.state.videoComments[videoId] || [];
    list.unshift(cmt);
    this.state.videoComments[videoId] = list;
    video.commentsCount += 1;
    this.scheduleSave();
    return cmt;
  }

  // ---------- 24h DM Notes, Collections, Close Friends, Safety & Notification Controls ----------
  public createDmNote(uid: string, text: string, musicTitle?: string): DmNoteRecord {
    const owner = this.getOrCreateProfile(uid, 'Member');
    const now = Date.now();
    const note: DmNoteRecord = {
      id: createId('note'),
      ownerId: owner.uid,
      authorName: owner.name,
      authorHandle: owner.handle,
      authorAvatarUrl: owner.avatarUrl,
      text: text.trim().slice(0, 100),
      musicTitle: musicTitle?.trim().slice(0, 80) || undefined,
      createdAtMs: now,
      expiresAtMs: now + 24 * 3600_000,
    };
    this.state.notes = [note, ...this.state.notes.filter((n) => n.ownerId !== owner.uid)];
    this.scheduleSave();
    return note;
  }

  public deleteDmNote(noteId: string, actorUid: string): boolean {
    const idx = this.state.notes.findIndex((n) => n.id === noteId && n.ownerId === actorUid);
    if (idx < 0) return false;
    this.state.notes.splice(idx, 1);
    this.scheduleSave();
    return true;
  }

  public getSavedCollections(uid: string): SavedCollectionRecord[] {
    const list = this.state.savedCollections[uid];
    if (list && list.length > 0) return list;
    return [
      {
        id: `col-default-${uid.slice(0, 8)}`,
        ownerId: uid,
        name: 'Inspiration & Ideas',
        postIds: [],
        updatedAtMs: Date.now(),
      },
    ];
  }

  public savePostToCollection(
    uid: string,
    collectionId: string | null,
    collectionName: string,
    postId: string,
    coverUrl?: string
  ): SavedCollectionRecord {
    const userColls = [...this.getSavedCollections(uid)];
    let target = collectionId ? userColls.find((c) => c.id === collectionId) : undefined;
    if (!target && collectionName) {
      target = userColls.find((c) => c.name.toLowerCase() === collectionName.trim().toLowerCase());
    }
    const cleanCover = coverUrl ? sanitizeExternalUrl(coverUrl) : undefined;
    if (!target) {
      target = {
        id: createId('col'),
        ownerId: uid,
        name: (collectionName || 'Saved').trim().slice(0, 60),
        postIds: [postId],
        coverUrl: cleanCover || undefined,
        updatedAtMs: Date.now(),
      };
      userColls.unshift(target);
    } else {
      if (!target.postIds.includes(postId)) {
        target.postIds.push(postId);
      }
      if (!target.coverUrl && cleanCover) {
        target.coverUrl = cleanCover;
      }
      target.updatedAtMs = Date.now();
    }
    this.state.savedCollections[uid] = userColls;
    this.scheduleSave();
    return target;
  }

  public toggleCloseFriend(ownerUid: string, targetUid: string, currentlyClose?: boolean): string[] {
    const list = [...(this.state.closeFriends[ownerUid] || [])];
    const idx = list.indexOf(targetUid);
    const shouldRemove = currentlyClose !== undefined ? currentlyClose : idx >= 0;
    if (shouldRemove && idx >= 0) list.splice(idx, 1);
    else if (!shouldRemove && idx < 0) list.push(targetUid);
    this.state.closeFriends[ownerUid] = list;
    this.scheduleSave();
    return list;
  }

  public blockUser(ownerUid: string, targetUid: string): string[] {
    if (ownerUid === targetUid) return this.state.blockedUsers[ownerUid] || [];
    const list = [...(this.state.blockedUsers[ownerUid] || [])];
    if (!list.includes(targetUid)) {
      list.push(targetUid);
      this.state.blockedUsers[ownerUid] = list;
      this.state.following[ownerUid] = (this.state.following[ownerUid] || []).filter((id) => id !== targetUid);
      this.state.followers[targetUid] = (this.state.followers[targetUid] || []).filter((id) => id !== ownerUid);
      this.scheduleSave();
    }
    return list;
  }

  public unblockUser(ownerUid: string, targetUid: string): string[] {
    const list = (this.state.blockedUsers[ownerUid] || []).filter((id) => id !== targetUid);
    this.state.blockedUsers[ownerUid] = list;
    this.scheduleSave();
    return list;
  }

  public restrictUser(ownerUid: string, targetUid: string): string[] {
    if (ownerUid === targetUid) return this.state.restrictedUsers[ownerUid] || [];
    const list = [...(this.state.restrictedUsers[ownerUid] || [])];
    if (!list.includes(targetUid)) {
      list.push(targetUid);
      this.state.restrictedUsers[ownerUid] = list;
      this.scheduleSave();
    }
    return list;
  }

  public unrestrictUser(ownerUid: string, targetUid: string): string[] {
    const list = (this.state.restrictedUsers[ownerUid] || []).filter((id) => id !== targetUid);
    this.state.restrictedUsers[ownerUid] = list;
    this.scheduleSave();
    return list;
  }

  public saveNotificationSettings(uid: string, settings: NotificationSettings): NotificationSettings {
    const clean: NotificationSettings = {
      likes: Boolean(settings.likes),
      comments: Boolean(settings.comments),
      follows: Boolean(settings.follows),
      mentions: Boolean(settings.mentions),
      messages: Boolean(settings.messages),
      storyReplies: Boolean(settings.storyReplies),
    };
    this.state.notificationSettings[uid] = clean;
    this.scheduleSave();
    return clean;
  }

  public markNotificationRead(uid: string, notifId: string): boolean {
    const list = this.state.notifications[uid] || [];
    const target = list.find((n) => n.id === notifId);
    if (!target) return false;
    target.read = true;
    this.scheduleSave();
    return true;
  }

  public markAllNotificationsRead(uid: string): void {
    const list = this.state.notifications[uid] || [];
    for (const n of list) n.read = true;
    this.scheduleSave();
  }

  public submitVerification(uid: string, input: { fullName: string; affiliation: string; proofUrl?: string }) {
    const rec = {
      id: createId('ver'),
      uid,
      fullName: input.fullName.trim().slice(0, 100),
      affiliation: input.affiliation.trim().slice(0, 160),
      proofUrl: sanitizeExternalUrl(input.proofUrl),
      status: 'pending' as const,
      createdAtMs: Date.now(),
    };
    this.state.verifications.unshift(rec);
    this.logActivity(uid, 'verification.submitted', 'Submitted verification request', 'user', uid);
    this.scheduleSave();
    return rec;
  }

  // ---------- Follow & Private Account Requests ----------
  public followOrRequest(actorUid: string, targetUid: string): { status: 'following' | 'unfollowed' | 'requested' | 'cancelled' } {
    if (actorUid === targetUid) return { status: 'unfollowed' };
    const following = this.state.following[actorUid] || [];
    const followers = this.state.followers[targetUid] || [];
    const target = this.state.profiles.find((p) => p.uid === targetUid);
    const actor = this.getOrCreateProfile(actorUid, 'Member');

    if (following.includes(targetUid)) {
      this.state.following[actorUid] = following.filter((id) => id !== targetUid);
      this.state.followers[targetUid] = followers.filter((id) => id !== actorUid);
      this.scheduleSave();
      return { status: 'unfollowed' };
    }

    const existingReqIdx = this.state.followRequests.findIndex(
      (r) => r.requesterId === actorUid && r.targetId === targetUid && r.status === 'pending'
    );
    if (existingReqIdx >= 0) {
      this.state.followRequests.splice(existingReqIdx, 1);
      this.scheduleSave();
      return { status: 'cancelled' };
    }

    if (target?.isPrivate) {
      const req: FollowRequestRecord = {
        id: createId('freq'),
        requesterId: actorUid,
        requesterName: actor.name,
        requesterHandle: actor.handle,
        requesterAvatarUrl: actor.avatarUrl,
        targetId: targetUid,
        status: 'pending',
        createdAtMs: Date.now(),
      };
      this.state.followRequests.unshift(req);
      this.pushNotification({
        recipientId: targetUid,
        senderId: actorUid,
        senderName: actor.name,
        type: 'follow',
        summary: `${actor.name} requested to follow you.`,
      });
      this.scheduleSave();
      return { status: 'requested' };
    }

    following.push(targetUid);
    followers.push(actorUid);
    this.state.following[actorUid] = following;
    this.state.followers[targetUid] = followers;
    this.pushNotification({
      recipientId: targetUid,
      senderId: actorUid,
      senderName: actor.name,
      type: 'follow',
      summary: `${actor.name} started following you.`,
    });
    this.logActivity(actorUid, 'user.followed', `Followed ${target?.name || targetUid}`, 'user', targetUid);
    this.scheduleSave();
    return { status: 'following' };
  }

  public respondToFollowRequest(
    requestId: string,
    targetUid: string,
    decision: 'accepted' | 'declined'
  ): { ok: boolean; error?: string; code?: number } {
    const req = this.state.followRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Follow request not found.', code: 404 };
    if (req.targetId !== targetUid) return { ok: false, error: 'Unauthorized.', code: 403 };
    req.status = decision;
    if (decision === 'accepted') {
      const following = this.state.following[req.requesterId] || [];
      if (!following.includes(targetUid)) following.push(targetUid);
      this.state.following[req.requesterId] = following;

      const followers = this.state.followers[targetUid] || [];
      if (!followers.includes(req.requesterId)) followers.push(req.requesterId);
      this.state.followers[targetUid] = followers;

      const target = this.getOrCreateProfile(targetUid, 'Member');
      this.pushNotification({
        recipientId: req.requesterId,
        senderId: targetUid,
        senderName: target.name,
        type: 'follow',
        summary: `${target.name} accepted your follow request.`,
      });
    }
    this.scheduleSave();
    return { ok: true };
  }

  public toggleFollowHashtag(uid: string, tag: string): string[] {
    const clean = tag.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
    if (!clean) return this.state.followedHashtags[uid] || [];
    const list = this.state.followedHashtags[uid] || [];
    const idx = list.indexOf(clean);
    if (idx >= 0) list.splice(idx, 1);
    else list.unshift(clean);
    this.state.followedHashtags[uid] = list;
    this.scheduleSave();
    return list;
  }

  // ---------- Messaging (Strict Participant Access Control) ----------
  public isConversationParticipant(conversationId: string, uid: string): boolean {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    return Boolean(conv && conv.participantIds.includes(uid));
  }

  public listConversations(uid: string): Array<ConversationRecord & { unreadCount: number }> {
    return this.state.conversations
      .filter((c) => c.participantIds.includes(uid))
      .map((c) => {
        const receipts = this.state.readReceipts[c.id] || [];
        const myReceipt = receipts.find((r) => r.userId === uid);
        const lastRead = myReceipt?.lastReadAtMs || 0;
        const msgs = this.state.messages[c.id] || [];
        const unreadCount = msgs.filter(
          (m) => !m.deletedAtMs && m.senderId !== uid && m.createdAtMs > lastRead
        ).length;
        return { ...c, unreadCount };
      })
      .sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
  }

  public createConversation(
    creatorUid: string,
    input: {
      type: 'direct' | 'group';
      title: string;
      memberUids: string[];
      memberNames?: Record<string, string>;
      requestStatus?: 'accepted' | 'pending' | 'declined';
    }
  ): ConversationRecord {
    const creator = this.getOrCreateProfile(creatorUid, 'Member');
    const participantIds = Array.from(new Set([creatorUid, ...input.memberUids]));
    const participantNames: Record<string, string> = { [creatorUid]: creator.name };
    for (const id of input.memberUids) {
      const p = this.state.profiles.find((x) => x.uid === id);
      participantNames[id] = p?.name || input.memberNames?.[id] || 'Member';
    }
    const conv: ConversationRecord = {
      id: createId('conv'),
      type: input.type,
      title: (input.title || 'Conversation').slice(0, 100),
      creatorId: creatorUid,
      participantIds,
      participantNames,
      requestStatus: input.requestStatus || 'accepted',
      lastMessageText: 'Conversation started',
      lastMessageAtMs: Date.now(),
    };
    this.state.conversations.unshift(conv);
    this.scheduleSave();
    return conv;
  }

  public updateConversationRequestStatus(
    conversationId: string,
    actorUid: string,
    status: 'accepted' | 'declined'
  ): { conversation?: ConversationRecord; error?: string; code?: number } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { error: 'Conversation not found.', code: 404 };
    if (!conv.participantIds.includes(actorUid)) return { error: 'Access denied.', code: 403 };
    conv.requestStatus = status;
    this.scheduleSave();
    return { conversation: conv };
  }

  public getReadReceipts(conversationId: string, requesterUid: string): { receipts?: ReadReceipt[]; error?: string; code?: number } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { error: 'Conversation not found.', code: 404 };
    if (!conv.participantIds.includes(requesterUid)) return { error: 'Access denied.', code: 403 };
    return { receipts: this.state.readReceipts[conversationId] || [] };
  }

  public getMessages(conversationId: string, requesterUid: string): { messages?: ChatMessageRecord[]; error?: string; code?: number } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { error: 'Conversation not found.', code: 404 };
    if (!conv.participantIds.includes(requesterUid)) return { error: 'Access denied to this conversation.', code: 403 };
    const messages = (this.state.messages[conversationId] || []).slice().sort((a, b) => a.createdAtMs - b.createdAtMs);
    return { messages };
  }

  public sendMessage(
    conversationId: string,
    senderUid: string,
    input: {
      kind: ChatMessageRecord['kind'];
      text: string;
      attachmentTitle?: string;
      attachmentRefId?: string;
      mediaUrl?: string;
      mediaType?: ChatMessageRecord['mediaType'];
      audioDurationSec?: number;
      storyRefId?: string;
      replyToId?: string;
      replyToText?: string;
      replyToSender?: string;
    }
  ): { message?: ChatMessageRecord; error?: string; code?: number } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { error: 'Conversation not found.', code: 404 };
    if (!conv.participantIds.includes(senderUid)) return { error: 'Access denied.', code: 403 };

    const sender = this.getOrCreateProfile(senderUid, 'Member');
    const msg: ChatMessageRecord = {
      id: createId('msg'),
      conversationId,
      senderId: senderUid,
      senderName: sender.name,
      kind: input.kind,
      text: input.text.slice(0, 2000),
      attachmentTitle: input.attachmentTitle?.slice(0, 120),
      attachmentRefId: input.attachmentRefId,
      mediaUrl: input.mediaUrl ? sanitizeExternalUrl(input.mediaUrl) : undefined,
      mediaType: input.mediaType,
      audioDurationSec: input.audioDurationSec,
      storyRefId: input.storyRefId,
      replyToId: input.replyToId,
      replyToText: input.replyToText?.slice(0, 160),
      replyToSender: input.replyToSender?.slice(0, 80),
      createdAtMs: Date.now(),
    };
    const list = this.state.messages[conversationId] || [];
    list.push(msg);
    this.state.messages[conversationId] = list;
    conv.lastMessageText = msg.text || msg.attachmentTitle || (msg.mediaType ? `${msg.mediaType} message` : 'Message');
    conv.lastMessageAtMs = msg.createdAtMs;

    for (const pid of conv.participantIds) {
      if (pid !== senderUid) {
        this.pushNotification({
          recipientId: pid,
          senderId: senderUid,
          senderName: sender.name,
          type: input.kind === 'story_reply' ? 'story_reply' : 'message',
          summary: `${sender.name}: ${conv.lastMessageText.slice(0, 60)}`,
        });
      }
    }
    this.scheduleSave();
    return { message: msg };
  }

  public deleteMessage(
    conversationId: string,
    messageId: string,
    actorUid: string
  ): { ok: boolean; error?: string; code?: number } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(actorUid)) return { ok: false, error: 'Access denied.', code: 403 };
    const list = this.state.messages[conversationId] || [];
    const msg = list.find((m) => m.id === messageId);
    if (!msg) return { ok: false, error: 'Message not found.', code: 404 };
    if (msg.senderId !== actorUid) return { ok: false, error: 'You can only unsend your own messages.', code: 403 };
    msg.text = 'This message was unsent.';
    msg.mediaUrl = undefined;
    msg.deletedAtMs = Date.now();
    this.scheduleSave();
    return { ok: true };
  }

  public reactToMessage(conversationId: string, messageId: string, uid: string, emoji: string): Record<string, string> | null {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(uid)) return null;
    const msg = (this.state.messages[conversationId] || []).find((m) => m.id === messageId);
    if (!msg) return null;
    const next = { ...(msg.reactions || {}) };
    if (next[uid] === emoji) delete next[uid];
    else next[uid] = emoji.slice(0, 8);
    msg.reactions = next;
    this.scheduleSave();
    return next;
  }

  public markConversationRead(conversationId: string, uid: string): void {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(uid)) return;
    const user = this.getOrCreateProfile(uid, 'Member');
    const receipts = this.state.readReceipts[conversationId] || [];
    const existing = receipts.find((r) => r.userId === uid);
    if (existing) existing.lastReadAtMs = Date.now();
    else receipts.push({ userId: uid, userName: user.name, lastReadAtMs: Date.now() });
    this.state.readReceipts[conversationId] = receipts;
    this.scheduleSave();
  }

  // ---------- Connections, Projects, Opportunities, Communities, Events, Mentorships ----------
  public listConnections(uid: string): ConnectionRecord[] {
    return this.state.connections
      .filter((c) => c.senderId === uid || c.recipientId === uid)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public sendConnectionRequest(
    senderUid: string,
    recipientUid: string,
    recipientName: string,
    note: string
  ): ConnectionRecord {
    const sender = this.getOrCreateProfile(senderUid, 'Member');
    const recipient = this.state.profiles.find((p) => p.uid === recipientUid);
    const existing = this.state.connections.find(
      (c) =>
        (c.senderId === senderUid && c.recipientId === recipientUid) ||
        (c.senderId === recipientUid && c.recipientId === senderUid)
    );
    if (existing && existing.status !== 'declined') return existing;

    const conn: ConnectionRecord = {
      id: createId('conn'),
      senderId: senderUid,
      senderName: sender.name,
      recipientId: recipientUid,
      recipientName: recipient?.name || recipientName || 'Member',
      note: note.trim().slice(0, 500),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    this.state.connections.unshift(conn);
    if (!recipient?.isCatalog) {
      this.pushNotification({
        recipientId: recipientUid,
        senderId: senderUid,
        senderName: sender.name,
        type: 'connection',
        summary: conn.note || 'Sent you a connection invitation.',
      });
    }
    this.logActivity(senderUid, 'connection.requested', `Sent connection invite to ${conn.recipientName}`, 'user', recipientUid);
    this.scheduleSave();
    return conn;
  }

  public updateConnectionStatus(
    connectionId: string,
    actorUid: string,
    status: 'accepted' | 'declined'
  ): { connection?: ConnectionRecord; error?: string; code?: number } {
    const conn = this.state.connections.find((c) => c.id === connectionId);
    if (!conn) return { error: 'Connection request not found.', code: 404 };
    if (conn.recipientId !== actorUid && conn.senderId !== actorUid) {
      return { error: 'Unauthorized.', code: 403 };
    }
    conn.status = status;
    if (status === 'accepted') {
      const actor = this.getOrCreateProfile(actorUid, 'Member');
      this.pushNotification({
        recipientId: conn.senderId,
        senderId: actorUid,
        senderName: actor.name,
        type: 'connection',
        summary: `${actor.name} accepted your connection request.`,
      });
    }
    this.scheduleSave();
    return { connection: conn };
  }

  public deleteConnection(connectionId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.connections.findIndex((c) => c.id === connectionId);
    if (idx < 0) return { ok: false, error: 'Connection not found.', code: 404 };
    const conn = this.state.connections[idx];
    if (conn.senderId !== actorUid && conn.recipientId !== actorUid) {
      return { ok: false, error: 'Unauthorized.', code: 403 };
    }
    this.state.connections.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  public listMentorships(uid: string): MentorshipRecord[] {
    return this.state.mentorships
      .filter((m) => m.menteeId === uid || m.mentorId === uid)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public requestMentorship(
    menteeUid: string,
    mentorUid: string,
    mentorName: string,
    focus: string,
    note: string
  ): MentorshipRecord {
    const mentee = this.getOrCreateProfile(menteeUid, 'Member');
    const mentor = this.state.profiles.find((p) => p.uid === mentorUid);
    const rec: MentorshipRecord = {
      id: createId('ment'),
      menteeId: menteeUid,
      menteeName: mentee.name,
      mentorId: mentorUid,
      mentorName: mentor?.name || mentorName || 'Mentor',
      focus: focus.trim().slice(0, 140),
      note: note.trim().slice(0, 600),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    this.state.mentorships.unshift(rec);
    if (!mentor?.isCatalog) {
      this.pushNotification({
        recipientId: mentorUid,
        senderId: menteeUid,
        senderName: mentee.name,
        type: 'mentorship',
        summary: `${mentee.name} requested mentorship on ${rec.focus}.`,
      });
    }
    this.scheduleSave();
    return rec;
  }

  public updateMentorshipStatus(
    mentorshipId: string,
    actorUid: string,
    status: 'accepted' | 'declined'
  ): { mentorship?: MentorshipRecord; error?: string; code?: number } {
    const rec = this.state.mentorships.find((m) => m.id === mentorshipId);
    if (!rec) return { error: 'Mentorship request not found.', code: 404 };
    if (rec.mentorId !== actorUid && rec.menteeId !== actorUid) {
      return { error: 'Unauthorized.', code: 403 };
    }
    rec.status = status;
    this.scheduleSave();
    return { mentorship: rec };
  }

  public createProject(ownerUid: string, input: Partial<ProjectShowcase>): ProjectShowcase {
    const owner = this.getOrCreateProfile(ownerUid, 'Builder');
    const proj: ProjectShowcase = {
      id: createId('proj'),
      ownerId: owner.uid,
      ownerName: owner.name,
      title: (input.title || 'Untitled Project').trim().slice(0, 120),
      tagline: (input.tagline || '').trim().slice(0, 220),
      mission: (input.mission || '').trim().slice(0, 1800),
      progress: (input.progress || '').trim().slice(0, 1200),
      stage: input.stage || 'Concept',
      industry: (input.industry || owner.industry || 'Software & AI').slice(0, 80),
      neededSkills: (input.neededSkills || []).slice(0, 20),
      neededRoles: (input.neededRoles || []).slice(0, 15),
      bannerUrl: sanitizeExternalUrl(input.bannerUrl) || '/src/assets/images/project_ai_team_collab_1798276039701.jpg',
      introVideoUrl: sanitizeExternalUrl(input.introVideoUrl),
      city: (input.city || owner.city || '').slice(0, 80),
      country: (input.country || owner.country || '').slice(0, 80),
      visibility: input.visibility === 'private' ? 'private' : 'public',
      createdAtMs: Date.now(),
    };
    this.state.projects.unshift(proj);
    this.logActivity(ownerUid, 'project.created', `Launched project showcase: ${proj.title}`, 'project', proj.id);
    this.scheduleSave();
    return proj;
  }

  public getProjectUpdates(projectId: string): ProjectUpdateRecord[] {
    return (this.state.projectUpdates[projectId] || []).slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public postProjectUpdate(
    projectId: string,
    authorUid: string,
    title: string,
    body: string
  ): { update?: ProjectUpdateRecord; error?: string; code?: number } {
    const project = this.state.projects.find((p) => p.id === projectId);
    if (!project) return { error: 'Project not found.', code: 404 };
    if (project.ownerId !== authorUid) return { error: 'Only the project owner can post updates.', code: 403 };
    const author = this.getOrCreateProfile(authorUid, 'Builder');
    const update: ProjectUpdateRecord = {
      id: createId('upd'),
      projectId,
      authorId: authorUid,
      authorName: author.name,
      title: title.trim().slice(0, 140),
      body: body.trim().slice(0, 2000),
      createdAtMs: Date.now(),
    };
    const list = this.state.projectUpdates[projectId] || [];
    list.unshift(update);
    this.state.projectUpdates[projectId] = list;
    this.scheduleSave();
    return { update };
  }

  public getProjectInterests(projectId: string): ProjectInterestRecord[] {
    return (this.state.projectInterests[projectId] || []).slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public expressProjectInterest(projectId: string, userUid: string, message: string): ProjectInterestRecord | null {
    const project = this.state.projects.find((p) => p.id === projectId);
    if (!project) return null;
    const user = this.getOrCreateProfile(userUid, 'Builder');
    const rec: ProjectInterestRecord = {
      id: createId('int'),
      projectId,
      userId: userUid,
      userName: user.name,
      message: message.trim().slice(0, 800),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    const list = this.state.projectInterests[projectId] || [];
    list.unshift(rec);
    this.state.projectInterests[projectId] = list;
    this.pushNotification({
      recipientId: project.ownerId,
      senderId: userUid,
      senderName: user.name,
      type: 'project',
      summary: `${user.name} applied to collaborate on ${project.title}.`,
    });
    this.scheduleSave();
    return rec;
  }

  public updateProjectInterestStatus(
    projectId: string,
    ownerUid: string,
    applicantUid: string,
    status: 'accepted' | 'declined'
  ): { ok: boolean; error?: string; code?: number } {
    const project = this.state.projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, error: 'Project not found.', code: 404 };
    if (project.ownerId !== ownerUid) return { ok: false, error: 'Only project owner can manage applicants.', code: 403 };
    const list = this.state.projectInterests[projectId] || [];
    const item = list.find((i) => i.userId === applicantUid);
    if (!item) return { ok: false, error: 'Applicant not found.', code: 404 };
    item.status = status;
    this.scheduleSave();
    return { ok: true };
  }

  public createCollabOpportunity(ownerUid: string, input: Partial<CollaborationOpportunity>): CollaborationOpportunity {
    const owner = this.getOrCreateProfile(ownerUid, 'Builder');
    const opp: CollaborationOpportunity = {
      id: createId('opp'),
      ownerId: owner.uid,
      ownerName: owner.name,
      category: input.category || 'Collaborator',
      title: (input.title || 'Collaboration Opportunity').trim().slice(0, 140),
      description: (input.description || '').trim().slice(0, 1400),
      skillsNeeded: (input.skillsNeeded || []).slice(0, 15),
      region: (input.region || owner.region || 'Global').slice(0, 80),
      industry: (input.industry || owner.industry || 'Software & AI').slice(0, 80),
      commitment: (input.commitment || 'Flexible').slice(0, 80),
      status: 'open',
      createdAtMs: Date.now(),
    };
    this.state.opportunities.unshift(opp);
    this.scheduleSave();
    return opp;
  }

  public respondToCollabOpportunity(opportunityId: string, userUid: string, pitch: string): boolean {
    const opp = this.state.opportunities.find((o) => o.id === opportunityId);
    if (!opp) return false;
    const user = this.getOrCreateProfile(userUid, 'Builder');
    const list = this.state.opportunityResponses[opportunityId] || [];
    list.push({ userId: userUid, userName: user.name, pitch: pitch.trim().slice(0, 800), createdAtMs: Date.now() });
    this.state.opportunityResponses[opportunityId] = list;
    this.pushNotification({
      recipientId: opp.ownerId,
      senderId: userUid,
      senderName: user.name,
      type: 'opportunity',
      summary: `${user.name} responded to "${opp.title}".`,
    });
    this.scheduleSave();
    return true;
  }

  public createCommunity(creatorUid: string, input: Partial<CommunityRecord>): CommunityRecord {
    const creator = this.getOrCreateProfile(creatorUid, 'Builder');
    const comm: CommunityRecord = {
      id: createId('comm'),
      creatorId: creator.uid,
      creatorName: creator.name,
      name: (input.name || 'New Community').trim().slice(0, 100),
      topic: (input.topic || 'General').trim().slice(0, 80),
      kind: input.kind || 'Community',
      description: (input.description || '').trim().slice(0, 800),
      membersCount: 1,
      visibility: input.visibility === 'private' ? 'private' : 'public',
      createdAtMs: Date.now(),
    };
    this.state.communities.unshift(comm);
    this.state.communityMembers[comm.id] = [creatorUid];
    this.scheduleSave();
    return comm;
  }

  public toggleCommunityMembership(communityId: string, uid: string): { joined: boolean; membersCount: number } | null {
    const comm = this.state.communities.find((c) => c.id === communityId);
    if (!comm) return null;
    const list = this.state.communityMembers[communityId] || [];
    const idx = list.indexOf(uid);
    let joined = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      comm.membersCount = Math.max(0, comm.membersCount - 1);
    } else {
      list.push(uid);
      comm.membersCount += 1;
      joined = true;
    }
    this.state.communityMembers[communityId] = list;
    this.scheduleSave();
    return { joined, membersCount: comm.membersCount };
  }

  public getCommunityPosts(communityId: string): CommunityPostRecord[] {
    return (this.state.communityPosts[communityId] || []).slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public postCommunityMessage(communityId: string, authorUid: string, body: string): CommunityPostRecord | null {
    const comm = this.state.communities.find((c) => c.id === communityId);
    if (!comm) return null;
    const author = this.getOrCreateProfile(authorUid, 'Builder');
    const post: CommunityPostRecord = {
      id: createId('cpost'),
      communityId,
      authorId: authorUid,
      authorName: author.name,
      body: body.trim().slice(0, 1400),
      createdAtMs: Date.now(),
    };
    const list = this.state.communityPosts[communityId] || [];
    list.unshift(post);
    this.state.communityPosts[communityId] = list;
    this.scheduleSave();
    return post;
  }

  public createEvent(hostUid: string, input: Partial<NetworkingEventRecord>): NetworkingEventRecord {
    const host = this.getOrCreateProfile(hostUid, 'Builder');
    const evt: NetworkingEventRecord = {
      id: createId('evt'),
      hostId: hostUid,
      hostName: host.name,
      title: (input.title || 'New Event').trim().slice(0, 140),
      description: (input.description || '').trim().slice(0, 1400),
      category: (input.category || 'Meetup').trim().slice(0, 60),
      format: input.format || 'Online',
      location: (input.location || 'Online Room').trim().slice(0, 120),
      dateIso: input.dateIso || new Date(Date.now() + 86400_000).toISOString(),
      attendeesCount: 1,
      createdAtMs: Date.now(),
    };
    this.state.events.unshift(evt);
    this.state.eventAttendees[evt.id] = [hostUid];
    this.scheduleSave();
    return evt;
  }

  public toggleEventRsvp(eventId: string, uid: string): { going: boolean; attendeesCount: number } | null {
    const evt = this.state.events.find((e) => e.id === eventId);
    if (!evt) return null;
    const list = this.state.eventAttendees[eventId] || [];
    const idx = list.indexOf(uid);
    let going = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      evt.attendeesCount = Math.max(0, evt.attendeesCount - 1);
    } else {
      list.push(uid);
      evt.attendeesCount += 1;
      going = true;
    }
    this.state.eventAttendees[eventId] = list;
    this.scheduleSave();
    return { going, attendeesCount: evt.attendeesCount };
  }

  // ---------- Privacy Export & Safe Account Deletion ----------
  public exportUserData(uid: string) {
    return {
      exportedAt: new Date().toISOString(),
      service: 'Meridian',
      profile: this.state.profiles.find((p) => p.uid === uid) || null,
      privateContact: this.state.privateContacts[uid] || null,
      posts: this.state.posts.filter((p) => p.ownerId === uid),
      comments: Object.values(this.state.postComments)
        .flat()
        .filter((c) => c.authorId === uid),
      videos: this.state.videos.filter((v) => v.ownerId === uid),
      stories: this.state.stories.filter((s) => s.ownerId === uid),
      highlights: this.state.highlights.filter((h) => h.ownerId === uid),
      savedCollections: this.state.savedCollections[uid] || [],
      followingIds: this.state.following[uid] || [],
      followerIds: this.state.followers[uid] || [],
      followedHashtags: this.state.followedHashtags[uid] || [],
      closeFriendIds: this.state.closeFriends[uid] || [],
      blockedIds: this.state.blockedUsers[uid] || [],
      restrictedIds: this.state.restrictedUsers[uid] || [],
      notifications: this.state.notifications[uid] || [],
      notificationSettings: this.state.notificationSettings[uid] || DEFAULT_NOTIF_SETTINGS,
      activityLogs: this.state.activityLogs[uid] || [],
      recentSearches: this.state.recentSearches[uid] || [],
      conversations: this.state.conversations.filter((c) => c.participantIds.includes(uid)),
      connections: this.listConnections(uid),
      mentorships: this.listMentorships(uid),
      projects: this.state.projects.filter((p) => p.ownerId === uid),
      workspaces: this.listWorkspaces(uid),
      startupBlueprints: this.listStartupBuilderProjects(uid),
      aiMemories: this.listAiMemories(uid),
      feedPreferences: this.getFeedPreferences(uid),
    };
  }

  public deleteUserAccount(uid: string): { deletedPosts: number; deletedVideos: number; deletedStories: number } {
    const removedPostIds = new Set(this.state.posts.filter((p) => p.ownerId === uid).map((p) => p.id));
    const postCountBefore = this.state.posts.length;
    this.state.posts = this.state.posts.filter((p) => p.ownerId !== uid);
    const deletedPosts = postCountBefore - this.state.posts.length;
    for (const pid of removedPostIds) {
      delete this.state.postComments[pid];
      delete this.state.postLikes[pid];
      delete this.state.postSaves[pid];
      if (this.state.postReposts) delete this.state.postReposts[pid];
      delete this.state.postPollVotes[pid];
    }

    const removedVideoIds = new Set(this.state.videos.filter((v) => v.ownerId === uid).map((v) => v.id));
    const vidCountBefore = this.state.videos.length;
    this.state.videos = this.state.videos.filter((v) => v.ownerId !== uid);
    const deletedVideos = vidCountBefore - this.state.videos.length;
    for (const vid of removedVideoIds) {
      delete this.state.videoComments[vid];
      delete this.state.videoLikes[vid];
      delete this.state.videoSaves[vid];
    }

    const removedStoryIds = new Set(this.state.stories.filter((s) => s.ownerId === uid).map((s) => s.id));
    const storyCountBefore = this.state.stories.length;
    this.state.stories = this.state.stories.filter((s) => s.ownerId !== uid);
    const deletedStories = storyCountBefore - this.state.stories.length;
    for (const sid of removedStoryIds) {
      delete this.state.storyViews[sid];
      delete this.state.storyReactions[sid];
      delete this.state.storyPollVotes[sid];
    }

    this.state.profiles = this.state.profiles.filter((p) => p.uid !== uid);
    this.state.highlights = this.state.highlights.filter((h) => h.ownerId !== uid);
    this.state.notes = this.state.notes.filter((n) => n.ownerId !== uid);
    this.state.followRequests = this.state.followRequests.filter(
      (r) => r.requesterId !== uid && r.targetId !== uid
    );
    this.state.connections = this.state.connections.filter((c) => c.senderId !== uid && c.recipientId !== uid);
    this.state.mentorships = this.state.mentorships.filter((m) => m.menteeId !== uid && m.mentorId !== uid);

    const removedProjectIds = new Set(this.state.projects.filter((p) => p.ownerId === uid).map((p) => p.id));
    this.state.projects = this.state.projects.filter((p) => p.ownerId !== uid);
    for (const pid of removedProjectIds) {
      delete this.state.projectUpdates[pid];
      delete this.state.projectInterests[pid];
    }
    this.state.opportunities = this.state.opportunities.filter((o) => o.ownerId !== uid);
    this.state.reports = this.state.reports.filter((r) => r.reporterId !== uid);
    this.state.verifications = this.state.verifications.filter((v) => v.uid !== uid);

    this.state.startupBuilderProjects = this.state.startupBuilderProjects.filter((p) => p.ownerId !== uid);
    this.state.workspaces = this.state.workspaces
      .filter((w) => w.ownerId !== uid)
      .map((w) => ({ ...w, memberIds: w.memberIds.filter((id) => id !== uid) }));
    this.state.productLaunches = this.state.productLaunches
      .filter((l) => l.ownerId !== uid)
      .map((l) => ({ ...l, upvotes: l.upvotes.filter((id) => id !== uid) }));
    this.state.investorProfiles = this.state.investorProfiles.filter((i) => i.ownerId !== uid);
    this.state.opportunityListings = this.state.opportunityListings.filter((o) => o.ownerId !== uid);
    this.state.marketplaceServices = this.state.marketplaceServices.filter((s) => s.sellerId !== uid);
    this.state.marketplaceOrders = this.state.marketplaceOrders.filter((o) => o.buyerId !== uid && o.sellerId !== uid);
    this.state.learningResources = this.state.learningResources
      .filter((r) => r.authorId !== uid)
      .map((r) => ({ ...r, bookmarks: r.bookmarks.filter((id) => id !== uid) }));
    this.state.endorsements = this.state.endorsements.filter((e) => e.targetUid !== uid && e.endorserUid !== uid);

    delete this.state.privateContacts[uid];
    delete this.state.profileViews[uid];
    delete this.state.following[uid];
    delete this.state.followers[uid];
    delete this.state.followedHashtags[uid];
    delete this.state.blockedUsers[uid];
    delete this.state.restrictedUsers[uid];
    delete this.state.closeFriends[uid];
    delete this.state.hiddenPosts[uid];
    delete this.state.savedCollections[uid];
    delete this.state.notifications[uid];
    delete this.state.notificationSettings[uid];
    delete this.state.activityLogs[uid];
    delete this.state.recentSearches[uid];
    delete this.state.aiMemories[uid];
    delete this.state.feedPreferences[uid];

    const stripFromRecord = (rec: Record<string, string[]>) => {
      for (const [key, list] of Object.entries(rec)) {
        rec[key] = list.filter((id) => id !== uid);
      }
    };
    stripFromRecord(this.state.followers);
    stripFromRecord(this.state.following);
    stripFromRecord(this.state.postLikes);
    stripFromRecord(this.state.postSaves);
    if (this.state.postReposts) stripFromRecord(this.state.postReposts);
    stripFromRecord(this.state.videoLikes);
    stripFromRecord(this.state.videoSaves);
    stripFromRecord(this.state.blockedUsers);
    stripFromRecord(this.state.restrictedUsers);
    stripFromRecord(this.state.closeFriends);
    stripFromRecord(this.state.communityMembers);
    stripFromRecord(this.state.eventAttendees);

    // Anonymize messages authored by the deleted user inside shared conversations
    for (const msgs of Object.values(this.state.messages)) {
      for (const m of msgs) {
        if (m.senderId === uid) {
          m.senderName = 'Deleted Account';
          m.text = '[Message removed]';
          m.mediaUrl = undefined;
          m.deletedAtMs = Date.now();
        }
      }
    }

    this.flushNow();
    return { deletedPosts, deletedVideos, deletedStories };
  }

  // ---------- Safety, Reports, Moderation ----------
  public submitReport(reporterId: string, input: Omit<SafetyReportRecord, 'id' | 'reporterId' | 'status' | 'createdAtMs'>): SafetyReportRecord {
    const report: SafetyReportRecord = {
      id: createId('rep'),
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId.slice(0, 128),
      reason: input.reason.slice(0, 120),
      details: input.details.slice(0, 1000),
      status: 'open',
      createdAtMs: Date.now(),
    };
    this.state.reports.unshift(report);
    this.logActivity(reporterId, 'report.submitted', `Reported ${report.targetType}: ${report.reason}`, report.targetType, report.targetId);
    this.scheduleSave();
    return report;
  }

  public addRecentSearch(uid: string, query: string): string[] {
    const clean = query.trim().slice(0, 80);
    if (!clean) return this.state.recentSearches[uid] || [];
    const list = (this.state.recentSearches[uid] || []).filter(
      (q) => q.toLowerCase() !== clean.toLowerCase()
    );
    list.unshift(clean);
    this.state.recentSearches[uid] = list.slice(0, 10);
    this.scheduleSave();
    return this.state.recentSearches[uid];
  }

  public clearRecentSearches(uid: string): void {
    this.state.recentSearches[uid] = [];
    this.scheduleSave();
  }

  public getAnalytics(uid: string) {
    const myPosts = this.state.posts.filter((p) => p.ownerId === uid);
    const myVideos = this.state.videos.filter((v) => v.ownerId === uid);
    const publishedPosts = myPosts.filter((p) => (p.status || 'published') === 'published');
    const draftPosts = myPosts.filter((p) => p.status === 'draft');
    const scheduledPosts = myPosts.filter((p) => p.status === 'scheduled');

    const likes =
      publishedPosts.reduce((s, p) => s + p.likesCount, 0) +
      myVideos.reduce((s, v) => s + v.likesCount, 0);
    const comments =
      publishedPosts.reduce((s, p) => s + p.commentsCount, 0) +
      myVideos.reduce((s, v) => s + v.commentsCount, 0);
    const saves =
      publishedPosts.reduce((s, p) => s + p.savesCount, 0) +
      myVideos.reduce((s, v) => s + v.savesCount, 0);
    const shares = publishedPosts.reduce((s, p) => s + p.sharesCount, 0);
    const reposts = publishedPosts.reduce((s, p) => s + (p.repostsCount || 0), 0);
    const videoViews = myVideos.reduce((s, v) => s + (v.viewsCount || 0), 0);
    const postViews = publishedPosts.reduce((s, p) => s + (p.viewsCount || 0), 0);
    const profileViews = this.state.profileViews[uid] || 0;

    return {
      uid,
      profileViews,
      videoViews,
      postViews,
      totalLikes: likes,
      totalComments: comments,
      totalSaves: saves,
      totalShares: shares,
      totalReposts: reposts,
      followersCount: this.getFollowerCount(uid),
      followingCount: this.getFollowingCount(uid),
      publishedCount: publishedPosts.length,
      draftCount: draftPosts.length,
      scheduledCount: scheduledPosts.length,
      reelCount: myVideos.length,
      updatedAtMs: Date.now(),
    };
  }

  // ---------- AI Context Memory (User-controlled, permission-based) ----------
  public listAiMemories(uid: string): AIMemoryItem[] {
    return (this.state.aiMemories[uid] || []).slice().sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  public addAiMemory(
    uid: string,
    input: { category: AIMemoryItem['category']; title: string; content: string }
  ): AIMemoryItem {
    const now = Date.now();
    const item: AIMemoryItem = {
      id: createId('mem'),
      userId: uid,
      category: input.category,
      title: input.title.trim().slice(0, 100),
      content: input.content.trim().slice(0, 1200),
      createdAtMs: now,
      updatedAtMs: now,
    };
    const list = this.state.aiMemories[uid] || [];
    list.unshift(item);
    this.state.aiMemories[uid] = list.slice(0, 100);
    this.logActivity(uid, 'ai.memory_added', `Saved AI memory: ${item.title}`, 'memory', item.id);
    this.scheduleSave();
    return item;
  }

  public updateAiMemory(
    uid: string,
    memoryId: string,
    patch: { title?: string; content?: string; category?: AIMemoryItem['category'] }
  ): AIMemoryItem | null {
    const list = this.state.aiMemories[uid] || [];
    const item = list.find((m) => m.id === memoryId);
    if (!item) return null;
    if (patch.title !== undefined) item.title = patch.title.trim().slice(0, 100);
    if (patch.content !== undefined) item.content = patch.content.trim().slice(0, 1200);
    if (patch.category !== undefined) item.category = patch.category;
    item.updatedAtMs = Date.now();
    this.scheduleSave();
    return item;
  }

  public deleteAiMemory(uid: string, memoryId: string): boolean {
    const list = this.state.aiMemories[uid] || [];
    const next = list.filter((m) => m.id !== memoryId);
    if (next.length === list.length) return false;
    this.state.aiMemories[uid] = next;
    this.scheduleSave();
    return true;
  }

  public clearAiMemories(uid: string): void {
    this.state.aiMemories[uid] = [];
    this.scheduleSave();
  }

  // ---------- AI Startup Builder Projects (13-Step Structured Canvas) ----------
  public listStartupBuilderProjects(uid: string): StartupBuilderProject[] {
    return this.state.startupBuilderProjects
      .filter((p) => p.ownerId === uid)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  public saveStartupBuilderProject(
    uid: string,
    input: Partial<StartupBuilderProject> & { title: string; ideaDescription: string }
  ): StartupBuilderProject {
    const now = Date.now();
    const fields = [
      input.ideaDescription,
      input.problem,
      input.targetAudience,
      input.marketResearch,
      input.competitorAnalysis,
      input.businessModel,
      input.productRoadmap,
      input.branding,
      input.websitePlan,
      input.technicalRequirements,
      input.launchStrategy,
      input.marketingPlan,
    ];
    const filled = fields.filter((v) => typeof v === 'string' && v.trim().length > 0).length;
    const progressPercent = Math.round((filled / fields.length) * 100);

    if (input.id) {
      const existing = this.state.startupBuilderProjects.find(
        (p) => p.id === input.id && p.ownerId === uid
      );
      if (existing) {
        Object.assign(existing, {
          title: input.title.trim().slice(0, 120),
          ideaDescription: (input.ideaDescription || '').slice(0, 2000),
          problem: (input.problem ?? existing.problem).slice(0, 2000),
          targetAudience: (input.targetAudience ?? existing.targetAudience).slice(0, 2000),
          marketResearch: (input.marketResearch ?? existing.marketResearch).slice(0, 3000),
          competitorAnalysis: (input.competitorAnalysis ?? existing.competitorAnalysis).slice(0, 3000),
          businessModel: (input.businessModel ?? existing.businessModel).slice(0, 2000),
          productRoadmap: (input.productRoadmap ?? existing.productRoadmap).slice(0, 3000),
          branding: (input.branding ?? existing.branding).slice(0, 2000),
          websitePlan: (input.websitePlan ?? existing.websitePlan).slice(0, 2000),
          technicalRequirements: (input.technicalRequirements ?? existing.technicalRequirements).slice(0, 3000),
          launchStrategy: (input.launchStrategy ?? existing.launchStrategy).slice(0, 2000),
          marketingPlan: (input.marketingPlan ?? existing.marketingPlan).slice(0, 2000),
          currentStep: input.currentStep ?? existing.currentStep,
          progressPercent,
          updatedAtMs: now,
        });
        this.scheduleSave();
        return existing;
      }
    }

    const project: StartupBuilderProject = {
      id: createId('sbp'),
      ownerId: uid,
      title: input.title.trim().slice(0, 120),
      ideaDescription: (input.ideaDescription || '').slice(0, 2000),
      problem: (input.problem || '').slice(0, 2000),
      targetAudience: (input.targetAudience || '').slice(0, 2000),
      marketResearch: (input.marketResearch || '').slice(0, 3000),
      competitorAnalysis: (input.competitorAnalysis || '').slice(0, 3000),
      businessModel: (input.businessModel || '').slice(0, 2000),
      productRoadmap: (input.productRoadmap || '').slice(0, 3000),
      branding: (input.branding || '').slice(0, 2000),
      websitePlan: (input.websitePlan || '').slice(0, 2000),
      technicalRequirements: (input.technicalRequirements || '').slice(0, 3000),
      launchStrategy: (input.launchStrategy || '').slice(0, 2000),
      marketingPlan: (input.marketingPlan || '').slice(0, 2000),
      progressPercent,
      currentStep: input.currentStep || 1,
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.state.startupBuilderProjects.unshift(project);
    this.logActivity(uid, 'startup_builder.created', `Started blueprint: ${project.title}`, 'startup_builder', project.id);
    this.scheduleSave();
    return project;
  }

  public deleteStartupBuilderProject(uid: string, projectId: string): boolean {
    const idx = this.state.startupBuilderProjects.findIndex(
      (p) => p.id === projectId && p.ownerId === uid
    );
    if (idx < 0) return false;
    this.state.startupBuilderProjects.splice(idx, 1);
    this.scheduleSave();
    return true;
  }

  // ---------- Meridian Workspaces (Project Boards, Tasks, Docs, Discussions) ----------
  public listWorkspaces(uid: string): WorkspaceRecord[] {
    return this.state.workspaces
      .filter((w) => w.ownerId === uid || w.memberIds.includes(uid))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  public createWorkspace(
    uid: string,
    input: { name: string; description: string; industry: string; memberIds?: string[] }
  ): WorkspaceRecord {
    const owner = this.getOrCreateProfile(uid, 'Builder');
    const now = Date.now();
    const ws: WorkspaceRecord = {
      id: createId('ws'),
      ownerId: uid,
      ownerName: owner.name,
      name: input.name.trim().slice(0, 100),
      description: input.description.trim().slice(0, 600),
      industry: (input.industry || owner.industry || 'Software & AI').slice(0, 80),
      memberIds: Array.from(new Set([uid, ...(input.memberIds || [])])).slice(0, 50),
      tasks: [],
      docs: [],
      discussions: [],
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.state.workspaces.unshift(ws);
    this.logActivity(uid, 'workspace.created', `Created workspace: ${ws.name}`, 'workspace', ws.id);
    this.scheduleSave();
    return ws;
  }

  public addWorkspaceTask(
    wsId: string,
    actorUid: string,
    input: { title: string; description?: string; priority?: WorkspaceTask['priority']; status?: WorkspaceTask['status']; dueDate?: string; assigneeName?: string }
  ): { task?: WorkspaceTask; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { error: 'Access denied.', code: 403 };
    const task: WorkspaceTask = {
      id: createId('task'),
      title: input.title.trim().slice(0, 140),
      description: (input.description || '').trim().slice(0, 800),
      status: input.status || 'todo',
      priority: input.priority || 'medium',
      assigneeName: input.assigneeName?.trim().slice(0, 80),
      dueDate: input.dueDate?.trim().slice(0, 20),
      createdAtMs: Date.now(),
    };
    ws.tasks.unshift(task);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { task };
  }

  public updateWorkspaceTask(
    wsId: string,
    taskId: string,
    actorUid: string,
    patch: Partial<Pick<WorkspaceTask, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'assigneeName'>>
  ): { task?: WorkspaceTask; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { error: 'Access denied.', code: 403 };
    const task = ws.tasks.find((t) => t.id === taskId);
    if (!task) return { error: 'Task not found.', code: 404 };
    if (patch.title !== undefined) task.title = patch.title.trim().slice(0, 140);
    if (patch.description !== undefined) task.description = patch.description.slice(0, 800);
    if (patch.status !== undefined) task.status = patch.status;
    if (patch.priority !== undefined) task.priority = patch.priority;
    if (patch.dueDate !== undefined) task.dueDate = patch.dueDate.slice(0, 20);
    if (patch.assigneeName !== undefined) task.assigneeName = patch.assigneeName.slice(0, 80);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { task };
  }

  public deleteWorkspaceTask(wsId: string, taskId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { ok: false, error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { ok: false, error: 'Access denied.', code: 403 };
    ws.tasks = ws.tasks.filter((t) => t.id !== taskId);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { ok: true };
  }

  public addWorkspaceDoc(
    wsId: string,
    actorUid: string,
    input: { title: string; content: string }
  ): { doc?: WorkspaceDoc; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { error: 'Access denied.', code: 403 };
    const author = this.getOrCreateProfile(actorUid, 'Member');
    const doc: WorkspaceDoc = {
      id: createId('doc'),
      title: input.title.trim().slice(0, 120),
      content: input.content.slice(0, 12000),
      authorId: actorUid,
      authorName: author.name,
      updatedAtMs: Date.now(),
    };
    ws.docs.unshift(doc);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { doc };
  }

  public updateWorkspaceDoc(
    wsId: string,
    docId: string,
    actorUid: string,
    patch: { title?: string; content?: string }
  ): { doc?: WorkspaceDoc; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { error: 'Access denied.', code: 403 };
    const doc = ws.docs.find((d) => d.id === docId);
    if (!doc) return { error: 'Document not found.', code: 404 };
    if (patch.title !== undefined) doc.title = patch.title.trim().slice(0, 120);
    if (patch.content !== undefined) doc.content = patch.content.slice(0, 12000);
    doc.updatedAtMs = Date.now();
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { doc };
  }

  public deleteWorkspaceDoc(wsId: string, docId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { ok: false, error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { ok: false, error: 'Access denied.', code: 403 };
    const before = ws.docs.length;
    ws.docs = ws.docs.filter((d) => d.id !== docId);
    if (ws.docs.length === before) return { ok: false, error: 'Document not found.', code: 404 };
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { ok: true };
  }

  public addWorkspaceMember(
    wsId: string,
    actorUid: string,
    memberIdentifier: string
  ): { workspace?: WorkspaceRecord; addedMember?: UserProfile; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (ws.ownerId !== actorUid && !ws.memberIds.includes(actorUid)) return { error: 'Access denied.', code: 403 };
    const clean = memberIdentifier.trim().replace(/^@/, '').toLowerCase();
    const target = this.state.profiles.find(
      (p) => p.uid.toLowerCase() === clean || p.handle.toLowerCase() === clean
    );
    if (!target) return { error: 'Member not found. Enter a valid @handle or user ID.', code: 404 };
    if (!ws.memberIds.includes(target.uid)) {
      ws.memberIds.push(target.uid);
      ws.updatedAtMs = Date.now();
      const actor = this.getOrCreateProfile(actorUid, 'Member');
      this.pushNotification({
        recipientId: target.uid,
        senderId: actorUid,
        senderName: actor.name,
        type: 'project',
        summary: `${actor.name} added you to workspace "${ws.name}".`,
      });
      this.scheduleSave();
    }
    return { workspace: ws, addedMember: target };
  }

  public removeWorkspaceMember(
    wsId: string,
    actorUid: string,
    memberUid: string
  ): { workspace?: WorkspaceRecord; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (memberUid === ws.ownerId) return { error: 'Workspace owner cannot be removed.', code: 400 };
    if (ws.ownerId !== actorUid && actorUid !== memberUid) {
      return { error: 'Only the workspace owner can remove members.', code: 403 };
    }
    ws.memberIds = ws.memberIds.filter((id) => id !== memberUid);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { workspace: ws };
  }

  public addWorkspaceDiscussion(
    wsId: string,
    actorUid: string,
    body: string
  ): { discussion?: WorkspaceDiscussion; error?: string; code?: number } {
    const ws = this.state.workspaces.find((w) => w.id === wsId);
    if (!ws) return { error: 'Workspace not found.', code: 404 };
    if (!ws.memberIds.includes(actorUid) && ws.ownerId !== actorUid) return { error: 'Access denied.', code: 403 };
    const author = this.getOrCreateProfile(actorUid, 'Member');
    const discussion: WorkspaceDiscussion = {
      id: createId('wdisc'),
      authorId: actorUid,
      authorName: author.name,
      body: body.trim().slice(0, 1500),
      createdAtMs: Date.now(),
    };
    ws.discussions.push(discussion);
    ws.updatedAtMs = Date.now();
    this.scheduleSave();
    return { discussion };
  }

  public deleteWorkspace(wsId: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.workspaces.findIndex((w) => w.id === wsId);
    if (idx < 0) return { ok: false, error: 'Workspace not found.', code: 404 };
    if (this.state.workspaces[idx].ownerId !== actorUid) return { ok: false, error: 'Only the workspace owner can delete it.', code: 403 };
    this.state.workspaces.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Product Launches ----------
  public listProductLaunches(): ProductLaunchRecord[] {
    return this.state.productLaunches.slice().sort((a, b) => b.upvotes.length - a.upvotes.length || b.createdAtMs - a.createdAtMs);
  }

  public createProductLaunch(
    uid: string,
    input: { title: string; tagline: string; description: string; category: ProductLaunchRecord['category']; demoUrl?: string; stage: ProductLaunchRecord['stage'] }
  ): ProductLaunchRecord {
    const owner = this.getOrCreateProfile(uid, 'Builder');
    const rec: ProductLaunchRecord = {
      id: createId('launch'),
      ownerId: uid,
      ownerName: owner.name,
      ownerHandle: owner.handle,
      title: input.title.trim().slice(0, 120),
      tagline: input.tagline.trim().slice(0, 180),
      description: input.description.trim().slice(0, 2000),
      category: input.category,
      demoUrl: sanitizeExternalUrl(input.demoUrl),
      stage: input.stage,
      upvotes: [uid],
      feedback: [],
      createdAtMs: Date.now(),
    };
    this.state.productLaunches.unshift(rec);
    this.logActivity(uid, 'launch.published', `Launched product: ${rec.title}`, 'launch', rec.id);
    this.scheduleSave();
    return rec;
  }

  public toggleLaunchUpvote(launchId: string, uid: string): ProductLaunchRecord | null {
    const rec = this.state.productLaunches.find((l) => l.id === launchId);
    if (!rec) return null;
    if (rec.upvotes.includes(uid)) rec.upvotes = rec.upvotes.filter((id) => id !== uid);
    else rec.upvotes.push(uid);
    this.scheduleSave();
    return rec;
  }

  public addLaunchFeedback(
    launchId: string,
    uid: string,
    rating: number,
    comment: string
  ): ProductLaunchRecord | null {
    const rec = this.state.productLaunches.find((l) => l.id === launchId);
    if (!rec) return null;
    const author = this.getOrCreateProfile(uid, 'Member');
    rec.feedback.unshift({
      id: createId('lfb'),
      authorId: uid,
      authorName: author.name,
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      comment: comment.trim().slice(0, 600),
      createdAtMs: Date.now(),
    });
    this.scheduleSave();
    return rec;
  }

  public deleteProductLaunch(id: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.productLaunches.findIndex((l) => l.id === id);
    if (idx < 0) return { ok: false, error: 'Launch not found.', code: 404 };
    if (this.state.productLaunches[idx].ownerId !== actorUid) return { ok: false, error: 'Only the owner can delete this launch.', code: 403 };
    this.state.productLaunches.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Investors & Funding Network (No fabricated investors) ----------
  public listInvestorProfiles(): InvestorProfileRecord[] {
    return this.state.investorProfiles.slice().sort((a, b) => Number(b.verified) - Number(a.verified) || b.createdAtMs - a.createdAtMs);
  }

  public createInvestorProfile(
    uid: string,
    input: {
      name: string;
      firm: string;
      role: string;
      stages: string[];
      sectors: string[];
      checkSize: string;
      regions: string[];
      thesis: string;
      portfolio?: string[];
      websiteUrl?: string;
    }
  ): InvestorProfileRecord {
    const rec: InvestorProfileRecord = {
      id: createId('inv'),
      ownerId: uid,
      name: input.name.trim().slice(0, 100),
      firm: input.firm.trim().slice(0, 120),
      role: input.role.trim().slice(0, 80),
      stages: input.stages.slice(0, 8),
      sectors: input.sectors.slice(0, 10),
      checkSize: input.checkSize.trim().slice(0, 60),
      regions: input.regions.slice(0, 8),
      thesis: input.thesis.trim().slice(0, 1200),
      portfolio: (input.portfolio || []).slice(0, 15),
      websiteUrl: sanitizeExternalUrl(input.websiteUrl),
      verified: false, // Only admin verification can set true
      isUserSubmitted: true,
      createdAtMs: Date.now(),
    };
    this.state.investorProfiles.unshift(rec);
    this.logActivity(uid, 'investor.submitted', `Submitted investor profile: ${rec.firm}`, 'investor', rec.id);
    this.scheduleSave();
    return rec;
  }

  public deleteInvestorProfile(id: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.investorProfiles.findIndex((i) => i.id === id);
    if (idx < 0) return { ok: false, error: 'Investor profile not found.', code: 404 };
    if (this.state.investorProfiles[idx].ownerId !== actorUid) return { ok: false, error: 'Only the submitter can delete this profile.', code: 403 };
    this.state.investorProfiles.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Opportunity Intelligence ----------
  public listOpportunityListings(): OpportunityListing[] {
    return this.state.opportunityListings.slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public createOpportunityListing(
    uid: string,
    input: Omit<OpportunityListing, 'id' | 'ownerId' | 'ownerName' | 'createdAtMs'>
  ): OpportunityListing {
    const owner = this.getOrCreateProfile(uid, 'Member');
    const rec: OpportunityListing = {
      id: createId('oppl'),
      ownerId: uid,
      ownerName: owner.name,
      title: input.title.trim().slice(0, 140),
      organization: input.organization.trim().slice(0, 120),
      type: input.type,
      deadlineIso: input.deadlineIso.slice(0, 32),
      location: input.location.slice(0, 100),
      region: input.region.slice(0, 80),
      eligibility: input.eligibility.slice(0, 300),
      summary: input.summary.slice(0, 1200),
      sourceUrl: sanitizeExternalUrl(input.sourceUrl),
      createdAtMs: Date.now(),
    };
    this.state.opportunityListings.unshift(rec);
    this.scheduleSave();
    return rec;
  }

  public deleteOpportunityListing(id: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.opportunityListings.findIndex((o) => o.id === id);
    if (idx < 0) return { ok: false, error: 'Opportunity not found.', code: 404 };
    if (this.state.opportunityListings[idx].ownerId !== actorUid) return { ok: false, error: 'Only the poster can delete this opportunity.', code: 403 };
    this.state.opportunityListings.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Professional Marketplace ----------
  public listMarketplaceServices(): MarketplaceService[] {
    return this.state.marketplaceServices.slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public createMarketplaceService(
    uid: string,
    input: {
      title: string;
      category: MarketplaceService['category'];
      description: string;
      priceUsd: number;
      deliveryDays: number;
      portfolioUrl?: string;
    }
  ): MarketplaceService {
    const seller = this.getOrCreateProfile(uid, 'Provider');
    const svc: MarketplaceService = {
      id: createId('svc'),
      sellerId: uid,
      sellerName: seller.name,
      sellerHandle: seller.handle,
      title: input.title.trim().slice(0, 120),
      category: input.category,
      description: input.description.trim().slice(0, 1500),
      priceUsd: Math.max(0, Math.min(1_000_000, Math.round(input.priceUsd))),
      deliveryDays: Math.max(1, Math.min(365, Math.round(input.deliveryDays))),
      portfolioUrl: sanitizeExternalUrl(input.portfolioUrl),
      reviews: [],
      createdAtMs: Date.now(),
    };
    this.state.marketplaceServices.unshift(svc);
    this.scheduleSave();
    return svc;
  }

  public createMarketplaceOrder(uid: string, serviceId: string, brief: string): { order?: MarketplaceOrder; error?: string; code?: number } {
    const svc = this.state.marketplaceServices.find((s) => s.id === serviceId);
    if (!svc) return { error: 'Service not found.', code: 404 };
    const buyer = this.getOrCreateProfile(uid, 'Buyer');
    const now = Date.now();
    const order: MarketplaceOrder = {
      id: createId('ord'),
      serviceId: svc.id,
      serviceTitle: svc.title,
      buyerId: uid,
      buyerName: buyer.name,
      sellerId: svc.sellerId,
      sellerName: svc.sellerName,
      priceUsd: svc.priceUsd,
      brief: brief.trim().slice(0, 1200),
      status: 'requested',
      paymentNote: 'Order request logged. Connect a payment provider (e.g. Stripe) to settle payments online.',
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.state.marketplaceOrders.unshift(order);
    this.pushNotification({
      recipientId: svc.sellerId,
      senderId: uid,
      senderName: buyer.name,
      type: 'project',
      summary: `${buyer.name} requested your service: ${svc.title}`,
    });
    this.scheduleSave();
    return { order };
  }

  public listMarketplaceOrdersForUser(uid: string): MarketplaceOrder[] {
    return this.state.marketplaceOrders
      .filter((o) => o.buyerId === uid || o.sellerId === uid)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  public updateMarketplaceOrderStatus(
    orderId: string,
    actorUid: string,
    status: MarketplaceOrder['status']
  ): { order?: MarketplaceOrder; error?: string; code?: number } {
    const order = this.state.marketplaceOrders.find((o) => o.id === orderId);
    if (!order) return { error: 'Order not found.', code: 404 };
    if (order.buyerId !== actorUid && order.sellerId !== actorUid) return { error: 'Unauthorized.', code: 403 };
    order.status = status;
    order.updatedAtMs = Date.now();
    this.scheduleSave();
    return { order };
  }

  public addMarketplaceReview(
    serviceId: string,
    uid: string,
    rating: number,
    comment: string
  ): MarketplaceService | null {
    const svc = this.state.marketplaceServices.find((s) => s.id === serviceId);
    if (!svc) return null;
    const reviewer = this.getOrCreateProfile(uid, 'Member');
    svc.reviews.unshift({
      id: createId('rev'),
      reviewerId: uid,
      reviewerName: reviewer.name,
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      comment: comment.trim().slice(0, 600),
      createdAtMs: Date.now(),
    });
    this.scheduleSave();
    return svc;
  }

  public deleteMarketplaceService(id: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.marketplaceServices.findIndex((s) => s.id === id);
    if (idx < 0) return { ok: false, error: 'Service not found.', code: 404 };
    if (this.state.marketplaceServices[idx].sellerId !== actorUid) return { ok: false, error: 'Only the seller can delete this service.', code: 403 };
    this.state.marketplaceServices.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Learning & Knowledge Hub ----------
  public listLearningResources(): LearningResource[] {
    return this.state.learningResources.slice().sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  public createLearningResource(
    uid: string,
    input: {
      title: string;
      category: LearningResource['category'];
      format: LearningResource['format'];
      durationLabel: string;
      summary: string;
      content: string;
      resourceUrl?: string;
    }
  ): LearningResource {
    const author = this.getOrCreateProfile(uid, 'Contributor');
    const rec: LearningResource = {
      id: createId('learn'),
      authorId: uid,
      authorName: author.name,
      title: input.title.trim().slice(0, 140),
      category: input.category,
      format: input.format,
      durationLabel: (input.durationLabel || '5 min read').slice(0, 40),
      summary: input.summary.trim().slice(0, 400),
      content: input.content.trim().slice(0, 6000),
      resourceUrl: sanitizeExternalUrl(input.resourceUrl),
      bookmarks: [],
      createdAtMs: Date.now(),
    };
    this.state.learningResources.unshift(rec);
    this.scheduleSave();
    return rec;
  }

  public toggleLearningBookmark(id: string, uid: string): LearningResource | null {
    const rec = this.state.learningResources.find((r) => r.id === id);
    if (!rec) return null;
    if (rec.bookmarks.includes(uid)) rec.bookmarks = rec.bookmarks.filter((u) => u !== uid);
    else rec.bookmarks.push(uid);
    this.scheduleSave();
    return rec;
  }

  public deleteLearningResource(id: string, actorUid: string): { ok: boolean; error?: string; code?: number } {
    const idx = this.state.learningResources.findIndex((r) => r.id === id);
    if (idx < 0) return { ok: false, error: 'Resource not found.', code: 404 };
    if (this.state.learningResources[idx].authorId !== actorUid) return { ok: false, error: 'Only the author can delete this resource.', code: 403 };
    this.state.learningResources.splice(idx, 1);
    this.scheduleSave();
    return { ok: true };
  }

  // ---------- Skill Endorsements ----------
  public getEndorsementsForUser(targetUid: string): SkillEndorsement[] {
    return this.state.endorsements.filter((e) => e.targetUid === targetUid);
  }

  public toggleSkillEndorsement(targetUid: string, endorserUid: string, skill: string): { endorsed: boolean; count: number } {
    const cleanSkill = skill.trim().slice(0, 60);
    if (!cleanSkill || targetUid === endorserUid) return { endorsed: false, count: 0 };
    const existingIdx = this.state.endorsements.findIndex(
      (e) =>
        e.targetUid === targetUid &&
        e.endorserUid === endorserUid &&
        e.skill.toLowerCase() === cleanSkill.toLowerCase()
    );
    let endorsed = false;
    if (existingIdx >= 0) {
      this.state.endorsements.splice(existingIdx, 1);
    } else {
      const endorser = this.getOrCreateProfile(endorserUid, 'Member');
      this.state.endorsements.push({
        id: createId('end'),
        targetUid,
        endorserUid,
        endorserName: endorser.name,
        skill: cleanSkill,
        createdAtMs: Date.now(),
      });
      endorsed = true;
      this.pushNotification({
        recipientId: targetUid,
        senderId: endorserUid,
        senderName: endorser.name,
        type: 'system',
        summary: `${endorser.name} endorsed your skill: ${cleanSkill}`,
      });
    }
    this.scheduleSave();
    const count = this.state.endorsements.filter(
      (e) => e.targetUid === targetUid && e.skill.toLowerCase() === cleanSkill.toLowerCase()
    ).length;
    return { endorsed, count };
  }

  // ---------- Feed Personalization Preferences ----------
  public getFeedPreferences(uid: string): FeedPreferences {
    return (
      this.state.feedPreferences[uid] || {
        topics: [],
        preferredRoles: [],
        language: 'en',
        timeZone: 'UTC',
      }
    );
  }

  public saveFeedPreferences(uid: string, prefs: FeedPreferences): FeedPreferences {
    const clean: FeedPreferences = {
      topics: (prefs.topics || []).slice(0, 20),
      preferredRoles: (prefs.preferredRoles || []).slice(0, 12),
      language: ['en', 'es', 'fr', 'hi'].includes(prefs.language) ? prefs.language : 'en',
      timeZone: (prefs.timeZone || 'UTC').slice(0, 60),
    };
    this.state.feedPreferences[uid] = clean;
    this.scheduleSave();
    return clean;
  }

  // ---------- Global Multi-Entity Search ----------
  public globalSearch(query: string, viewerUid?: string) {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        people: [],
        posts: [],
        projects: [],
        launches: [],
        investors: [],
        opportunities: [],
        services: [],
        communities: [],
        events: [],
        learning: [],
      };
    }
    const matches = (fields: Array<string | undefined>) =>
      fields.some((f) => (f || '').toLowerCase().includes(q));

    return {
      people: this.state.profiles
        .filter((p) => (!p.isPrivate || p.uid === viewerUid) && matches([p.name, p.handle, p.headline, p.industry, p.entrepreneurRole, p.skills.join(' '), p.interests.join(' ')]))
        .slice(0, 12),
      posts: this.state.posts
        .filter((p) => (p.status || 'published') === 'published' && matches([p.caption, p.authorName, p.hashtags.join(' '), p.location]))
        .slice(0, 12),
      projects: this.state.projects
        .filter((p) => p.visibility === 'public' && matches([p.title, p.tagline, p.mission, p.industry, p.neededSkills.join(' ')]))
        .slice(0, 10),
      launches: this.state.productLaunches
        .filter((l) => matches([l.title, l.tagline, l.description, l.category]))
        .slice(0, 10),
      investors: this.state.investorProfiles
        .filter((i) => matches([i.name, i.firm, i.thesis, i.sectors.join(' '), i.stages.join(' ')]))
        .slice(0, 10),
      opportunities: this.state.opportunityListings
        .filter((o) => matches([o.title, o.organization, o.type, o.summary, o.region]))
        .slice(0, 10),
      services: this.state.marketplaceServices
        .filter((s) => matches([s.title, s.description, s.category, s.sellerName]))
        .slice(0, 10),
      communities: this.state.communities
        .filter((c) => matches([c.name, c.topic, c.description]))
        .slice(0, 8),
      events: this.state.events
        .filter((e) => matches([e.title, e.description, e.category, e.location]))
        .slice(0, 8),
      learning: this.state.learningResources
        .filter((l) => matches([l.title, l.summary, l.category, l.format]))
        .slice(0, 8),
    };
  }

  // ---------- Admin Control Center ----------
  private addAdminAudit(actorUid: string, actorEmail: string, action: string, targetType: string, targetId: string, details: string): void {
    this.state.adminAuditLogs.unshift({
      id: createId('aud'),
      actorUid,
      actorEmail,
      action,
      targetType,
      targetId,
      details: details.slice(0, 400),
      createdAtMs: Date.now(),
    });
    this.state.adminAuditLogs = this.state.adminAuditLogs.slice(0, 300);
  }

  public getAdminOverview() {
    return {
      stats: {
        users: this.state.profiles.length,
        verifiedUsers: this.state.profiles.filter((p) => p.verified).length,
        posts: this.state.posts.length,
        reels: this.state.videos.length,
        projects: this.state.projects.length,
        launches: this.state.productLaunches.length,
        investors: this.state.investorProfiles.length,
        opportunities: this.state.opportunityListings.length,
        services: this.state.marketplaceServices.length,
        orders: this.state.marketplaceOrders.length,
        workspaces: this.state.workspaces.length,
        openReports: this.state.reports.filter((r) => r.status === 'open').length,
      },
      users: this.state.profiles.slice(0, 100),
      investors: this.state.investorProfiles.slice(0, 100),
      reports: this.state.reports.slice(0, 100),
      posts: this.state.posts.slice(0, 60),
      videos: this.state.videos.slice(0, 60),
      launches: this.state.productLaunches.slice(0, 60),
      services: this.state.marketplaceServices.slice(0, 60),
      auditLogs: this.state.adminAuditLogs.slice(0, 100),
    };
  }

  public adminSetUserVerified(actorUid: string, actorEmail: string, targetUid: string, verified: boolean): UserProfile | null {
    const profile = this.state.profiles.find((p) => p.uid === targetUid);
    if (!profile) return null;
    profile.verified = verified;
    this.addAdminAudit(actorUid, actorEmail, verified ? 'user.verified' : 'user.unverified', 'user', targetUid, `Set verified=${verified} for @${profile.handle}`);
    this.scheduleSave();
    return profile;
  }

  public adminSetInvestorVerified(actorUid: string, actorEmail: string, investorId: string, verified: boolean): InvestorProfileRecord | null {
    const inv = this.state.investorProfiles.find((i) => i.id === investorId);
    if (!inv) return null;
    inv.verified = verified;
    this.addAdminAudit(actorUid, actorEmail, verified ? 'investor.verified' : 'investor.unverified', 'investor', investorId, `Set verified=${verified} for ${inv.firm}`);
    this.scheduleSave();
    return inv;
  }

  public adminUpdateReportStatus(actorUid: string, actorEmail: string, reportId: string, status: SafetyReportRecord['status']): SafetyReportRecord | null {
    const report = this.state.reports.find((r) => r.id === reportId);
    if (!report) return null;
    report.status = status;
    this.addAdminAudit(actorUid, actorEmail, 'report.status_updated', 'report', reportId, `Updated report status to ${status}`);
    this.scheduleSave();
    return report;
  }

  public adminDeleteContent(actorUid: string, actorEmail: string, targetType: 'post' | 'video' | 'service' | 'launch', targetId: string): boolean {
    let removed = false;
    if (targetType === 'post') {
      const len = this.state.posts.length;
      this.state.posts = this.state.posts.filter((p) => p.id !== targetId);
      removed = this.state.posts.length < len;
      if (removed) {
        delete this.state.postComments[targetId];
        delete this.state.postLikes[targetId];
        delete this.state.postSaves[targetId];
        delete this.state.postPollVotes[targetId];
      }
    } else if (targetType === 'video') {
      const len = this.state.videos.length;
      this.state.videos = this.state.videos.filter((v) => v.id !== targetId);
      removed = this.state.videos.length < len;
      if (removed) {
        delete this.state.videoComments[targetId];
        delete this.state.videoLikes[targetId];
        delete this.state.videoSaves[targetId];
      }
    } else if (targetType === 'service') {
      const len = this.state.marketplaceServices.length;
      this.state.marketplaceServices = this.state.marketplaceServices.filter((s) => s.id !== targetId);
      removed = this.state.marketplaceServices.length < len;
    } else if (targetType === 'launch') {
      const len = this.state.productLaunches.length;
      this.state.productLaunches = this.state.productLaunches.filter((l) => l.id !== targetId);
      removed = this.state.productLaunches.length < len;
    }
    if (removed) {
      this.addAdminAudit(actorUid, actorEmail, 'content.removed', targetType, targetId, `Removed ${targetType} ${targetId}`);
      this.scheduleSave();
    }
    return removed;
  }
}

export const store = new MeridianStore();
