export type OpportunityCategory =
  | 'Co-Founder'
  | 'Business Partner'
  | 'Startup Teammate'
  | 'Investor & Mentor'
  | 'Collaborator'
  | 'Ambitious Friends'
  | 'Similar Goals';

export type ProjectStage = 'Concept' | 'Prototype' | 'Beta' | 'Launched' | 'Scaling';

export type VisibilityLevel = 'public' | 'connections' | 'private';

export interface UserProfile {
  uid: string;
  name: string;
  handle: string;
  headline: string;
  avatarUrl: string;
  coverUrl?: string;
  introVideoUrl: string;
  introPosterUrl: string;
  introDurationSec: number;
  bio: string;
  ambitions: string;
  vision: string;
  skills: string[];
  interests: string[];
  lookingFor: string[];
  education: string;
  experience: string;
  achievements?: string[];
  currentProject: string;
  industry: string;
  category: string;
  city: string;
  country: string;
  region: string;
  socialLinkedin: string;
  socialGithub: string;
  socialWebsite: string;
  isPrivate: boolean;
  showOnlineStatus?: boolean;
  socialVisibility: 'everyone' | 'connections' | 'nobody';
  messagePrivacy: 'everyone' | 'connections' | 'nobody';
  verified: boolean;
  entrepreneurRole?: EntrepreneurRole;
  collaborationPrefs?: string;
  businessInterests?: string[];
  preferredLanguage?: 'en' | 'es' | 'fr' | 'hi';
  timeZone?: string;
  lat?: number;
  lng?: number;
  isCatalog?: boolean;
  accentTone?: string;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone: string;
  contactVisibility: 'connections' | 'nobody';
  hideEmail: boolean;
  hidePhone: boolean;
}

export interface AmbitionVideo {
  id: string;
  ownerId: string;
  authorName: string;
  authorHeadline: string;
  authorAvatarUrl: string;
  authorVerified?: boolean;
  title: string;
  summary: string;
  transcriptSnippet?: string;
  videoUrl: string;
  posterUrl: string;
  durationSec: number;
  category: string;
  industry: string;
  tags: string[];
  city: string;
  country: string;
  visibility: VisibilityLevel;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  viewsCount?: number;
  captionText?: string;
  musicTrackId?: AudioTrackId;
  musicTitle?: string;
  taggedUids?: string[];
  createdAtMs: number;
  accentTone?: string;
  isCatalog?: boolean;
}

export type AudioTrackId =
  | 'none'
  | 'midnight-pulse'
  | 'skyline-lofi'
  | 'horizon-drift'
  | 'solar-warmth'
  | 'focus-beats';

export type InstagramFilter =
  | 'normal'
  | 'clarendon'
  | 'juno'
  | 'lark'
  | 'moon'
  | 'valencia'
  | 'skyline';

export interface PostMediaItem {
  url: string;
  type: 'image' | 'video';
  alt?: string;
}

export interface PostPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface SocialPost {
  id: string;
  ownerId: string;
  authorName: string;
  authorHandle: string;
  authorHeadline: string;
  authorAvatarUrl: string;
  authorVerified?: boolean;
  coAuthorHandle?: string;
  caption: string;
  media: PostMediaItem[];
  postKind: 'image' | 'video' | 'carousel';
  hashtags: string[];
  mentions: string[];
  taggedUids: string[];
  location?: string;
  musicTrackId?: AudioTrackId;
  musicTitle?: string;
  filterPreset?: InstagramFilter;
  aspectRatio?: 'square' | 'portrait' | 'landscape';
  hideLikeCount?: boolean;
  commentsDisabled?: boolean;
  visibility: VisibilityLevel;
  status?: 'published' | 'draft' | 'scheduled';
  scheduledForMs?: number;
  pollQuestion?: string;
  pollOptions?: PostPollOption[];
  isQa?: boolean;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  sharesCount: number;
  repostsCount?: number;
  pinned?: boolean;
  viewsCount?: number;
  impressionsCount?: number;
  createdAtMs: number;
  updatedAtMs?: number;
  isCatalog?: boolean;
}

export interface PostComment {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  text: string;
  likesCount?: number;
  createdAtMs: number;
}

export interface StoryRecord {
  id: string;
  ownerId: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl: string;
  authorVerified?: boolean;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl: string;
  bgGradient?: string;
  caption: string;
  audience?: 'everyone' | 'close_friends';
  pollQuestion?: string;
  pollOptionA?: string;
  pollOptionB?: string;
  pollVotesA?: number;
  pollVotesB?: number;
  durationSec?: number;
  viewsCount: number;
  createdAtMs: number;
  expiresAtMs: number;
  isCatalog?: boolean;
}

export interface DmNoteRecord {
  id: string;
  ownerId: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl: string;
  text: string;
  musicTitle?: string;
  createdAtMs: number;
  expiresAtMs: number;
  isCatalog?: boolean;
}

export interface SavedCollectionRecord {
  id: string;
  ownerId: string;
  name: string;
  postIds: string[];
  coverUrl?: string;
  updatedAtMs: number;
}

export interface StoryView {
  viewerId: string;
  viewerName: string;
  viewerAvatarUrl?: string;
  viewedAtMs: number;
}

export interface StoryReaction {
  id: string;
  storyId: string;
  userId: string;
  userName: string;
  emoji: string;
  createdAtMs: number;
}

export interface StoryHighlight {
  id: string;
  ownerId: string;
  title: string;
  coverUrl: string;
  storyIds: string[];
  createdAtMs: number;
  isCatalog?: boolean;
}

export interface NotificationSettings {
  likes: boolean;
  comments: boolean;
  follows: boolean;
  mentions: boolean;
  messages: boolean;
  storyReplies: boolean;
}

export interface ReadReceipt {
  userId: string;
  userName: string;
  lastReadAtMs: number;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

export interface ProjectShowcase {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  tagline: string;
  mission: string;
  progress: string;
  stage: ProjectStage;
  industry: string;
  neededSkills: string[];
  neededRoles: string[];
  bannerUrl: string;
  introVideoUrl: string;
  city: string;
  country: string;
  visibility: 'public' | 'private';
  createdAtMs: number;
  accentTone?: string;
  isCatalog?: boolean;
}

export interface ProjectUpdateRecord {
  id: string;
  projectId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAtMs: number;
}

export interface ProjectInterestRecord {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface CollaborationOpportunity {
  id: string;
  ownerId: string;
  ownerName: string;
  category: OpportunityCategory;
  title: string;
  description: string;
  skillsNeeded: string[];
  region: string;
  industry: string;
  commitment: string;
  status: 'open' | 'closed';
  createdAtMs: number;
  isCatalog?: boolean;
}

export interface ConnectionRecord {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface ConversationRecord {
  id: string;
  type: 'direct' | 'group';
  title: string;
  creatorId: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  requestStatus?: 'accepted' | 'pending' | 'declined';
  lastMessageText: string;
  lastMessageAtMs: number;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  kind: 'text' | 'project' | 'invite' | 'media' | 'voice' | 'story_reply' | 'post_share';
  text: string;
  attachmentTitle?: string;
  attachmentRefId?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  audioDurationSec?: number;
  storyRefId?: string;
  reactions?: Record<string, string>;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  deletedAtMs?: number;
  createdAtMs: number;
}

export interface MatchRecommendation {
  profile: UserProfile;
  reason: string;
  sharedAmbitions: string[];
  complementarySkills: string[];
  compatibilityBand: 'Strong Complement' | 'Shared Vision' | 'Regional Ally';
  dimensions: {
    visionAlignment: number;
    skillComplement: number;
    collabReadiness: number;
  };
}

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  targetType: 'user' | 'video' | 'project' | 'opportunity' | 'message' | 'community' | 'post' | 'story';
  targetId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAtMs: number;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type:
    | 'connection'
    | 'message'
    | 'project'
    | 'opportunity'
    | 'comment'
    | 'system'
    | 'event'
    | 'mentorship'
    | 'like'
    | 'follow'
    | 'mention'
    | 'story_reply'
    | 'reaction';
  summary: string;
  read: boolean;
  createdAtMs: number;
}

export interface CommunityRecord {
  id: string;
  creatorId: string;
  creatorName: string;
  name: string;
  topic: string;
  kind: 'Community' | 'Discussion Room' | 'Ambition Group';
  description: string;
  membersCount: number;
  visibility: 'public' | 'private';
  createdAtMs: number;
  isCatalog?: boolean;
}

export interface CommunityPostRecord {
  id: string;
  communityId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtMs: number;
}

export interface NetworkingEventRecord {
  id: string;
  hostId: string;
  hostName: string;
  title: string;
  description: string;
  category: string;
  format: 'Online' | 'In-Person' | 'Hybrid';
  location: string;
  dateIso: string;
  attendeesCount: number;
  createdAtMs: number;
  isCatalog?: boolean;
}

export interface MentorshipRecord {
  id: string;
  menteeId: string;
  menteeName: string;
  mentorId: string;
  mentorName: string;
  focus: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface ProfileAnalyticsRecord {
  uid: string;
  profileViews: number;
  videoViews: number;
  totalReposts?: number;
  updatedAtMs: number;
}

export interface FollowRequestRecord {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterHandle: string;
  requesterAvatarUrl: string;
  targetId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface ActivityLogRecord {
  id: string;
  userId: string;
  action: string;
  targetType?: string;
  targetId?: string;
  summary: string;
  createdAtMs: number;
}

export type EntrepreneurRole =
  | 'Founder'
  | 'Entrepreneur'
  | 'Investor'
  | 'Business Owner'
  | 'Developer'
  | 'Designer'
  | 'Creator'
  | 'Researcher'
  | 'Freelancer'
  | 'Mentor'
  | 'Student'
  | 'Professional';

export type AIAgentId =
  | 'startup-advisor'
  | 'market-research'
  | 'investor-research'
  | 'business-strategy'
  | 'marketing'
  | 'content-creation'
  | 'coding'
  | 'product-development'
  | 'career-advisor'
  | 'collaboration-matching'
  | 'data-analysis'
  | 'fact-checking';

export interface AIMemoryItem {
  id: string;
  userId: string;
  category: 'preference' | 'project' | 'goal' | 'strategy' | 'decision' | 'note';
  title: string;
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StartupBuilderProject {
  id: string;
  ownerId: string;
  title: string;
  ideaDescription: string;
  problem: string;
  targetAudience: string;
  marketResearch: string;
  competitorAnalysis: string;
  businessModel: string;
  productRoadmap: string;
  branding: string;
  websitePlan: string;
  technicalRequirements: string;
  launchStrategy: string;
  marketingPlan: string;
  progressPercent: number;
  currentStep: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high';
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  createdAtMs: number;
}

export interface WorkspaceDoc {
  id: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  updatedAtMs: number;
}

export interface WorkspaceDiscussion {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtMs: number;
}

export interface WorkspaceRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  industry: string;
  memberIds: string[];
  tasks: WorkspaceTask[];
  docs: WorkspaceDoc[];
  discussions: WorkspaceDiscussion[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ProductLaunchRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerHandle: string;
  title: string;
  tagline: string;
  description: string;
  category: 'SaaS' | 'Mobile App' | 'Website' | 'Digital Tool' | 'AI Product' | 'Creative Project';
  demoUrl: string;
  stage: ProjectStage;
  upvotes: string[];
  feedback: Array<{
    id: string;
    authorId: string;
    authorName: string;
    rating: number;
    comment: string;
    createdAtMs: number;
  }>;
  createdAtMs: number;
}

export interface InvestorProfileRecord {
  id: string;
  ownerId: string;
  name: string;
  firm: string;
  role: string;
  stages: string[];
  sectors: string[];
  checkSize: string;
  regions: string[];
  thesis: string;
  portfolio: string[];
  websiteUrl: string;
  verified: boolean;
  isUserSubmitted: boolean;
  createdAtMs: number;
}

export interface OpportunityListing {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  organization: string;
  type:
    | 'Competition'
    | 'Hackathon'
    | 'Grant'
    | 'Scholarship'
    | 'Internship'
    | 'Job'
    | 'Mentorship'
    | 'Accelerator'
    | 'Incubator'
    | 'Conference'
    | 'Collaboration';
  deadlineIso: string;
  location: string;
  region: string;
  eligibility: string;
  summary: string;
  sourceUrl: string;
  createdAtMs: number;
}

export interface MarketplaceService {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerHandle: string;
  title: string;
  category:
    | 'Software Development'
    | 'Graphic Design'
    | 'Marketing'
    | 'Business Consulting'
    | 'Video Editing'
    | 'Web Development'
    | 'Digital Products'
    | 'Startup Services';
  description: string;
  priceUsd: number;
  deliveryDays: number;
  portfolioUrl: string;
  reviews: Array<{
    id: string;
    reviewerId: string;
    reviewerName: string;
    rating: number;
    comment: string;
    createdAtMs: number;
  }>;
  createdAtMs: number;
}

export interface MarketplaceOrder {
  id: string;
  serviceId: string;
  serviceTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  priceUsd: number;
  brief: string;
  status: 'requested' | 'accepted' | 'in_progress' | 'delivered' | 'completed' | 'cancelled';
  paymentNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LearningResource {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  category: 'Entrepreneurship' | 'Technology' | 'AI' | 'Business' | 'Design' | 'Fundraising' | 'Career';
  format: 'Guide' | 'Playbook' | 'Workshop' | 'Course' | 'Case Study';
  durationLabel: string;
  summary: string;
  content: string;
  resourceUrl: string;
  bookmarks: string[];
  createdAtMs: number;
}

export interface SkillEndorsement {
  id: string;
  targetUid: string;
  endorserUid: string;
  endorserName: string;
  skill: string;
  createdAtMs: number;
}

export interface AdminAuditEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAtMs: number;
}

export interface FeedPreferences {
  topics: string[];
  preferredRoles: string[];
  language: 'en' | 'es' | 'fr' | 'hi';
  timeZone: string;
}

export type AppSection =
  | 'home'
  | 'feed'
  | 'explore'
  | 'studio'
  | 'classroom'
  | 'people'
  | 'projects'
  | 'ecosystem'
  | 'workspaces'
  | 'ventures'
  | 'messages'
  | 'connections'
  | 'assistant'
  | 'profile'
  | 'privacy'
  | 'admin';
