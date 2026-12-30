import {
  CATALOG_PROFILES,
  CATALOG_VIDEOS,
  CATALOG_PROJECTS,
  CATALOG_OPPORTUNITIES,
  CATALOG_COMMUNITIES,
  CATALOG_EVENTS,
  CATALOG_POSTS,
  CATALOG_STORIES,
  CATALOG_HIGHLIGHTS,
  CATALOG_NOTES,
} from '../../server/catalog';
import type {
  ActivityLogRecord,
  AmbitionVideo,
  AudioTrackId,
  ChatMessageRecord,
  CollaborationOpportunity,
  CommunityPostRecord,
  CommunityRecord,
  ConnectionRecord,
  ConversationRecord,
  DmNoteRecord,
  FollowRequestRecord,
  MentorshipRecord,
  NetworkingEventRecord,
  NotificationRecord,
  NotificationSettings,
  PostComment,
  ProfileAnalyticsRecord,
  ProjectInterestRecord,
  ProjectShowcase,
  ProjectUpdateRecord,
  ReadReceipt,
  SafetyReportRecord,
  SavedCollectionRecord,
  SocialPost,
  StoryHighlight,
  StoryReaction,
  StoryRecord,
  StoryView,
  UserPrivateContact,
  UserProfile,
  VideoComment,
} from '../shared/types';
import { auth } from './firebase';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  likes: true,
  comments: true,
  follows: true,
  mentions: true,
  messages: true,
  storyReplies: true,
};

export function cleanId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cleanHandle(name: string, uid: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'builder';
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase();
  return `${base}_${suffix}`;
}

export function safeUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('/src/assets/images/')
  ) {
    return trimmed;
  }
  return '';
}

function getLocal<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(`meridian_${key}`);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function setLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`meridian_${key}`, JSON.stringify(value));
  } catch {
    // ignore
  }
}

async function getAuthToken(): Promise<string | null> {
  try {
    return auth.currentUser ? await auth.currentUser.getIdToken() : null;
  } catch {
    return null;
  }
}

async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit & { requireAuthToken?: boolean } = {}
): Promise<T | null> {
  const { requireAuthToken = true, ...fetchOpts } = options;
  const token = await getAuthToken();
  if (requireAuthToken && !token) return null;
  const headers = new Headers(fetchOpts.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (fetchOpts.body && typeof fetchOpts.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    const res = await fetch(url, { ...fetchOpts, headers });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface BootstrapPayload {
  profiles: UserProfile[];
  videos: AmbitionVideo[];
  projects: ProjectShowcase[];
  opportunities: CollaborationOpportunity[];
  communities: CommunityRecord[];
  events: NetworkingEventRecord[];
  posts: SocialPost[];
  stories: StoryRecord[];
  highlights: StoryHighlight[];
  notes: DmNoteRecord[];
  viewerData: {
    profile: UserProfile;
    followingIds: string[];
    followerIds: string[];
    likedPostIds: string[];
    savedPostIds: string[];
    repostedPostIds?: string[];
    likedVideoIds: string[];
    savedVideoIds: string[];
    blockedIds: string[];
    restrictedIds: string[];
    closeFriendIds: string[];
    hiddenPostIds: string[];
    followedHashtags: string[];
    notifications: NotificationRecord[];
    notificationSettings: NotificationSettings;
    savedCollections: SavedCollectionRecord[];
    followRequests: FollowRequestRecord[];
    recentSearches: string[];
    activityLogs: ActivityLogRecord[];
    privateContact: UserPrivateContact;
    feedPreferences: {
      topics: string[];
      preferredRoles: string[];
      language: 'en' | 'es' | 'fr' | 'hi';
      timeZone: string;
    };
    joinedCommunityIds: string[];
    rsvpEventIds: string[];
  } | null;
}

export async function fetchBootstrap(): Promise<BootstrapPayload | null> {
  return apiFetch<BootstrapPayload>('/api/bootstrap', { requireAuthToken: false });
}

function appendLocalActivity(userId: string, action: string, summary: string, targetType?: string, targetId?: string): void {
  const map = getLocal<Record<string, ActivityLogRecord[]>>('activity_logs', {});
  const list = map[userId] || [];
  list.unshift({
    id: cleanId('act'),
    userId,
    action,
    targetType,
    targetId,
    summary: summary.slice(0, 200),
    createdAtMs: Date.now(),
  });
  map[userId] = list.slice(0, 150);
  setLocal('activity_logs', map);
}

// ---------- Profiles ----------
export async function getOrCreateProfile(
  uid: string,
  displayName: string,
  email: string,
  photoURL: string
): Promise<UserProfile> {
  const profiles = getLocal<UserProfile[]>('profiles', [...CATALOG_PROFILES]);
  let profile = profiles.find((p) => p.uid === uid);
  if (!profile) {
    profile = {
      uid,
      name: (displayName || email.split('@')[0] || 'Builder').slice(0, 80),
      handle: cleanHandle(displayName || email.split('@')[0] || 'builder', uid),
      headline: 'Builder & Innovator',
      avatarUrl: safeUrl(photoURL) || '/src/assets/images/founder_recording_intro_1798276805370.jpg',
      introVideoUrl: '',
      introPosterUrl: '',
      introDurationSec: 0,
      bio: 'Exploring new ventures on Meridian.',
      ambitions: 'Build meaningful products with talented co-founders.',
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
    profiles.unshift(profile);
    setLocal('profiles', profiles);
  }
  return profile;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const profiles = getLocal<UserProfile[]>('profiles', [...CATALOG_PROFILES]);
  const idx = profiles.findIndex((p) => p.uid === profile.uid);
  if (idx >= 0) {
    profiles[idx] = profile;
  } else {
    profiles.unshift(profile);
  }
  setLocal('profiles', profiles);
  appendLocalActivity(profile.uid, 'profile.updated', 'Updated profile details', 'user', profile.uid);
  void apiFetch('/api/profiles/me', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export async function loadPrivateContact(uid: string): Promise<UserPrivateContact> {
  const remote = await apiFetch<UserPrivateContact>('/api/profiles/me/contact');
  if (remote) {
    const contacts = getLocal<Record<string, UserPrivateContact>>('private_contacts', {});
    contacts[uid] = remote;
    setLocal('private_contacts', contacts);
    return remote;
  }
  const contacts = getLocal<Record<string, UserPrivateContact>>('private_contacts', {});
  return (
    contacts[uid] || {
      uid,
      email: auth.currentUser?.email || 'builder@example.org',
      phone: '',
      contactVisibility: 'connections',
      hideEmail: true,
      hidePhone: true,
    }
  );
}

export async function savePrivateContact(contact: UserPrivateContact): Promise<void> {
  const contacts = getLocal<Record<string, UserPrivateContact>>('private_contacts', {});
  contacts[contact.uid] = contact;
  setLocal('private_contacts', contacts);
  await apiFetch('/api/profiles/me/contact', {
    method: 'PUT',
    body: JSON.stringify({
      email: contact.email,
      phone: contact.phone,
      address: (contact as UserPrivateContact & { address?: string }).address || '',
    }),
  });
}

export async function loadPublicProfiles(): Promise<UserProfile[]> {
  const profiles = getLocal<UserProfile[]>('profiles', [...CATALOG_PROFILES]);
  return profiles.filter((p) => !p.isPrivate);
}

export async function incrementProfileView(uid: string): Promise<void> {
  const counts = getLocal<Record<string, number>>('profile_views', {});
  counts[uid] = (counts[uid] || 0) + 1;
  setLocal('profile_views', counts);
  void apiFetch(`/api/profiles/${encodeURIComponent(uid)}/view`, {
    method: 'POST',
    requireAuthToken: false,
  });
}

// ---------- Videos ----------
export async function loadPublicVideos(): Promise<AmbitionVideo[]> {
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  return videos.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function publishVideo(params: {
  owner: UserProfile;
  title: string;
  summary: string;
  videoUrl: string;
  posterUrl: string;
  durationSec: number;
  category: string;
  industry: string;
  tags: string[];
  visibility: 'public' | 'connections' | 'private';
  captionText?: string;
  musicTrackId?: AudioTrackId;
  musicTitle?: string;
}): Promise<AmbitionVideo> {
  const remote = await apiFetch<AmbitionVideo>('/api/videos', {
    method: 'POST',
    body: JSON.stringify({
      title: params.title,
      summary: params.summary,
      videoUrl: params.videoUrl,
      posterUrl: params.posterUrl,
      durationSec: params.durationSec,
      category: params.category,
      industry: params.industry,
      tags: params.tags,
      visibility: params.visibility,
      captionText: params.captionText,
      musicTrackId: params.musicTrackId,
      musicTitle: params.musicTitle,
    }),
  });
  const video: AmbitionVideo = remote || {
    id: cleanId('vid'),
    ownerId: params.owner.uid,
    authorName: params.owner.name,
    authorHeadline: params.owner.headline || params.owner.city,
    authorAvatarUrl: params.owner.avatarUrl,
    authorVerified: params.owner.verified,
    title: params.title,
    summary: params.summary,
    videoUrl: safeUrl(params.videoUrl),
    posterUrl: safeUrl(params.posterUrl),
    durationSec: params.durationSec,
    category: params.category,
    industry: params.industry,
    tags: params.tags,
    city: params.owner.city,
    country: params.owner.country,
    visibility: params.visibility,
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    viewsCount: 1,
    captionText: params.captionText,
    musicTrackId: params.musicTrackId,
    musicTitle: params.musicTitle,
    createdAtMs: Date.now(),
  };
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  videos.unshift(video);
  setLocal('videos', videos);
  return video;
}

export async function incrementVideoView(videoId: string): Promise<void> {
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  const v = videos.find((item) => item.id === videoId);
  if (v) {
    v.viewsCount = (v.viewsCount || 0) + 1;
    setLocal('videos', videos);
  }
  void apiFetch(`/api/videos/${encodeURIComponent(videoId)}/view`, {
    method: 'POST',
    requireAuthToken: false,
  });
}

export async function toggleVideoLike(
  videoId: string,
  uid: string,
  currentlyLiked: boolean
): Promise<void> {
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  const v = videos.find((item) => item.id === videoId);
  if (v) {
    v.likesCount = Math.max(0, v.likesCount + (currentlyLiked ? -1 : 1));
    setLocal('videos', videos);
  }
  const likes = getLocal<Record<string, boolean>>('video_likes_' + videoId, {});
  likes[uid] = !currentlyLiked;
  setLocal('video_likes_' + videoId, likes);
  await apiFetch(`/api/videos/${encodeURIComponent(videoId)}/like`, { method: 'POST' });
}

export async function toggleVideoSave(
  videoId: string,
  uid: string,
  currentlySaved: boolean
): Promise<void> {
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  const v = videos.find((item) => item.id === videoId);
  if (v) {
    v.savesCount = Math.max(0, (v.savesCount || 0) + (currentlySaved ? -1 : 1));
    setLocal('videos', videos);
  }
  const saves = getLocal<Record<string, boolean>>('video_saves_' + videoId, {});
  saves[uid] = !currentlySaved;
  setLocal('video_saves_' + videoId, saves);
  await apiFetch(`/api/videos/${encodeURIComponent(videoId)}/save`, { method: 'POST' });
}

export async function loadVideoComments(videoId: string): Promise<VideoComment[]> {
  const remote = await apiFetch<{ comments: VideoComment[] }>(
    `/api/videos/${encodeURIComponent(videoId)}/comments`,
    { requireAuthToken: false }
  );
  if (remote?.comments) {
    const allComments = getLocal<Record<string, VideoComment[]>>('video_comments', {});
    allComments[videoId] = remote.comments;
    setLocal('video_comments', allComments);
    return remote.comments;
  }
  const allComments = getLocal<Record<string, VideoComment[]>>('video_comments', {});
  return (allComments[videoId] || []).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function postVideoComment(
  videoId: string,
  author: UserProfile,
  text: string
): Promise<VideoComment> {
  const remote = await apiFetch<VideoComment>(`/api/videos/${encodeURIComponent(videoId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  const comment: VideoComment = remote || {
    id: cleanId('cmt'),
    videoId,
    authorId: author.uid,
    authorName: author.name,
    text,
    createdAtMs: Date.now(),
  };
  const allComments = getLocal<Record<string, VideoComment[]>>('video_comments', {});
  const list = allComments[videoId] || [];
  list.unshift(comment);
  allComments[videoId] = list;
  setLocal('video_comments', allComments);

  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  const v = videos.find((item) => item.id === videoId);
  if (v) {
    v.commentsCount = (v.commentsCount || 0) + 1;
    setLocal('videos', videos);
  }
  return comment;
}

// ---------- Projects ----------
export async function loadPublicProjects(): Promise<ProjectShowcase[]> {
  const projects = getLocal<ProjectShowcase[]>('projects', [...CATALOG_PROJECTS]);
  return projects.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createProject(
  owner: UserProfile,
  payload: Partial<ProjectShowcase>
): Promise<ProjectShowcase> {
  const remote = await apiFetch<ProjectShowcase>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const project: ProjectShowcase = remote || {
    id: cleanId('proj'),
    ownerId: owner.uid,
    ownerName: owner.name,
    title: payload.title || 'Untitled Project',
    tagline: payload.tagline || '',
    mission: payload.mission || '',
    progress: payload.progress || '',
    stage: payload.stage || 'Concept',
    industry: payload.industry || owner.industry || 'Software & AI',
    neededSkills: payload.neededSkills || [],
    neededRoles: payload.neededRoles || [],
    bannerUrl: safeUrl(payload.bannerUrl || '') || '/src/assets/images/project_ai_team_collab_1798276039701.jpg',
    introVideoUrl: safeUrl(payload.introVideoUrl || ''),
    city: payload.city || owner.city,
    country: payload.country || owner.country,
    visibility: payload.visibility || 'public',
    createdAtMs: Date.now(),
  };
  const projects = getLocal<ProjectShowcase[]>('projects', [...CATALOG_PROJECTS]);
  projects.unshift(project);
  setLocal('projects', projects);
  return project;
}

export async function expressProjectInterest(
  projectId: string,
  user: UserProfile,
  message: string
): Promise<void> {
  const remote = await apiFetch<ProjectInterestRecord>(
    `/api/projects/${encodeURIComponent(projectId)}/interests`,
    { method: 'POST', body: JSON.stringify({ message }) }
  );
  const interests = getLocal<Record<string, ProjectInterestRecord[]>>('project_interests', {});
  const list = interests[projectId] || [];
  list.unshift(
    remote || {
      id: cleanId('int'),
      projectId,
      userId: user.uid,
      userName: user.name,
      message,
      status: 'pending',
      createdAtMs: Date.now(),
    }
  );
  interests[projectId] = list;
  setLocal('project_interests', interests);
}

export async function loadProjectUpdates(projectId: string): Promise<ProjectUpdateRecord[]> {
  const remote = await apiFetch<{ updates: ProjectUpdateRecord[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/updates`,
    { requireAuthToken: false }
  );
  if (remote?.updates) {
    const updates = getLocal<Record<string, ProjectUpdateRecord[]>>('project_updates', {});
    updates[projectId] = remote.updates;
    setLocal('project_updates', updates);
    return remote.updates;
  }
  const updates = getLocal<Record<string, ProjectUpdateRecord[]>>('project_updates', {});
  return (updates[projectId] || []).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function postProjectUpdate(
  projectId: string,
  author: UserProfile,
  title: string,
  body: string
): Promise<ProjectUpdateRecord> {
  const remote = await apiFetch<ProjectUpdateRecord>(
    `/api/projects/${encodeURIComponent(projectId)}/updates`,
    { method: 'POST', body: JSON.stringify({ title, body }) }
  );
  const update: ProjectUpdateRecord = remote || {
    id: cleanId('upd'),
    projectId,
    authorId: author.uid,
    authorName: author.name,
    title,
    body,
    createdAtMs: Date.now(),
  };
  const updates = getLocal<Record<string, ProjectUpdateRecord[]>>('project_updates', {});
  const list = updates[projectId] || [];
  list.unshift(update);
  updates[projectId] = list;
  setLocal('project_updates', updates);
  return update;
}

export async function loadProjectInterests(projectId: string): Promise<ProjectInterestRecord[]> {
  const remote = await apiFetch<{ interests: ProjectInterestRecord[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/interests`
  );
  if (remote?.interests) {
    const interests = getLocal<Record<string, ProjectInterestRecord[]>>('project_interests', {});
    interests[projectId] = remote.interests;
    setLocal('project_interests', interests);
    return remote.interests;
  }
  const interests = getLocal<Record<string, ProjectInterestRecord[]>>('project_interests', {});
  return interests[projectId] || [];
}

export async function updateProjectInterestStatus(
  projectId: string,
  applicantUid: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const interests = getLocal<Record<string, ProjectInterestRecord[]>>('project_interests', {});
  const list = interests[projectId] || [];
  const item = list.find((i) => i.userId === applicantUid);
  if (item) {
    item.status = status;
    setLocal('project_interests', interests);
  }
  await apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/interests/${encodeURIComponent(applicantUid)}`,
    { method: 'PATCH', body: JSON.stringify({ status }) }
  );
}

// ---------- Opportunities ----------
export async function loadOpenOpportunities(): Promise<CollaborationOpportunity[]> {
  const opps = getLocal<CollaborationOpportunity[]>('opportunities', [...CATALOG_OPPORTUNITIES]);
  return opps.filter((o) => o.status === 'open').sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createOpportunity(
  owner: UserProfile,
  payload: Partial<CollaborationOpportunity>
): Promise<CollaborationOpportunity> {
  const remote = await apiFetch<CollaborationOpportunity>('/api/collab-opportunities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const opp: CollaborationOpportunity = remote || {
    id: cleanId('opp'),
    ownerId: owner.uid,
    ownerName: owner.name,
    category: payload.category || 'Collaborator',
    title: payload.title || 'Collaboration Opportunity',
    description: payload.description || '',
    skillsNeeded: payload.skillsNeeded || [],
    region: payload.region || owner.region || 'Global',
    industry: payload.industry || owner.industry || 'Software & AI',
    commitment: payload.commitment || 'Flexible',
    status: 'open',
    createdAtMs: Date.now(),
  };
  const opps = getLocal<CollaborationOpportunity[]>('opportunities', [...CATALOG_OPPORTUNITIES]);
  opps.unshift(opp);
  setLocal('opportunities', opps);
  return opp;
}

export async function respondToOpportunity(
  opportunityId: string,
  user: UserProfile,
  pitch: string
): Promise<void> {
  await apiFetch(`/api/collab-opportunities/${encodeURIComponent(opportunityId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ pitch }),
  });
  const responses = getLocal<Record<string, unknown[]>>('opp_responses', {});
  const list = responses[opportunityId] || [];
  list.push({ userId: user.uid, userName: user.name, pitch, createdAtMs: Date.now() });
  responses[opportunityId] = list;
  setLocal('opp_responses', responses);
}

// ---------- Connections ----------
export async function loadConnections(uid: string): Promise<ConnectionRecord[]> {
  const remote = await apiFetch<{ connections: ConnectionRecord[] }>('/api/connections');
  if (remote?.connections) {
    setLocal('connections', remote.connections);
    return remote.connections;
  }
  const conns = getLocal<ConnectionRecord[]>('connections', []);
  return conns.filter((c) => c.senderId === uid || c.recipientId === uid);
}

export async function sendConnectionRequest(
  sender: UserProfile,
  recipient: { uid: string; name: string },
  note: string
): Promise<ConnectionRecord> {
  const remote = await apiFetch<ConnectionRecord>('/api/connections', {
    method: 'POST',
    body: JSON.stringify({ recipientId: recipient.uid, recipientName: recipient.name, note }),
  });
  const conn: ConnectionRecord = remote || {
    id: cleanId('conn'),
    senderId: sender.uid,
    senderName: sender.name,
    recipientId: recipient.uid,
    recipientName: recipient.name,
    note,
    status: 'pending',
    createdAtMs: Date.now(),
  };
  const conns = getLocal<ConnectionRecord[]>('connections', []);
  conns.unshift(conn);
  setLocal('connections', conns);
  return conn;
}

export async function updateConnectionStatus(
  connectionId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const conns = getLocal<ConnectionRecord[]>('connections', []);
  const c = conns.find((item) => item.id === connectionId);
  if (c) {
    c.status = status;
    setLocal('connections', conns);
  }
  await apiFetch(`/api/connections/${encodeURIComponent(connectionId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteConnection(connectionId: string): Promise<void> {
  const conns = getLocal<ConnectionRecord[]>('connections', []);
  const next = conns.filter((c) => c.id !== connectionId);
  setLocal('connections', next);
  await apiFetch(`/api/connections/${encodeURIComponent(connectionId)}`, { method: 'DELETE' });
}

// ---------- Conversations & Messages ----------
export async function loadConversations(uid: string): Promise<ConversationRecord[]> {
  const remote = await apiFetch<{ conversations: ConversationRecord[] }>('/api/conversations');
  if (remote?.conversations) {
    setLocal('conversations', remote.conversations);
    return remote.conversations;
  }
  const convs = getLocal<ConversationRecord[]>('conversations', []);
  return convs.filter((c) => c.participantIds.includes(uid));
}

export async function createConversation(params: {
  creator: UserProfile;
  type: 'direct' | 'group';
  title: string;
  members: Array<{ uid: string; name: string }>;
  requestStatus?: 'accepted' | 'pending' | 'declined';
}): Promise<ConversationRecord> {
  const memberNames: Record<string, string> = {};
  for (const m of params.members) memberNames[m.uid] = m.name;
  const remote = await apiFetch<ConversationRecord>('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({
      type: params.type,
      title: params.title,
      memberUids: params.members.map((m) => m.uid),
      memberNames,
      requestStatus: params.requestStatus,
    }),
  });
  const participantIds = Array.from(
    new Set([params.creator.uid, ...params.members.map((m) => m.uid)])
  );
  const participantNames: Record<string, string> = {
    [params.creator.uid]: params.creator.name,
  };
  for (const m of params.members) {
    participantNames[m.uid] = m.name;
  }

  const conv: ConversationRecord = remote || {
    id: cleanId('conv'),
    type: params.type,
    title: params.title || 'Conversation',
    creatorId: params.creator.uid,
    participantIds,
    participantNames,
    requestStatus: params.requestStatus || 'accepted',
    lastMessageText: 'Conversation started',
    lastMessageAtMs: Date.now(),
  };

  const convs = getLocal<ConversationRecord[]>('conversations', []);
  convs.unshift(conv);
  setLocal('conversations', convs);
  return conv;
}

export async function updateConversationRequestStatus(
  conversationId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const convs = getLocal<ConversationRecord[]>('conversations', []);
  const c = convs.find((item) => item.id === conversationId);
  if (c) {
    c.requestStatus = status;
    setLocal('conversations', convs);
  }
  await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function loadMessages(conversationId: string): Promise<ChatMessageRecord[]> {
  const remote = await apiFetch<{ messages: ChatMessageRecord[] }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`
  );
  if (remote?.messages) {
    const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
    allMsgs[conversationId] = remote.messages;
    setLocal('chat_messages', allMsgs);
    return remote.messages;
  }
  const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
  return (allMsgs[conversationId] || []).sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export async function reactToChatMessage(
  conversationId: string,
  messageId: string,
  uid: string,
  emoji: string,
  currentReactions: Record<string, string> = {}
): Promise<Record<string, string>> {
  const remote = await apiFetch<{ reactions: Record<string, string> }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/react`,
    { method: 'POST', body: JSON.stringify({ emoji }) }
  );
  let next: Record<string, string>;
  if (remote?.reactions) {
    next = remote.reactions;
  } else {
    next = { ...currentReactions };
    if (next[uid] === emoji) {
      delete next[uid];
    } else {
      next[uid] = emoji;
    }
  }
  const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
  const list = allMsgs[conversationId] || [];
  const m = list.find((item) => item.id === messageId);
  if (m) {
    m.reactions = next;
    setLocal('chat_messages', allMsgs);
  }
  return next;
}

export async function sendChatMessage(params: {
  conversationId: string;
  sender: UserProfile;
  kind: 'text' | 'project' | 'invite' | 'media' | 'voice' | 'story_reply' | 'post_share';
  text: string;
  attachmentTitle?: string;
  attachmentRefId?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  audioDurationSec?: number;
  storyRefId?: string;
}): Promise<ChatMessageRecord> {
  const remote = await apiFetch<ChatMessageRecord>(
    `/api/conversations/${encodeURIComponent(params.conversationId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        kind: params.kind,
        text: params.text,
        attachmentTitle: params.attachmentTitle,
        attachmentRefId: params.attachmentRefId,
        mediaUrl: params.mediaUrl,
        mediaType: params.mediaType,
        audioDurationSec: params.audioDurationSec,
        storyRefId: params.storyRefId,
      }),
    }
  );
  const msg: ChatMessageRecord = remote || {
    id: cleanId('msg'),
    conversationId: params.conversationId,
    senderId: params.sender.uid,
    senderName: params.sender.name,
    kind: params.kind,
    text: params.text,
    attachmentTitle: params.attachmentTitle,
    attachmentRefId: params.attachmentRefId,
    mediaUrl: params.mediaUrl ? safeUrl(params.mediaUrl) : undefined,
    mediaType: params.mediaType,
    audioDurationSec: params.audioDurationSec,
    storyRefId: params.storyRefId,
    createdAtMs: Date.now(),
  };

  const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
  const list = allMsgs[params.conversationId] || [];
  list.push(msg);
  allMsgs[params.conversationId] = list;
  setLocal('chat_messages', allMsgs);

  const convs = getLocal<ConversationRecord[]>('conversations', []);
  const c = convs.find((item) => item.id === params.conversationId);
  if (c) {
    c.lastMessageText = params.text || params.attachmentTitle || 'Media message';
    c.lastMessageAtMs = Date.now();
    setLocal('conversations', convs);
  }

  return msg;
}

export async function markConversationRead(
  conversationId: string,
  user: UserProfile | string,
  userNameArg?: string
): Promise<void> {
  const userId = typeof user === 'string' ? user : user.uid;
  const userName = typeof user === 'string' ? userNameArg || 'Member' : user.name;
  const reads = getLocal<Record<string, ReadReceipt[]>>('read_receipts', {});
  const list = reads[conversationId] || [];
  const existing = list.find((r) => r.userId === userId);
  if (existing) {
    existing.lastReadAtMs = Date.now();
  } else {
    list.push({ userId, userName, lastReadAtMs: Date.now() });
  }
  reads[conversationId] = list;
  setLocal('read_receipts', reads);
  await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/read`, { method: 'POST' });
}

export async function loadReadReceipts(conversationId: string): Promise<ReadReceipt[]> {
  const remote = await apiFetch<{ receipts: ReadReceipt[] }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/receipts`
  );
  if (remote?.receipts) {
    const reads = getLocal<Record<string, ReadReceipt[]>>('read_receipts', {});
    reads[conversationId] = remote.receipts;
    setLocal('read_receipts', reads);
    return remote.receipts;
  }
  const reads = getLocal<Record<string, ReadReceipt[]>>('read_receipts', {});
  return reads[conversationId] || [];
}

// ---------- Ecosystem: Communities, Events, Mentorships ----------
export async function loadCommunities(): Promise<CommunityRecord[]> {
  const comms = getLocal<CommunityRecord[]>('communities', [...CATALOG_COMMUNITIES]);
  return comms.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createCommunity(
  creator: UserProfile,
  payload: Partial<CommunityRecord>
): Promise<CommunityRecord> {
  const remote = await apiFetch<CommunityRecord>('/api/communities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const comm: CommunityRecord = remote || {
    id: cleanId('comm'),
    creatorId: creator.uid,
    creatorName: creator.name,
    name: payload.name || 'New Community',
    topic: payload.topic || 'General',
    kind: payload.kind || 'Community',
    description: payload.description || '',
    membersCount: 1,
    visibility: payload.visibility || 'public',
    createdAtMs: Date.now(),
  };
  const comms = getLocal<CommunityRecord[]>('communities', [...CATALOG_COMMUNITIES]);
  comms.unshift(comm);
  setLocal('communities', comms);
  return comm;
}

export async function toggleCommunityMembership(
  communityId: string,
  _user: UserProfile,
  currentlyJoined: boolean
): Promise<void> {
  const comms = getLocal<CommunityRecord[]>('communities', [...CATALOG_COMMUNITIES]);
  const c = comms.find((item) => item.id === communityId);
  if (c) {
    c.membersCount = Math.max(0, c.membersCount + (currentlyJoined ? -1 : 1));
    setLocal('communities', comms);
  }
  await apiFetch(`/api/communities/${encodeURIComponent(communityId)}/join`, { method: 'POST' });
}

export async function loadCommunityPosts(communityId: string): Promise<CommunityPostRecord[]> {
  const remote = await apiFetch<{ posts: CommunityPostRecord[] }>(
    `/api/communities/${encodeURIComponent(communityId)}/posts`,
    { requireAuthToken: false }
  );
  if (remote?.posts) {
    const posts = getLocal<Record<string, CommunityPostRecord[]>>('community_posts', {});
    posts[communityId] = remote.posts;
    setLocal('community_posts', posts);
    return remote.posts;
  }
  const posts = getLocal<Record<string, CommunityPostRecord[]>>('community_posts', {});
  return (posts[communityId] || []).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function postCommunityMessage(
  communityId: string,
  author: UserProfile,
  body: string
): Promise<CommunityPostRecord> {
  const remote = await apiFetch<CommunityPostRecord>(
    `/api/communities/${encodeURIComponent(communityId)}/posts`,
    { method: 'POST', body: JSON.stringify({ body }) }
  );
  const post: CommunityPostRecord = remote || {
    id: cleanId('post'),
    communityId,
    authorId: author.uid,
    authorName: author.name,
    body,
    createdAtMs: Date.now(),
  };
  const posts = getLocal<Record<string, CommunityPostRecord[]>>('community_posts', {});
  const list = posts[communityId] || [];
  list.unshift(post);
  posts[communityId] = list;
  setLocal('community_posts', posts);
  return post;
}

export async function loadEvents(): Promise<NetworkingEventRecord[]> {
  const events = getLocal<NetworkingEventRecord[]>('events', [...CATALOG_EVENTS]);
  return events.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createEvent(
  host: UserProfile,
  payload: Partial<NetworkingEventRecord>
): Promise<NetworkingEventRecord> {
  const remote = await apiFetch<NetworkingEventRecord>('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const evt: NetworkingEventRecord = remote || {
    id: cleanId('evt'),
    hostId: host.uid,
    hostName: host.name,
    title: payload.title || 'New Event',
    description: payload.description || '',
    category: payload.category || 'Meetup',
    format: payload.format || 'Online',
    location: payload.location || 'Online Room',
    dateIso: payload.dateIso || new Date(Date.now() + 86400000).toISOString(),
    attendeesCount: 1,
    createdAtMs: Date.now(),
  };
  const events = getLocal<NetworkingEventRecord[]>('events', [...CATALOG_EVENTS]);
  events.unshift(evt);
  setLocal('events', events);
  return evt;
}

export async function toggleEventRsvp(
  eventId: string,
  _user: UserProfile,
  currentlyGoing: boolean
): Promise<void> {
  const events = getLocal<NetworkingEventRecord[]>('events', [...CATALOG_EVENTS]);
  const e = events.find((item) => item.id === eventId);
  if (e) {
    e.attendeesCount = Math.max(0, e.attendeesCount + (currentlyGoing ? -1 : 1));
    setLocal('events', events);
  }
  await apiFetch(`/api/events/${encodeURIComponent(eventId)}/rsvp`, { method: 'POST' });
}

export async function loadMentorships(uid: string): Promise<MentorshipRecord[]> {
  const remote = await apiFetch<{ mentorships: MentorshipRecord[] }>('/api/mentorships');
  if (remote?.mentorships) {
    setLocal('mentorships', remote.mentorships);
    return remote.mentorships;
  }
  const ments = getLocal<MentorshipRecord[]>('mentorships', []);
  return ments.filter((m) => m.menteeId === uid || m.mentorId === uid);
}

export async function requestMentorship(
  mentee: UserProfile,
  mentor: { uid: string; name: string },
  focus: string,
  note: string
): Promise<MentorshipRecord> {
  const remote = await apiFetch<MentorshipRecord>('/api/mentorships', {
    method: 'POST',
    body: JSON.stringify({ mentorId: mentor.uid, mentorName: mentor.name, focus, note }),
  });
  const ment: MentorshipRecord = remote || {
    id: cleanId('ment'),
    menteeId: mentee.uid,
    menteeName: mentee.name,
    mentorId: mentor.uid,
    mentorName: mentor.name,
    focus,
    note,
    status: 'pending',
    createdAtMs: Date.now(),
  };
  const ments = getLocal<MentorshipRecord[]>('mentorships', []);
  ments.unshift(ment);
  setLocal('mentorships', ments);
  return ment;
}

export async function updateMentorshipStatus(
  mentorshipId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const ments = getLocal<MentorshipRecord[]>('mentorships', []);
  const m = ments.find((item) => item.id === mentorshipId);
  if (m) {
    m.status = status;
    setLocal('mentorships', ments);
  }
  await apiFetch(`/api/mentorships/${encodeURIComponent(mentorshipId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// ---------- Social Feed & Posts ----------
export async function loadPublicPosts(): Promise<SocialPost[]> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  return posts.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createPost(
  author: UserProfile,
  payload: Partial<SocialPost>
): Promise<SocialPost> {
  const remote = await apiFetch<SocialPost>('/api/posts', {
    method: 'POST',
    body: JSON.stringify({
      caption: payload.caption || '',
      media: payload.media || [],
      postKind: payload.postKind || 'image',
      hashtags: payload.hashtags || [],
      mentions: payload.mentions || [],
      taggedUids: payload.taggedUids || [],
      coAuthorHandle: payload.coAuthorHandle,
      location: payload.location,
      musicTitle: payload.musicTitle,
      filterPreset: payload.filterPreset || 'normal',
      aspectRatio: payload.aspectRatio || 'square',
      hideLikeCount: payload.hideLikeCount || false,
      commentsDisabled: payload.commentsDisabled || false,
      visibility: payload.visibility || 'public',
      status: payload.status,
      scheduledForMs: payload.scheduledForMs,
      pollQuestion: payload.pollQuestion,
      pollOptions: payload.pollOptions?.map((o) => o.label),
      isQa: payload.isQa,
    }),
  });
  const post: SocialPost = remote || {
    id: cleanId('post'),
    ownerId: author.uid,
    authorName: author.name,
    authorHandle: author.handle,
    authorHeadline: author.headline || author.city || 'Builder',
    authorAvatarUrl: author.avatarUrl,
    authorVerified: author.verified,
    caption: payload.caption || '',
    media: payload.media || [],
    postKind: payload.postKind || 'image',
    hashtags: payload.hashtags || [],
    mentions: payload.mentions || [],
    taggedUids: payload.taggedUids || [],
    coAuthorHandle: payload.coAuthorHandle,
    location: payload.location,
    musicTrackId: payload.musicTrackId,
    musicTitle: payload.musicTitle,
    filterPreset: payload.filterPreset || 'normal',
    aspectRatio: payload.aspectRatio || 'square',
    hideLikeCount: payload.hideLikeCount || false,
    commentsDisabled: payload.commentsDisabled || false,
    visibility: payload.visibility || 'public',
    status: payload.status || 'published',
    scheduledForMs: payload.scheduledForMs,
    pollQuestion: payload.pollQuestion,
    pollOptions: payload.pollOptions,
    isQa: payload.isQa,
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    sharesCount: 0,
    createdAtMs: Date.now(),
  };
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  posts.unshift(post);
  setLocal('social_posts', posts);
  appendLocalActivity(author.uid, 'post.created', `Created ${post.postKind} post: ${post.caption.slice(0, 60)}`, 'post', post.id);
  return post;
}

export const createSocialPost = createPost;

export async function togglePostLike(
  postId: string,
  uid: string,
  currentlyLiked: boolean
): Promise<void> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    p.likesCount = Math.max(0, p.likesCount + (currentlyLiked ? -1 : 1));
    setLocal('social_posts', posts);
  }
  const likedByUser = getLocal<Record<string, string[]>>('user_liked_posts', {});
  const set = new Set(likedByUser[uid] || []);
  if (currentlyLiked) set.delete(postId);
  else set.add(postId);
  likedByUser[uid] = Array.from(set);
  setLocal('user_liked_posts', likedByUser);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/like`, { method: 'POST' });
}

export async function togglePostSave(
  postId: string,
  uid: string,
  currentlySaved: boolean
): Promise<void> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    p.savesCount = Math.max(0, (p.savesCount || 0) + (currentlySaved ? -1 : 1));
    setLocal('social_posts', posts);
  }
  const savedByUser = getLocal<Record<string, string[]>>('user_saved_posts', {});
  const set = new Set(savedByUser[uid] || []);
  if (currentlySaved) set.delete(postId);
  else set.add(postId);
  savedByUser[uid] = Array.from(set);
  setLocal('user_saved_posts', savedByUser);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/save`, { method: 'POST' });
}

export async function incrementPostShare(postId: string): Promise<void> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    p.sharesCount = (p.sharesCount || 0) + 1;
    setLocal('social_posts', posts);
  }
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/share`, {
    method: 'POST',
    requireAuthToken: false,
  });
}

export async function loadPostComments(postId: string): Promise<PostComment[]> {
  const remote = await apiFetch<{ comments: PostComment[] }>(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    { requireAuthToken: false }
  );
  if (remote?.comments) {
    const comments = getLocal<Record<string, PostComment[]>>('post_comments', {});
    comments[postId] = remote.comments;
    setLocal('post_comments', comments);
    return remote.comments;
  }
  const comments = getLocal<Record<string, PostComment[]>>('post_comments', {});
  return comments[postId] || [];
}

export async function postPostComment(
  postId: string,
  author: UserProfile,
  text: string
): Promise<PostComment> {
  const remote = await apiFetch<PostComment>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  const cmt: PostComment = remote || {
    id: cleanId('cmt'),
    postId,
    authorId: author.uid,
    authorName: author.name,
    authorAvatarUrl: author.avatarUrl,
    text,
    createdAtMs: Date.now(),
  };
  const comments = getLocal<Record<string, PostComment[]>>('post_comments', {});
  const list = comments[postId] || [];
  list.unshift(cmt);
  comments[postId] = list;
  setLocal('post_comments', comments);

  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    p.commentsCount = (p.commentsCount || 0) + 1;
    setLocal('social_posts', posts);
  }
  return cmt;
}

export const postCommentOnPost = postPostComment;

export async function updatePostPreferences(postId: string, patch: Record<string, unknown>): Promise<void> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    Object.assign(p, patch);
    setLocal('social_posts', posts);
  }
  await apiFetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

// ---------- Stories & Highlights ----------
export async function loadActiveStories(): Promise<StoryRecord[]> {
  const stories = getLocal<StoryRecord[]>('stories', [...CATALOG_STORIES]);
  return stories.filter((s) => s.expiresAtMs > Date.now());
}

export async function createStory(
  owner: UserProfile,
  payload: Partial<StoryRecord>
): Promise<StoryRecord> {
  const remote = await apiFetch<StoryRecord>('/api/stories', {
    method: 'POST',
    body: JSON.stringify({
      mediaType: payload.mediaType || 'image',
      mediaUrl: safeUrl(payload.mediaUrl || ''),
      bgGradient: payload.bgGradient,
      caption: payload.caption || '',
      audience: payload.audience || 'everyone',
      pollQuestion: payload.pollQuestion,
      pollOptionA: payload.pollOptionA,
      pollOptionB: payload.pollOptionB,
    }),
  });
  const now = Date.now();
  const story: StoryRecord = remote || {
    id: cleanId('story'),
    ownerId: owner.uid,
    authorName: owner.name,
    authorHandle: owner.handle,
    authorAvatarUrl: owner.avatarUrl,
    authorVerified: owner.verified,
    mediaType: payload.mediaType || 'image',
    mediaUrl: safeUrl(payload.mediaUrl || ''),
    caption: payload.caption || '',
    bgGradient: payload.bgGradient,
    audience: payload.audience || 'everyone',
    pollQuestion: payload.pollQuestion,
    pollOptionA: payload.pollOptionA,
    pollOptionB: payload.pollOptionB,
    pollVotesA: 0,
    pollVotesB: 0,
    durationSec: payload.durationSec || 6,
    viewsCount: 0,
    createdAtMs: now,
    expiresAtMs: now + 24 * 3600_000,
  };
  const stories = getLocal<StoryRecord[]>('stories', [...CATALOG_STORIES]);
  stories.unshift(story);
  setLocal('stories', stories);
  appendLocalActivity(owner.uid, 'story.created', 'Shared a 24-hour story', 'story', story.id);
  return story;
}

export async function voteOnStoryPoll(
  storyId: string,
  _uid: string,
  choice: 'A' | 'B'
): Promise<void> {
  const stories = getLocal<StoryRecord[]>('stories', [...CATALOG_STORIES]);
  const s = stories.find((item) => item.id === storyId);
  if (s) {
    if (choice === 'A') {
      s.pollVotesA = (s.pollVotesA || 0) + 1;
    } else {
      s.pollVotesB = (s.pollVotesB || 0) + 1;
    }
    setLocal('stories', stories);
  }
  await apiFetch(`/api/stories/${encodeURIComponent(storyId)}/vote`, {
    method: 'POST',
    body: JSON.stringify({ choice }),
  });
}

export async function recordStoryView(storyId: string, viewer: UserProfile): Promise<void> {
  const views = getLocal<Record<string, StoryView[]>>('story_views', {});
  const list = views[storyId] || [];
  if (!list.some((v) => v.viewerId === viewer.uid)) {
    list.push({
      viewerId: viewer.uid,
      viewerName: viewer.name,
      viewerAvatarUrl: viewer.avatarUrl,
      viewedAtMs: Date.now(),
    });
    views[storyId] = list;
    setLocal('story_views', views);
  }
  void apiFetch(`/api/stories/${encodeURIComponent(storyId)}/view`, { method: 'POST' });
}

export async function markStoryViewed(storyId: string, viewer: UserProfile): Promise<void> {
  await recordStoryView(storyId, viewer);
}

export async function loadStoryViews(storyId: string): Promise<StoryView[]> {
  const remote = await apiFetch<{ views: StoryView[] }>(
    `/api/stories/${encodeURIComponent(storyId)}/views`
  );
  if (remote?.views) {
    const views = getLocal<Record<string, StoryView[]>>('story_views', {});
    views[storyId] = remote.views;
    setLocal('story_views', views);
    return remote.views;
  }
  const views = getLocal<Record<string, StoryView[]>>('story_views', {});
  return views[storyId] || [];
}

export async function reactToStory(
  storyId: string,
  user: UserProfile,
  emoji: string
): Promise<StoryReaction> {
  const remote = await apiFetch<StoryReaction>(`/api/stories/${encodeURIComponent(storyId)}/react`, {
    method: 'POST',
    body: JSON.stringify({ emoji }),
  });
  const rxn: StoryReaction = remote || {
    id: cleanId('rxn'),
    storyId,
    userId: user.uid,
    userName: user.name,
    emoji,
    createdAtMs: Date.now(),
  };
  const reactions = getLocal<Record<string, StoryReaction[]>>('story_reactions', {});
  const list = reactions[storyId] || [];
  list.push(rxn);
  reactions[storyId] = list;
  setLocal('story_reactions', reactions);
  return rxn;
}

export async function loadStoryHighlights(): Promise<StoryHighlight[]> {
  const highlights = getLocal<StoryHighlight[]>('highlights', [...CATALOG_HIGHLIGHTS]);
  return highlights;
}

export async function createStoryHighlight(
  owner: UserProfile,
  payload: { title: string; coverUrl: string; storyIds: string[] }
): Promise<StoryHighlight> {
  const remote = await apiFetch<StoryHighlight>('/api/highlights', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const hl: StoryHighlight = remote || {
    id: cleanId('hl'),
    ownerId: owner.uid,
    title: payload.title,
    coverUrl: safeUrl(payload.coverUrl) || owner.avatarUrl,
    storyIds: payload.storyIds,
    createdAtMs: Date.now(),
  };
  const highlights = getLocal<StoryHighlight[]>('highlights', [...CATALOG_HIGHLIGHTS]);
  highlights.unshift(hl);
  setLocal('highlights', highlights);
  return hl;
}

// ---------- 24h DM Notes ----------
export async function loadActiveNotes(): Promise<DmNoteRecord[]> {
  const notes = getLocal<DmNoteRecord[]>('dm_notes', [...CATALOG_NOTES]);
  return notes.filter((n) => n.expiresAtMs > Date.now());
}

export async function createDmNote(
  owner: UserProfile,
  text: string,
  musicTitle?: string
): Promise<DmNoteRecord> {
  const remote = await apiFetch<DmNoteRecord>('/api/notes', {
    method: 'POST',
    body: JSON.stringify({ text, musicTitle }),
  });
  const now = Date.now();
  const note: DmNoteRecord = remote || {
    id: cleanId('note'),
    ownerId: owner.uid,
    authorName: owner.name,
    authorHandle: owner.handle,
    authorAvatarUrl: owner.avatarUrl,
    text,
    musicTitle,
    createdAtMs: now,
    expiresAtMs: now + 24 * 3600_000,
  };
  const notes = getLocal<DmNoteRecord[]>('dm_notes', [...CATALOG_NOTES]);
  const filtered = notes.filter((n) => n.ownerId !== owner.uid);
  filtered.unshift(note);
  setLocal('dm_notes', filtered);
  return note;
}

export async function deleteDmNote(noteId: string): Promise<void> {
  await apiFetch(`/api/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' });
  const notes = getLocal<DmNoteRecord[]>('dm_notes', [...CATALOG_NOTES]);
  setLocal('dm_notes', notes.filter((n) => n.id !== noteId));
}

// ---------- Saved Collections & Close Friends ----------
export async function loadSavedCollections(uid: string): Promise<SavedCollectionRecord[]> {
  const remote = await apiFetch<{ collections: SavedCollectionRecord[] }>('/api/collections');
  if (remote?.collections) {
    const collections = getLocal<Record<string, SavedCollectionRecord[]>>('saved_collections', {});
    collections[uid] = remote.collections;
    setLocal('saved_collections', collections);
    return remote.collections;
  }
  const collections = getLocal<Record<string, SavedCollectionRecord[]>>('saved_collections', {});
  return (
    collections[uid] || [
      {
        id: 'col-default',
        ownerId: uid,
        name: 'Inspiration & Ideas',
        postIds: [],
        updatedAtMs: Date.now(),
      },
    ]
  );
}

export async function savePostToCollection(
  uid: string,
  collectionId: string | null,
  collectionName: string,
  postId: string,
  coverUrl?: string
): Promise<SavedCollectionRecord> {
  const remote = await apiFetch<SavedCollectionRecord>('/api/collections/save', {
    method: 'POST',
    body: JSON.stringify({ collectionId, collectionName, postId, coverUrl }),
  });
  const collections = getLocal<Record<string, SavedCollectionRecord[]>>('saved_collections', {});
  const userColls = collections[uid] || [
    {
      id: 'col-default',
      ownerId: uid,
      name: 'Inspiration & Ideas',
      postIds: [],
      updatedAtMs: Date.now(),
    },
  ];

  let target: SavedCollectionRecord;
  if (remote) {
    const idx = userColls.findIndex((c) => c.id === remote.id);
    if (idx >= 0) userColls[idx] = remote;
    else userColls.unshift(remote);
    target = remote;
  } else {
    let existing = collectionId ? userColls.find((c) => c.id === collectionId) : undefined;
    if (!existing && collectionName) {
      existing = userColls.find((c) => c.name.toLowerCase() === collectionName.trim().toLowerCase());
    }
    if (!existing) {
      target = {
        id: cleanId('col'),
        ownerId: uid,
        name: collectionName.trim() || 'Saved',
        postIds: [postId],
        coverUrl: coverUrl ? safeUrl(coverUrl) : undefined,
        updatedAtMs: Date.now(),
      };
      userColls.unshift(target);
    } else {
      if (!existing.postIds.includes(postId)) {
        existing.postIds.push(postId);
      }
      if (!existing.coverUrl && coverUrl) {
        existing.coverUrl = safeUrl(coverUrl);
      }
      existing.updatedAtMs = Date.now();
      target = existing;
    }
  }

  collections[uid] = userColls;
  setLocal('saved_collections', collections);
  return target;
}

export async function loadCloseFriendIds(uid: string): Promise<string[]> {
  const friends = getLocal<Record<string, string[]>>('close_friends', {});
  return friends[uid] || [];
}

export async function toggleCloseFriend(
  ownerUid: string,
  targetUid: string,
  currentlyClose?: boolean
): Promise<string[]> {
  const remote = await apiFetch<{ closeFriendIds: string[] }>(
    `/api/close-friends/${encodeURIComponent(targetUid)}`,
    { method: 'POST', body: JSON.stringify({ currentlyClose }) }
  );
  const friends = getLocal<Record<string, string[]>>('close_friends', {});
  if (remote?.closeFriendIds) {
    friends[ownerUid] = remote.closeFriendIds;
    setLocal('close_friends', friends);
    return remote.closeFriendIds;
  }
  const list = [...(friends[ownerUid] || [])];
  const idx = list.indexOf(targetUid);
  const shouldRemove = currentlyClose !== undefined ? currentlyClose : idx >= 0;
  if (shouldRemove && idx >= 0) {
    list.splice(idx, 1);
  } else if (!shouldRemove && idx < 0) {
    list.push(targetUid);
  }
  friends[ownerUid] = list;
  setLocal('close_friends', friends);
  return list;
}

// ---------- Moderation & Safety ----------
export async function submitReport(params: {
  reporterId: string;
  targetType: SafetyReportRecord['targetType'];
  targetId: string;
  reason: string;
  details: string;
}): Promise<SafetyReportRecord> {
  const remote = await apiFetch<SafetyReportRecord>('/api/reports', {
    method: 'POST',
    body: JSON.stringify({
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      details: params.details,
    }),
  });
  const report: SafetyReportRecord = remote || {
    id: cleanId('rep'),
    reporterId: params.reporterId,
    targetType: params.targetType,
    targetId: params.targetId,
    reason: params.reason,
    details: params.details,
    status: 'open',
    createdAtMs: Date.now(),
  };
  const reports = getLocal<SafetyReportRecord[]>('reports', []);
  reports.unshift(report);
  setLocal('reports', reports);
  return report;
}

export async function loadModerationReports(): Promise<SafetyReportRecord[]> {
  return getLocal<SafetyReportRecord[]>('reports', []);
}

export async function updateReportStatus(
  reportId: string,
  status: SafetyReportRecord['status']
): Promise<void> {
  const reports = getLocal<SafetyReportRecord[]>('reports', []);
  const target = reports.find((r) => r.id === reportId);
  if (target) {
    target.status = status;
    setLocal('reports', reports);
  }
}

export async function submitVerification(params: {
  uid: string;
  fullName: string;
  affiliation: string;
  proofUrl: string;
}): Promise<void> {
  await apiFetch('/api/verifications', {
    method: 'POST',
    body: JSON.stringify({
      fullName: params.fullName,
      affiliation: params.affiliation,
      proofUrl: params.proofUrl,
    }),
  });
  const verifications = getLocal<unknown[]>('verifications', []);
  verifications.unshift({ ...params, status: 'pending', createdAtMs: Date.now() });
  setLocal('verifications', verifications);
}

export async function loadBlockedIds(uid: string): Promise<string[]> {
  const blocked = getLocal<Record<string, string[]>>('blocked_users', {});
  return blocked[uid] || [];
}

export async function blockUser(ownerId: string, targetUid: string): Promise<void> {
  await apiFetch(`/api/safety/block/${encodeURIComponent(targetUid)}`, { method: 'POST' });
  const blocked = getLocal<Record<string, string[]>>('blocked_users', {});
  const list = blocked[ownerId] || [];
  if (!list.includes(targetUid)) {
    list.push(targetUid);
    blocked[ownerId] = list;
    setLocal('blocked_users', blocked);
  }
}

export async function unblockUser(ownerId: string, targetUid: string): Promise<void> {
  await apiFetch(`/api/safety/block/${encodeURIComponent(targetUid)}`, { method: 'DELETE' });
  const blocked = getLocal<Record<string, string[]>>('blocked_users', {});
  const list = blocked[ownerId] || [];
  const next = list.filter((id) => id !== targetUid);
  blocked[ownerId] = next;
  setLocal('blocked_users', blocked);
}

export async function loadRestrictedIds(uid: string): Promise<string[]> {
  const restricted = getLocal<Record<string, string[]>>('restricted_users', {});
  return restricted[uid] || [];
}

export async function restrictUser(ownerId: string, targetUid: string): Promise<void> {
  await apiFetch(`/api/safety/restrict/${encodeURIComponent(targetUid)}`, { method: 'POST' });
  const restricted = getLocal<Record<string, string[]>>('restricted_users', {});
  const list = restricted[ownerId] || [];
  if (!list.includes(targetUid)) {
    list.push(targetUid);
    restricted[ownerId] = list;
    setLocal('restricted_users', restricted);
  }
}

export async function unrestrictUser(ownerId: string, targetUid: string): Promise<void> {
  await apiFetch(`/api/safety/restrict/${encodeURIComponent(targetUid)}`, { method: 'DELETE' });
  const restricted = getLocal<Record<string, string[]>>('restricted_users', {});
  const list = restricted[ownerId] || [];
  const next = list.filter((id) => id !== targetUid);
  restricted[ownerId] = next;
  setLocal('restricted_users', restricted);
}

// ---------- Notifications & Settings ----------
export async function loadNotificationSettings(uid: string): Promise<NotificationSettings> {
  const settings = getLocal<Record<string, NotificationSettings>>('notif_settings', {});
  return settings[uid] || DEFAULT_NOTIFICATION_SETTINGS;
}

export async function saveNotificationSettings(
  uid: string,
  settings: NotificationSettings
): Promise<void> {
  const all = getLocal<Record<string, NotificationSettings>>('notif_settings', {});
  all[uid] = settings;
  setLocal('notif_settings', all);
  await apiFetch('/api/notifications/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function loadNotifications(uid: string): Promise<NotificationRecord[]> {
  const notifs = getLocal<Record<string, NotificationRecord[]>>('notifications', {});
  return (notifs[uid] || []).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createNotification(params: {
  recipientId: string;
  sender: UserProfile;
  type: NotificationRecord['type'];
  summary: string;
}): Promise<NotificationRecord> {
  const notif: NotificationRecord = {
    id: cleanId('notif'),
    recipientId: params.recipientId,
    senderId: params.sender.uid,
    senderName: params.sender.name,
    type: params.type,
    summary: params.summary,
    read: false,
    createdAtMs: Date.now(),
  };
  const notifs = getLocal<Record<string, NotificationRecord[]>>('notifications', {});
  const list = notifs[params.recipientId] || [];
  list.unshift(notif);
  notifs[params.recipientId] = list;
  setLocal('notifications', notifs);
  return notif;
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const notifs = getLocal<Record<string, NotificationRecord[]>>('notifications', {});
  const list = notifs[uid] || [];
  const n = list.find((item) => item.id === notifId);
  if (n) {
    n.read = true;
    notifs[uid] = list;
    setLocal('notifications', notifs);
  }
  void apiFetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  const notifs = getLocal<Record<string, NotificationRecord[]>>('notifications', {});
  const list = notifs[uid] || [];
  for (const n of list) n.read = true;
  notifs[uid] = list;
  setLocal('notifications', notifs);
  void apiFetch('/api/notifications/read-all', { method: 'POST' });
}

export async function loadFollowerIds(uid: string): Promise<string[]> {
  const follows = getLocal<Record<string, string[]>>('followers', {});
  return follows[uid] || ['founder-amara', 'founder-kenji'];
}

export async function loadFollowingIds(uid: string): Promise<string[]> {
  const following = getLocal<Record<string, string[]>>('following', {});
  return following[uid] || ['founder-amara', 'founder-nadia', 'founder-elena'];
}

export async function toggleFollowUser(
  ownerUid: string,
  targetUid: string,
  currentlyFollowing?: boolean
): Promise<boolean> {
  const following = getLocal<Record<string, string[]>>('following', {});
  const list = [...(following[ownerUid] || ['founder-amara', 'founder-nadia', 'founder-elena'])];
  const idx = list.indexOf(targetUid);
  const shouldUnfollow = currentlyFollowing !== undefined ? currentlyFollowing : idx >= 0;
  let isFollowing = false;
  if (shouldUnfollow) {
    if (idx >= 0) list.splice(idx, 1);
    isFollowing = false;
  } else {
    if (idx < 0) list.push(targetUid);
    isFollowing = true;
  }
  following[ownerUid] = list;
  setLocal('following', following);
  appendLocalActivity(ownerUid, isFollowing ? 'user.followed' : 'user.unfollowed', `${isFollowing ? 'Followed' : 'Unfollowed'} ${targetUid}`, 'user', targetUid);
  void apiFetch(`/api/follow/${encodeURIComponent(targetUid)}`, { method: 'POST' });
  return isFollowing;
}

export async function loadAnalytics(uid: string): Promise<ProfileAnalyticsRecord> {
  const remote = await apiFetch<ProfileAnalyticsRecord>('/api/analytics/me');
  if (remote) return remote;
  const counts = getLocal<Record<string, number>>('profile_views', {});
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]).filter((v) => v.ownerId === uid);
  const videoViews = videos.reduce((sum, v) => sum + (v.viewsCount || 0), 0);
  return {
    uid,
    profileViews: counts[uid] || 0,
    videoViews,
    updatedAtMs: Date.now(),
  };
}

export async function loadUserPostStates(
  postIds: string[],
  uid: string
): Promise<{ liked: Set<string>; saved: Set<string> }> {
  const likedByUser = getLocal<Record<string, string[]>>('user_liked_posts', {});
  const savedByUser = getLocal<Record<string, string[]>>('user_saved_posts', {});
  const validSet = new Set(postIds);
  const liked = new Set((likedByUser[uid] || []).filter((id) => validSet.has(id)));
  const saved = new Set((savedByUser[uid] || []).filter((id) => validSet.has(id)));
  return { liked, saved };
}

export async function testConnection(): Promise<boolean> {
  try {
    const res = await fetch('/api/health');
    return res.ok;
  } catch {
    return false;
  }
}

function readBlobAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

// Media upload helpers (server upload with progress when signed in, local fallback otherwise)
export async function uploadVideoBinaryWithProgress(
  file: Blob,
  mimeType?: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const resolvedMime = (mimeType || (file instanceof File ? file.type : '') || 'video/webm')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const token = await getAuthToken();
  if (!token) {
    onProgress?.(100);
    return URL.createObjectURL(file);
  }
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', resolvedMime);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { videoUrl?: string };
          if (data.videoUrl) {
            onProgress?.(100);
            resolve(data.videoUrl);
            return;
          }
        } catch {
          // fallback below
        }
      }
      onProgress?.(100);
      resolve(URL.createObjectURL(file));
    };
    xhr.onerror = () => {
      onProgress?.(100);
      resolve(URL.createObjectURL(file));
    };
    xhr.send(file);
  });
}

export async function uploadVideoBinary(file: Blob, mimeType?: string): Promise<string> {
  return uploadVideoBinaryWithProgress(file, mimeType);
}

export async function uploadChatMedia(
  file: Blob,
  mimeType?: string
): Promise<{ mediaUrl: string; mediaType: 'image' | 'video' }> {
  const resolvedMime = (mimeType || (file instanceof File ? file.type : '') || 'image/jpeg')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const mediaType = resolvedMime.startsWith('video') ? 'video' : 'image';
  const token = await getAuthToken();
  if (token) {
    try {
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': resolvedMime },
        body: file,
      });
      if (res.ok) {
        const data = (await res.json()) as { mediaUrl?: string };
        if (data.mediaUrl) return { mediaUrl: data.mediaUrl, mediaType };
      }
    } catch {
      // fallback below
    }
  }
  if (mediaType === 'image' && file.size <= 1_500_000) {
    const dataUrl = await readBlobAsDataUrl(file).catch(() => '');
    if (dataUrl) return { mediaUrl: dataUrl, mediaType };
  }
  return { mediaUrl: URL.createObjectURL(file), mediaType };
}

export async function uploadMediaBinary(
  file: Blob,
  mimeType?: string
): Promise<{ mediaUrl: string; mediaType: 'image' | 'video' | 'audio' }> {
  const resolvedMime = (mimeType || (file instanceof File ? file.type : '') || 'image/jpeg')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const mediaType = resolvedMime.startsWith('video')
    ? 'video'
    : resolvedMime.startsWith('audio')
    ? 'audio'
    : 'image';
  const token = await getAuthToken();
  if (token) {
    try {
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': resolvedMime },
        body: file,
      });
      if (res.ok) {
        const data = (await res.json()) as { mediaUrl?: string };
        if (data.mediaUrl) return { mediaUrl: data.mediaUrl, mediaType };
      }
    } catch {
      // fallback below
    }
  }
  if (mediaType === 'image' && file.size <= 1_500_000) {
    const dataUrl = await readBlobAsDataUrl(file).catch(() => '');
    if (dataUrl) return { mediaUrl: dataUrl, mediaType };
  }
  return { mediaUrl: URL.createObjectURL(file), mediaType };
}

// ---------- Upgraded Master-Upgrade Helpers ----------
export async function editPost(
  postId: string,
  ownerUid: string,
  patch: Partial<Pick<SocialPost, 'caption' | 'location' | 'hashtags' | 'hideLikeCount' | 'commentsDisabled' | 'visibility' | 'status' | 'scheduledForMs'>>
): Promise<SocialPost | null> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const target = posts.find((p) => p.id === postId && p.ownerId === ownerUid);
  if (!target) return null;
  Object.assign(target, patch, { updatedAtMs: Date.now() });
  if (patch.status === 'published') {
    target.createdAtMs = Date.now();
    target.scheduledForMs = undefined;
  }
  setLocal('social_posts', posts);
  appendLocalActivity(ownerUid, 'post.edited', `Edited post: ${target.caption.slice(0, 60)}`, 'post', postId);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return target;
}

export async function deletePost(postId: string, ownerUid: string): Promise<boolean> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const target = posts.find((p) => p.id === postId);
  if (!target || target.ownerId !== ownerUid) return false;
  setLocal('social_posts', posts.filter((p) => p.id !== postId));
  appendLocalActivity(ownerUid, 'post.deleted', `Deleted post: ${target.caption.slice(0, 60)}`, 'post', postId);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
  return true;
}

export async function togglePostRepost(
  postId: string,
  uid: string,
  currentlyReposted: boolean
): Promise<{ reposted: boolean; repostsCount: number }> {
  const remote = await apiFetch<{ reposted: boolean; repostsCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/repost`,
    { method: 'POST' }
  );
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const post = posts.find((p) => p.id === postId);
  const map = getLocal<Record<string, string[]>>('post_reposts', {});
  const list = map[uid] || [];
  let reposted = !currentlyReposted;
  if (remote) {
    reposted = remote.reposted;
    if (post) post.repostsCount = remote.repostsCount;
  } else if (post) {
    post.repostsCount = Math.max(0, (post.repostsCount || 0) + (currentlyReposted ? -1 : 1));
  }
  if (reposted && !list.includes(postId)) list.push(postId);
  if (!reposted) {
    const idx = list.indexOf(postId);
    if (idx >= 0) list.splice(idx, 1);
  }
  map[uid] = list;
  setLocal('post_reposts', map);
  setLocal('social_posts', posts);
  return { reposted, repostsCount: remote?.repostsCount ?? post?.repostsCount ?? 0 };
}

export async function loadUserRepostIds(uid: string): Promise<string[]> {
  const map = getLocal<Record<string, string[]>>('post_reposts', {});
  return map[uid] || [];
}

export async function togglePostPin(
  postId: string,
  ownerUid: string,
  currentlyPinned: boolean
): Promise<{ pinned: boolean }> {
  const remote = await apiFetch<{ pinned: boolean }>(
    `/api/posts/${encodeURIComponent(postId)}/pin`,
    { method: 'POST' }
  );
  const nextPinned = remote ? remote.pinned : !currentlyPinned;
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const target = posts.find((p) => p.id === postId && p.ownerId === ownerUid);
  if (target) {
    if (nextPinned) {
      const others = posts.filter((p) => p.ownerId === ownerUid && p.pinned && p.id !== postId);
      if (others.length >= 3) {
        others.sort((a, b) => a.createdAtMs - b.createdAtMs)[0].pinned = false;
      }
    }
    target.pinned = nextPinned;
    setLocal('social_posts', posts);
  }
  return { pinned: nextPinned };
}

export async function generateAiCaptionDraft(params: {
  topic: string;
  tone?: string;
  type?: 'post' | 'reel';
}): Promise<{ caption: string; hashtags: string[]; hook: string }> {
  const token = await getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch('/api/ai/creator-caption', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      type: params.type || 'post',
      topic: params.topic,
      tone: params.tone || 'Visionary & Concise',
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    caption?: string;
    hashtags?: string[];
    hook?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate caption draft.');
  }
  return {
    caption: data.caption || '',
    hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
    hook: data.hook || '',
  };
}

export async function hidePost(uid: string, postId: string): Promise<string[]> {
  const map = getLocal<Record<string, string[]>>('hidden_posts', {});
  const list = map[uid] || [];
  if (!list.includes(postId)) list.push(postId);
  map[uid] = list;
  setLocal('hidden_posts', map);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/hide`, { method: 'POST' });
  return list;
}

export async function loadHiddenPostIds(uid: string): Promise<string[]> {
  const map = getLocal<Record<string, string[]>>('hidden_posts', {});
  return map[uid] || [];
}

export async function voteOnPostPoll(postId: string, uid: string, optionId: string): Promise<SocialPost | null> {
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const post = posts.find((p) => p.id === postId);
  if (!post || !post.pollOptions) return null;
  const votesMap = getLocal<Record<string, Record<string, string>>>('post_poll_votes', {});
  const postVotes = votesMap[postId] || {};
  const prev = postVotes[uid];
  if (prev === optionId) return post;
  if (prev) {
    const prevOpt = post.pollOptions.find((o) => o.id === prev);
    if (prevOpt) prevOpt.votes = Math.max(0, prevOpt.votes - 1);
  }
  const targetOpt = post.pollOptions.find((o) => o.id === optionId);
  if (targetOpt) targetOpt.votes += 1;
  postVotes[uid] = optionId;
  votesMap[postId] = postVotes;
  setLocal('post_poll_votes', votesMap);
  setLocal('social_posts', posts);
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/vote`, {
    method: 'POST',
    body: JSON.stringify({ optionId }),
  });
  return post;
}

export async function replyToPostComment(
  postId: string,
  parentCommentId: string,
  author: UserProfile,
  text: string
): Promise<PostComment> {
  const cmt: PostComment = {
    id: cleanId('cmt'),
    postId,
    parentCommentId,
    authorId: author.uid,
    authorName: author.name,
    authorAvatarUrl: author.avatarUrl,
    text,
    likesCount: 0,
    createdAtMs: Date.now(),
  };
  const comments = getLocal<Record<string, PostComment[]>>('post_comments', {});
  const list = comments[postId] || [];
  list.push(cmt);
  comments[postId] = list;
  setLocal('post_comments', comments);
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  const p = posts.find((item) => item.id === postId);
  if (p) {
    p.commentsCount = (p.commentsCount || 0) + 1;
    setLocal('social_posts', posts);
  }
  void apiFetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text, parentCommentId }),
  });
  return cmt;
}

export async function deleteStory(storyId: string, ownerUid: string): Promise<boolean> {
  const stories = getLocal<StoryRecord[]>('stories', [...CATALOG_STORIES]);
  const target = stories.find((s) => s.id === storyId);
  if (!target || target.ownerId !== ownerUid) return false;
  setLocal('stories', stories.filter((s) => s.id !== storyId));
  void apiFetch(`/api/stories/${encodeURIComponent(storyId)}`, { method: 'DELETE' });
  return true;
}

export async function deleteHighlight(highlightId: string, ownerUid: string): Promise<boolean> {
  const hls = getLocal<StoryHighlight[]>('highlights', [...CATALOG_HIGHLIGHTS]);
  const target = hls.find((h) => h.id === highlightId);
  if (!target || target.ownerId !== ownerUid) return false;
  setLocal('highlights', hls.filter((h) => h.id !== highlightId));
  void apiFetch(`/api/highlights/${encodeURIComponent(highlightId)}`, { method: 'DELETE' });
  return true;
}

export async function deleteVideo(videoId: string, ownerUid: string): Promise<boolean> {
  const videos = getLocal<AmbitionVideo[]>('videos', [...CATALOG_VIDEOS]);
  const target = videos.find((v) => v.id === videoId);
  if (!target || target.ownerId !== ownerUid) return false;
  setLocal('videos', videos.filter((v) => v.id !== videoId));
  void apiFetch(`/api/videos/${encodeURIComponent(videoId)}`, { method: 'DELETE' });
  return true;
}

export async function deleteChatMessage(
  conversationId: string,
  messageId: string,
  ownerUid: string
): Promise<boolean> {
  const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
  const list = allMsgs[conversationId] || [];
  const msg = list.find((m) => m.id === messageId);
  if (!msg || msg.senderId !== ownerUid) return false;
  msg.text = 'This message was unsent.';
  msg.mediaUrl = undefined;
  msg.deletedAtMs = Date.now();
  setLocal('chat_messages', allMsgs);
  void apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
  return true;
}

export async function sendChatMessageWithReply(params: {
  conversationId: string;
  sender: UserProfile;
  kind: ChatMessageRecord['kind'];
  text: string;
  attachmentTitle?: string;
  attachmentRefId?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  audioDurationSec?: number;
  storyRefId?: string;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
}): Promise<ChatMessageRecord> {
  const msg: ChatMessageRecord = {
    id: cleanId('msg'),
    conversationId: params.conversationId,
    senderId: params.sender.uid,
    senderName: params.sender.name,
    kind: params.kind,
    text: params.text,
    attachmentTitle: params.attachmentTitle,
    attachmentRefId: params.attachmentRefId,
    mediaUrl: params.mediaUrl ? safeUrl(params.mediaUrl) : undefined,
    mediaType: params.mediaType,
    audioDurationSec: params.audioDurationSec,
    storyRefId: params.storyRefId,
    replyToId: params.replyToId,
    replyToText: params.replyToText?.slice(0, 140),
    replyToSender: params.replyToSender,
    createdAtMs: Date.now(),
  };
  const allMsgs = getLocal<Record<string, ChatMessageRecord[]>>('chat_messages', {});
  const list = allMsgs[params.conversationId] || [];
  list.push(msg);
  allMsgs[params.conversationId] = list;
  setLocal('chat_messages', allMsgs);

  const convs = getLocal<ConversationRecord[]>('conversations', []);
  const c = convs.find((item) => item.id === params.conversationId);
  if (c) {
    c.lastMessageText = params.text || params.attachmentTitle || 'Media message';
    c.lastMessageAtMs = Date.now();
    setLocal('conversations', convs);
  }
  void apiFetch(`/api/conversations/${encodeURIComponent(params.conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return msg;
}

export async function loadFollowRequests(targetUid: string): Promise<FollowRequestRecord[]> {
  const list = getLocal<FollowRequestRecord[]>('follow_requests', []);
  return list.filter((r) => r.targetId === targetUid && r.status === 'pending');
}

export async function respondToFollowRequest(
  requestId: string,
  targetUid: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  const list = getLocal<FollowRequestRecord[]>('follow_requests', []);
  const req = list.find((r) => r.id === requestId && r.targetId === targetUid);
  if (req) {
    req.status = decision;
    setLocal('follow_requests', list);
    if (decision === 'accepted') {
      const followers = getLocal<Record<string, string[]>>('followers', {});
      const fList = followers[targetUid] || [];
      if (!fList.includes(req.requesterId)) fList.push(req.requesterId);
      followers[targetUid] = fList;
      setLocal('followers', followers);
    }
  }
  void apiFetch(`/api/follow-requests/${encodeURIComponent(requestId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export async function loadFollowedHashtags(uid: string): Promise<string[]> {
  const map = getLocal<Record<string, string[]>>('followed_hashtags', {});
  return map[uid] || [];
}

export async function toggleFollowHashtag(uid: string, rawTag: string): Promise<string[]> {
  const tag = rawTag.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
  if (!tag) return loadFollowedHashtags(uid);
  const map = getLocal<Record<string, string[]>>('followed_hashtags', {});
  const list = [...(map[uid] || [])];
  const idx = list.indexOf(tag);
  if (idx >= 0) list.splice(idx, 1);
  else list.unshift(tag);
  map[uid] = list;
  setLocal('followed_hashtags', map);
  void apiFetch('/api/hashtags/follow', {
    method: 'POST',
    body: JSON.stringify({ tag }),
  });
  return list;
}

export async function loadActivityHistory(uid: string): Promise<ActivityLogRecord[]> {
  const map = getLocal<Record<string, ActivityLogRecord[]>>('activity_logs', {});
  return (map[uid] || []).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function loadRecentSearches(uid: string): Promise<string[]> {
  const map = getLocal<Record<string, string[]>>('recent_searches', {});
  return map[uid] || [];
}

export async function saveRecentSearch(uid: string, query: string): Promise<string[]> {
  const clean = query.trim().slice(0, 80);
  if (!clean) return loadRecentSearches(uid);
  const map = getLocal<Record<string, string[]>>('recent_searches', {});
  const list = (map[uid] || []).filter((q) => q.toLowerCase() !== clean.toLowerCase());
  list.unshift(clean);
  map[uid] = list.slice(0, 10);
  setLocal('recent_searches', map);
  void apiFetch('/api/searches/recent', {
    method: 'POST',
    body: JSON.stringify({ query: clean }),
  });
  return map[uid];
}

export async function clearRecentSearches(uid: string): Promise<void> {
  const map = getLocal<Record<string, string[]>>('recent_searches', {});
  map[uid] = [];
  setLocal('recent_searches', map);
  void apiFetch('/api/searches/recent', { method: 'DELETE' });
}

export async function exportUserData(uid: string): Promise<Record<string, unknown>> {
  const remote = await apiFetch<Record<string, unknown>>('/api/account/export');
  if (remote) return remote;
  return {
    exportedAt: new Date().toISOString(),
    service: 'Meridian',
    storageMode: 'local-browser-store',
    profile: getLocal<UserProfile[]>('profiles', []).find((p) => p.uid === uid) || null,
    privateContact: getLocal<Record<string, UserPrivateContact>>('private_contacts', {})[uid] || null,
    posts: getLocal<SocialPost[]>('social_posts', []).filter((p) => p.ownerId === uid),
    videos: getLocal<AmbitionVideo[]>('videos', []).filter((v) => v.ownerId === uid),
    stories: getLocal<StoryRecord[]>('stories', []).filter((s) => s.ownerId === uid),
    savedCollections: getLocal<Record<string, SavedCollectionRecord[]>>('saved_collections', {})[uid] || [],
    followingIds: getLocal<Record<string, string[]>>('following', {})[uid] || [],
    followerIds: getLocal<Record<string, string[]>>('followers', {})[uid] || [],
    followedHashtags: getLocal<Record<string, string[]>>('followed_hashtags', {})[uid] || [],
    activityLogs: getLocal<Record<string, ActivityLogRecord[]>>('activity_logs', {})[uid] || [],
    recentSearches: getLocal<Record<string, string[]>>('recent_searches', {})[uid] || [],
  };
}

export async function deleteUserAccount(uid: string): Promise<void> {
  await apiFetch('/api/account', { method: 'DELETE' });
  setLocal('social_posts', getLocal<SocialPost[]>('social_posts', []).filter((p) => p.ownerId !== uid));
  setLocal('videos', getLocal<AmbitionVideo[]>('videos', []).filter((v) => v.ownerId !== uid));
  setLocal('stories', getLocal<StoryRecord[]>('stories', []).filter((s) => s.ownerId !== uid));
  setLocal('profiles', getLocal<UserProfile[]>('profiles', []).filter((p) => p.uid !== uid));
  setLocal('highlights', getLocal<StoryHighlight[]>('highlights', []).filter((h) => h.ownerId !== uid));
  const delKey = (name: string) => {
    const map = getLocal<Record<string, unknown>>(name, {});
    delete map[uid];
    setLocal(name, map);
  };
  ['private_contacts', 'saved_collections', 'activity_logs', 'recent_searches', 'followed_hashtags', 'hidden_posts', 'close_friends', 'following', 'followers', 'blocked_users', 'restricted_users', 'notifications', 'notif_settings'].forEach(delKey);
}

export async function publishDueScheduledPostsClient(): Promise<number> {
  const now = Date.now();
  const posts = getLocal<SocialPost[]>('social_posts', [...CATALOG_POSTS]);
  let count = 0;
  for (const p of posts) {
    if (p.status === 'scheduled' && p.scheduledForMs && p.scheduledForMs <= now) {
      p.status = 'published';
      p.createdAtMs = now;
      p.updatedAtMs = now;
      count += 1;
    }
  }
  if (count > 0) setLocal('social_posts', posts);
  return count;
}
