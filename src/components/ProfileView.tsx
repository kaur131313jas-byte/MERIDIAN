import { useEffect, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Bookmark,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Edit3,
  Film,
  Flag,
  FolderHeart,
  Globe,
  Grid,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Pin,
  Send,
  Share2,
  Shield,
  ShieldBan,
  Star,
  Tag,
  ThumbsUp,
  Trash2,
  UserPlus,
  UserX,
  Video,
  X,
} from 'lucide-react';
import type {
  AmbitionVideo,
  EntrepreneurRole,
  FollowRequestRecord,
  ProjectShowcase,
  SavedCollectionRecord,
  SkillEndorsement,
  SocialPost,
  StoryHighlight,
  StoryRecord,
  UserProfile,
} from '../shared/types';
import type { ShareDmTarget } from '../App';
import {
  deleteHighlight,
  loadFollowRequests,
  respondToFollowRequest,
  saveUserProfile,
} from '../lib/dataService';
import { fetchEndorsements, toggleEndorsement } from '../lib/ecosystemApi';
import { auth } from '../lib/firebase';
import { Avatar } from './Media';

const ENTREPRENEUR_ROLES: EntrepreneurRole[] = [
  'Founder',
  'Entrepreneur',
  'Investor',
  'Business Owner',
  'Developer',
  'Designer',
  'Creator',
  'Researcher',
  'Freelancer',
  'Mentor',
  'Student',
  'Professional',
];

interface ProfileViewProps {
  profile: UserProfile;
  allProfiles?: UserProfile[];
  isOwnProfile: boolean;
  isConnected: boolean;
  isFollowing?: boolean;
  isRestricted?: boolean;
  isCloseFriend?: boolean;
  followerIds?: string[];
  followingListIds?: string[];
  followerCount?: number;
  followingCount?: number;
  videos: AmbitionVideo[];
  projects: ProjectShowcase[];
  posts?: SocialPost[];
  stories?: StoryRecord[];
  highlights?: StoryHighlight[];
  savedCollections?: SavedCollectionRecord[];
  savedPostIds?: Set<string>;
  onProfileSaved: (updated: UserProfile) => void;
  onHighlightDeleted?: (highlightId: string) => void;
  onOpenConnect: (target: UserProfile) => void;
  onToggleFollow?: (targetUid: string) => void;
  onToggleRestrict?: (targetUid: string) => void;
  onToggleCloseFriend?: (targetUid: string) => void;
  onOpenProfile?: (uid: string) => void;
  onShareToDm?: (target: ShareDmTarget) => void;
  onOpenReels?: () => void;
  onStartChat: (target: UserProfile) => void;
  onStartCall: (target: UserProfile, mode: 'audio' | 'video') => void;
  onOpenRecorder: () => void;
  onOpenPrivacy?: () => void;
  onBlockUser: (targetUid: string) => void;
  onOpenReport: (targetType: 'user', targetId: string, label: string) => void;
  onToast: (msg: string) => void;
}

export function ProfileView({
  profile,
  allProfiles = [],
  isOwnProfile,
  isConnected,
  isFollowing = false,
  isRestricted = false,
  isCloseFriend = false,
  followerIds = [],
  followingListIds = [],
  followerCount = 0,
  followingCount = 0,
  videos,
  projects,
  posts = [],
  stories = [],
  highlights = [],
  savedCollections = [],
  savedPostIds = new Set(),
  onProfileSaved,
  onHighlightDeleted,
  onOpenConnect,
  onToggleFollow,
  onToggleRestrict,
  onToggleCloseFriend,
  onOpenProfile,
  onShareToDm,
  onOpenReels,
  onStartChat,
  onStartCall,
  onOpenRecorder,
  onOpenPrivacy,
  onBlockUser,
  onOpenReport,
  onToast,
}: ProfileViewProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showcaseTab, setShowcaseTab] = useState<'posts' | 'reels' | 'saved' | 'tagged' | 'projects'>('posts');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [followModal, setFollowModal] = useState<'followers' | 'following' | null>(null);
  const [lightboxPost, setLightboxPost] = useState<SocialPost | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<StoryHighlight | null>(null);
  const [highlightSlideIdx, setHighlightSlideIdx] = useState(0);
  const [confirmDeleteHighlightId, setConfirmDeleteHighlightId] = useState<string | null>(null);
  const [deletingHighlight, setDeletingHighlight] = useState(false);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [skillsInput, setSkillsInput] = useState(profile.skills.join(', '));
  const [interestsInput, setInterestsInput] = useState(profile.interests.join(', '));
  const [lookingInput, setLookingInput] = useState(profile.lookingFor.join(', '));
  const [achievementsInput, setAchievementsInput] = useState((profile.achievements || []).join('\n'));
  const [followRequests, setFollowRequests] = useState<FollowRequestRecord[]>([]);
  const [handlingRequestId, setHandlingRequestId] = useState<string | null>(null);
  const [endorsements, setEndorsements] = useState<SkillEndorsement[]>([]);
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchEndorsements(profile.uid)
      .then((res) => {
        if (!cancelled) setEndorsements(res.endorsements);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profile.uid]);

  useEffect(() => {
    if (!isOwnProfile) {
      setFollowRequests([]);
      return;
    }
    let cancelled = false;
    void loadFollowRequests(profile.uid).then((list) => {
      if (!cancelled) setFollowRequests(list);
    });
    return () => {
      cancelled = true;
    };
  }, [isOwnProfile, profile.uid, profile.isPrivate]);

  const handleToggleEndorse = async (skill: string) => {
    if (!auth.currentUser) {
      onToast('Sign in to endorse skills.');
      return;
    }
    try {
      await toggleEndorsement(profile.uid, skill);
      const refreshed = await fetchEndorsements(profile.uid);
      setEndorsements(refreshed.endorsements);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update endorsement.');
    }
  };

  const handleCopyBusinessCard = async () => {
    const profileUrl = `${window.location.origin}${window.location.pathname}?profile=${encodeURIComponent(profile.handle || profile.uid)}`;
    const cardText = [
      `${profile.name} (@${profile.handle})`,
      [profile.entrepreneurRole || profile.category, profile.industry].filter(Boolean).join(' · '),
      profile.headline,
      profile.currentProject ? `Building: ${profile.currentProject}` : '',
      profile.skills.length > 0 ? `Skills: ${profile.skills.slice(0, 6).join(', ')}` : '',
      `Meridian: ${profileUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(cardText);
      onToast('Digital business card copied.');
    } catch {
      onToast('Could not copy business card.');
    }
  };

  const handleShareProfile = async () => {
    const url = `${window.location.origin}${window.location.pathname}?profile=${encodeURIComponent(profile.handle || profile.uid)}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        onToast('Profile link copied.');
      } else {
        onToast('Share URL ready: ' + url);
      }
    } catch {
      onToast('Could not copy link.');
    }
  };

  const handleFollowRequestDecision = async (
    requestId: string,
    decision: 'accepted' | 'declined'
  ) => {
    setHandlingRequestId(requestId);
    try {
      await respondToFollowRequest(requestId, profile.uid, decision);
      setFollowRequests((prev) => prev.filter((r) => r.id !== requestId));
      onToast(decision === 'accepted' ? 'Follow request accepted.' : 'Follow request declined.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update request.');
    } finally {
      setHandlingRequestId(null);
    }
  };

  const userVideos = videos.filter((v) => v.ownerId === profile.uid);
  const userProjects = projects.filter((p) => p.ownerId === profile.uid);
  const userPosts = [...posts.filter((p) => p.ownerId === profile.uid)].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
  );
  const taggedPosts = posts.filter(
    (p) =>
      p.taggedUids.includes(profile.uid) ||
      p.mentions.includes(profile.handle.toLowerCase())
  );
  const savedPosts = posts.filter((p) => savedPostIds.has(p.id));
  const activeCollection = savedCollections.find((c) => c.id === selectedCollectionId) || null;
  const displayedSavedPosts = activeCollection
    ? savedPosts.filter((p) => activeCollection.postIds.includes(p.id))
    : savedPosts;
  const userHighlights = highlights.filter((h) => h.ownerId === profile.uid);
  const activeHighlightSlides = activeHighlight
    ? stories.filter((s) => activeHighlight.storyIds.includes(s.id))
    : [];

  const handleConfirmDeleteHighlight = async (hl: StoryHighlight) => {
    setDeletingHighlight(true);
    try {
      await deleteHighlight(hl.id, profile.uid);
      setActiveHighlight(null);
      setConfirmDeleteHighlightId(null);
      onHighlightDeleted?.(hl.id);
      onToast(`Deleted highlight "${hl.title}".`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete highlight.');
    } finally {
      setDeletingHighlight(false);
    }
  };

  const canSeeSocials =
    isOwnProfile ||
    profile.socialVisibility === 'everyone' ||
    (profile.socialVisibility === 'connections' && isConnected);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated: UserProfile = {
        ...draft,
        handle: (draft.handle || profile.handle).trim().replace(/^@+/, '').toLowerCase(),
        coverUrl: draft.coverUrl?.trim() || undefined,
        skills: skillsInput.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15),
        interests: interestsInput.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15),
        lookingFor: lookingInput.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        achievements: achievementsInput
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
      };
      await saveUserProfile(updated);
      onProfileSaved(updated);
      setEditing(false);
      onToast('Profile updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Elevated Hero Card */}
      <div className="relative overflow-hidden surface-sky-card rounded-2xl">
        <div className="h-32 bg-gradient-to-r from-sky-100 via-sky-50 to-cyan-100 relative overflow-hidden">
          <img
            src={profile.coverUrl || '/src/assets/images/community_networking_hero_1798276039652.jpg'}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${profile.coverUrl ? 'opacity-90' : 'opacity-20'}`}
          />
          <div className={`absolute inset-0 bg-gradient-to-r ${profile.coverUrl ? 'from-sky-950/30 via-transparent to-sky-950/20' : 'from-sky-100/80 via-sky-50/50 to-cyan-100/75'}`} />
        </div>

        <div className="px-6 lg:px-8 pb-7 -mt-12 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Identity */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-end gap-4">
                <div className="rounded-full ring-4 ring-white bg-white shadow-sm">
                  <Avatar src={profile.avatarUrl} name={profile.name} size="xl" tone={profile.accentTone} />
                </div>
                <div className="space-y-1 min-w-0 pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-semibold text-2xl text-[#0f2744] truncate">
                      {profile.name}
                    </h2>
                    {profile.verified && (
                      <BadgeCheck className="w-5 h-5 text-sky-500 shrink-0" />
                    )}
                    {profile.isPrivate && (
                      <Lock className="w-4 h-4 text-[#4b6584] shrink-0" aria-label="Private profile" />
                    )}
                  </div>
                  <p className="text-sm text-[#334e68]">
                    {profile.entrepreneurRole ? `${profile.entrepreneurRole} · ` : ''}
                    {profile.headline || `@${profile.handle}`}
                  </p>
                  <p className="text-xs text-[#4b6584] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span>
                      {[profile.city, profile.country].filter(Boolean).join(', ') || profile.region || 'Global'}
                      {profile.industry ? ` · ${profile.industry}` : ''}
                    </span>
                  </p>
                  <div className="flex items-center gap-4 pt-1 text-xs">
                    <span>
                      <strong className="text-[#0f2744] font-semibold tabular-nums">{userPosts.length + userVideos.length}</strong>{' '}
                      <span className="text-[#4b6584]">Posts</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFollowModal('followers')}
                      className="hover:underline text-left"
                    >
                      <strong className="text-[#0f2744] font-semibold tabular-nums">{followerCount}</strong>{' '}
                      <span className="text-[#4b6584]">Followers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFollowModal('following')}
                      className="hover:underline text-left"
                    >
                      <strong className="text-[#0f2744] font-semibold tabular-nums">{followingCount}</strong>{' '}
                      <span className="text-[#4b6584]">Following</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(profile);
                        setSkillsInput(profile.skills.join(', '));
                        setInterestsInput(profile.interests.join(', '));
                        setLookingInput(profile.lookingFor.join(', '));
                        setAchievementsInput((profile.achievements || []).join('\n'));
                        setEditing((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-[#0f2744] hover:bg-sky-100 text-xs font-medium transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-sky-500" />
                      {editing ? 'Close Editor' : 'Edit Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenRecorder}
                      className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Update Intro Video
                    </button>
                    {onOpenPrivacy && (
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                      >
                        <Shield className="w-3.5 h-3.5 text-sky-500" />
                        Privacy
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleShareProfile()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5 text-sky-500" />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-sky-500" />
                      Card
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenConnect(profile)}
                      className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {isConnected ? 'Connected' : 'Connect'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartChat(profile)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-sky-500" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(profile, 'audio')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-sky-500" />
                      Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(profile, 'video')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    >
                      <Video className="w-3.5 h-3.5 text-sky-500" />
                      Call
                    </button>
                    {onToggleFollow && (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(profile.uid)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          isFollowing
                            ? 'bg-sky-50 border-sky-200 text-sky-700'
                            : 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                    {onToggleCloseFriend && (
                      <button
                        type="button"
                        onClick={() => onToggleCloseFriend(profile.uid)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          isCloseFriend
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'border-sky-200 bg-white text-[#334e68] hover:bg-sky-50'
                        }`}
                        title={isCloseFriend ? 'Remove from Close Friends' : 'Add to Close Friends'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isCloseFriend ? 'fill-emerald-500 text-emerald-500' : 'text-emerald-500'}`} />
                        {isCloseFriend ? 'Close Friend' : 'Add Close Friend'}
                      </button>
                    )}
                    {onToggleRestrict && (
                      <button
                        type="button"
                        onClick={() => onToggleRestrict(profile.uid)}
                        className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs transition-colors ${
                          isRestricted ? 'text-amber-600 font-semibold' : 'text-[#4b6584] hover:text-amber-600'
                        }`}
                        title={isRestricted ? 'Unrestrict user' : 'Restrict user'}
                        aria-label="Restrict user"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onBlockUser(profile.uid)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs text-[#4b6584] hover:text-rose-600"
                      title="Block user"
                      aria-label="Block user"
                    >
                      <ShieldBan className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenReport('user', profile.uid, profile.name)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs text-[#4b6584] hover:text-amber-600"
                      title="Report user"
                      aria-label="Report user"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              {profile.bio && (
                <p className="text-sm text-[#334e68] leading-relaxed max-w-xl">
                  {profile.bio}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-sky-100">
                <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100">
                  <p className="text-xs font-semibold text-sky-600">Ambitions</p>
                  <p className="text-sm text-[#0f2744] mt-1 leading-relaxed">
                    {profile.ambitions || 'Not shared yet.'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100">
                  <p className="text-xs font-semibold text-sky-600">Future vision</p>
                  <p className="text-sm text-[#0f2744] mt-1 leading-relaxed">
                    {profile.vision || 'Not shared yet.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Interactive Intro Video Player */}
            <div className="lg:col-span-5 lg:mt-6">
              <div className="aspect-[9/13] max-h-[380px] w-full rounded-2xl overflow-hidden bg-gradient-to-br from-sky-50 via-white to-sky-100 border border-sky-200 shadow-sm relative">
                {profile.introVideoUrl ? (
                  <video
                    src={profile.introVideoUrl}
                    poster={profile.introPosterUrl || undefined}
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : profile.introPosterUrl ? (
                  <>
                    <img
                      src={profile.introPosterUrl}
                      alt={`${profile.name} intro video`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b2545]/75 via-transparent to-transparent flex items-end justify-between p-4 text-white">
                      <p className="text-xs font-mono tabular-nums">
                        Intro Reel · {profile.introDurationSec || 45}s
                      </p>
                      {isOwnProfile && (
                        <button
                          type="button"
                          onClick={onOpenRecorder}
                          className="text-xs font-medium text-sky-200 hover:text-white"
                        >
                          Re-record
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full relative flex flex-col items-center justify-center p-6 text-center text-[#0f2744] gap-2.5 bg-gradient-to-br from-sky-50 via-white to-sky-100/80 overflow-hidden">
                    <img
                      src="/src/assets/images/founder_recording_intro_1798276805370.jpg"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover opacity-30"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-white/95 via-white/75 to-sky-50/70" />
                    <div className="relative z-10 flex flex-col items-center gap-2.5">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 shadow-sm flex items-center justify-center text-sky-500">
                        <Video className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold">No intro video yet</p>
                      <p className="text-xs text-[#4b6584] max-w-[210px]">
                        Share who you are and what you want to build next.
                      </p>
                      {isOwnProfile && (
                        <button
                          type="button"
                          onClick={onOpenRecorder}
                          className="btn-sky mt-1 px-4 py-2 rounded-xl text-xs font-medium"
                        >
                          Record 15–90s Intro
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Editor */}
      {editing && isOwnProfile && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="surface-sky-card border-sky-300 rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display font-semibold text-base text-[#0f2744]">
            Edit identity, ambitions &amp; achievements
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Full Name</label>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Username (@handle)</label>
              <input
                value={draft.handle}
                onChange={(e) => setDraft({ ...draft, handle: e.target.value })}
                placeholder="yourhandle"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Headline</label>
              <input
                value={draft.headline}
                onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Cover Photo URL</label>
              <input
                value={draft.coverUrl || ''}
                onChange={(e) => setDraft({ ...draft, coverUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#334e68] mb-1">Professional Biography</label>
              <textarea
                rows={2}
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Goals &amp; Ambitions</label>
              <textarea
                rows={2}
                value={draft.ambitions}
                onChange={(e) => setDraft({ ...draft, ambitions: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Future Vision</label>
              <textarea
                rows={2}
                value={draft.vision}
                onChange={(e) => setDraft({ ...draft, vision: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Skills (comma separated)</label>
              <input
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Interests (comma separated)</label>
              <input
                value={interestsInput}
                onChange={(e) => setInterestsInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Looking For (comma separated)</label>
              <input
                value={lookingInput}
                onChange={(e) => setLookingInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Current Project</label>
              <input
                value={draft.currentProject}
                onChange={(e) => setDraft({ ...draft, currentProject: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Ecosystem Role</label>
              <select
                value={draft.entrepreneurRole || 'Founder'}
                onChange={(e) => setDraft({ ...draft, entrepreneurRole: e.target.value as EntrepreneurRole })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-white border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                {ENTREPRENEUR_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Collaboration Preferences</label>
              <input
                value={draft.collaborationPrefs || ''}
                onChange={(e) => setDraft({ ...draft, collaborationPrefs: e.target.value })}
                placeholder="e.g. Async sprints, equity-split co-founder, weekend advisory"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Education</label>
              <input
                value={draft.education}
                onChange={(e) => setDraft({ ...draft, education: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Experience</label>
              <input
                value={draft.experience}
                onChange={(e) => setDraft({ ...draft, experience: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Key Achievements &amp; Milestones (one per line)
              </label>
              <textarea
                rows={3}
                value={achievementsInput}
                onChange={(e) => setAchievementsInput(e.target.value)}
                placeholder={'Built first commercial pilot across 8 facilities\nPublished open-source dataset used by 1,200+ engineers'}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">LinkedIn URL</label>
              <input
                value={draft.socialLinkedin}
                onChange={(e) => setDraft({ ...draft, socialLinkedin: e.target.value })}
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">GitHub / Website URL</label>
              <input
                value={draft.socialWebsite}
                onChange={(e) => setDraft({ ...draft, socialWebsite: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">City</label>
              <input
                value={draft.city}
                onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Country</label>
              <input
                value={draft.country}
                onChange={(e) => setDraft({ ...draft, country: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Networking Region</label>
              <select
                value={draft.region}
                onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                <option>Global</option>
                <option>Europe</option>
                <option>North America</option>
                <option>Asia-Pacific</option>
                <option>Latin America</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Industry</label>
              <select
                value={draft.industry}
                onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                <option>Software &amp; AI</option>
                <option>Climate &amp; Energy</option>
                <option>Fintech &amp; Commerce</option>
                <option>Biotech &amp; Health</option>
                <option>Robotics &amp; Hardware</option>
                <option>Education &amp; Design</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 text-xs font-medium text-[#4b6584] hover:text-[#0f2744]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-sky px-5 py-2 rounded-xl text-xs font-medium"
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Follow Requests Panel (Private Accounts / Pending Requests) */}
      {isOwnProfile && (profile.isPrivate || followRequests.length > 0) && (
        <div className="surface-sky-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-500" />
              Follow Requests ({followRequests.length})
            </h3>
            <span className="text-xs text-[#4b6584]">
              {profile.isPrivate ? 'Private account active' : 'Pending approvals'}
            </span>
          </div>
          {followRequests.length === 0 ? (
            <p className="text-xs text-[#4b6584]">No pending follow requests right now.</p>
          ) : (
            <div className="divide-y divide-sky-100">
              {followRequests.map((req) => (
                <div key={req.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(req.requesterId)}
                    className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80"
                  >
                    <Avatar src={req.requesterAvatarUrl} name={req.requesterName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0f2744] truncate">{req.requesterName}</p>
                      <p className="text-xs text-[#4b6584] truncate">@{req.requesterHandle}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={handlingRequestId === req.id}
                      onClick={() => void handleFollowRequestDecision(req.id, 'accepted')}
                      className="btn-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={handlingRequestId === req.id}
                      onClick={() => void handleFollowRequestDecision(req.id, 'declined')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-[#4b6584] hover:text-rose-600 text-xs font-medium disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="surface-sky-card rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-sky-500" />
            Skills &amp; interests
          </h3>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[#4b6584] mb-1.5">Expertise &amp; skill endorsements</p>
              {profile.skills.length === 0 ? (
                <p className="text-[#0f2744]">None added</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => {
                    const count = endorsements.filter((e) => e.skill.toLowerCase() === skill.toLowerCase()).length;
                    const endorsedByMe = Boolean(
                      auth.currentUser &&
                        endorsements.some(
                          (e) => e.skill.toLowerCase() === skill.toLowerCase() && e.endorserUid === auth.currentUser?.uid
                        )
                    );
                    return (
                      <button
                        key={skill}
                        type="button"
                        disabled={isOwnProfile}
                        onClick={() => void handleToggleEndorse(skill)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                          endorsedByMe
                            ? 'bg-sky-600 border-sky-600 text-white font-semibold'
                            : 'bg-sky-50/70 border-sky-200 text-[#0f2744] hover:border-sky-400'
                        } ${isOwnProfile ? 'cursor-default' : ''}`}
                      >
                        <span>{skill}</span>
                        {!isOwnProfile && <ThumbsUp className="w-3 h-3" />}
                        <span className={`tabular-nums text-[11px] ${endorsedByMe ? 'text-sky-100' : 'text-sky-600 font-semibold'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <p className="text-xs text-[#4b6584]">Interests</p>
              <p className="text-[#0f2744] mt-0.5">
                {profile.interests.join(' · ') || 'None added'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#4b6584]">Looking for</p>
              <p className="text-[#0f2744] mt-0.5">
                {profile.lookingFor.join(' · ') || 'Open to meaningful introductions'}
              </p>
            </div>
            {profile.collaborationPrefs && (
              <div>
                <p className="text-xs text-[#4b6584]">Collaboration preferences</p>
                <p className="text-[#0f2744] mt-0.5">{profile.collaborationPrefs}</p>
              </div>
            )}
          </div>
        </div>

        <div className="surface-sky-card rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
            <Globe className="w-4 h-4 text-sky-500" />
            Background &amp; links
          </h3>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[#4b6584]">Current project</p>
              <p className="text-[#0f2744] mt-0.5">
                {profile.currentProject || 'Exploring next venture'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#4b6584]">Education &amp; experience</p>
              <p className="text-[#0f2744] mt-0.5">
                {[profile.education, profile.experience].filter(Boolean).join(' · ') || 'Not listed yet'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#4b6584]">Social profiles</p>
              {canSeeSocials ? (
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
                  {profile.socialLinkedin && (
                    <a
                      href={profile.socialLinkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Globe className="w-3 h-3 text-sky-500" /> LinkedIn
                    </a>
                  )}
                  {profile.socialGithub && (
                    <a
                      href={profile.socialGithub}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Globe className="w-3 h-3 text-sky-500" /> GitHub
                    </a>
                  )}
                  {profile.socialWebsite && (
                    <a
                      href={profile.socialWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Globe className="w-3 h-3 text-sky-500" /> Website
                    </a>
                  )}
                  {!profile.socialLinkedin && !profile.socialGithub && !profile.socialWebsite && (
                    <span className="text-[#4b6584]">No external links shared</span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#4b6584] mt-0.5">Hidden by member privacy settings</p>
              )}
            </div>
            <p className="text-xs text-[#4b6584] pt-1">
              Private phone and email are isolated and never shown on public profiles.
            </p>
          </div>
        </div>
      </div>

      {/* Achievements & Milestones */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
            <Award className="w-4 h-4 text-sky-500" />
            Experience &amp; achievements
          </h3>
          {isOwnProfile && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraft(profile);
                setSkillsInput(profile.skills.join(', '));
                setInterestsInput(profile.interests.join(', '));
                setLookingInput(profile.lookingFor.join(', '));
                setAchievementsInput((profile.achievements || []).join('\n'));
                setEditing(true);
              }}
              className="text-xs font-medium text-sky-600 hover:underline"
            >
              Add milestones
            </button>
          )}
        </div>
        {(profile.achievements || []).length > 0 ? (
          <ul className="divide-y divide-sky-100">
            {(profile.achievements || []).map((item, idx) => (
              <li key={idx} className="py-2.5 first:pt-0 last:pb-0 text-sm text-[#334e68]">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#4b6584]">
            {isOwnProfile
              ? 'Highlight launches, research, fellowships, or shipped outcomes to stand out to collaborators.'
              : 'No milestone highlights listed yet.'}
          </p>
        )}
      </div>

      {/* Member Projects & Videos */}
      {(userProjects.length > 0 || userVideos.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {userProjects.length > 0 && (
            <div className="surface-sky-card rounded-2xl p-6 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#0f2744]">
                Projects
              </h3>
              <div className="divide-y divide-sky-100">
                {userProjects.map((p) => (
                  <div key={p.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-[#0f2744]">{p.title}</p>
                    <p className="text-xs text-[#4b6584] mt-0.5">{p.stage} · {p.tagline}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {userVideos.length > 0 && (
            <div className="surface-sky-card rounded-2xl p-6 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#0f2744]">
                Published videos
              </h3>
              <div className="divide-y divide-sky-100">
                {userVideos.map((v) => (
                  <div key={v.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-[#0f2744]">{v.title}</p>
                    <p className="text-xs text-[#4b6584] mt-0.5">{v.category} · {v.durationSec}s</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Story Highlights Strip */}
      {userHighlights.length > 0 && (
        <div className="surface-sky-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-[#0f2744]">Story Highlights</h3>
            <span className="text-[11px] text-[#64748b]">{userHighlights.length} saved</span>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-1">
            {userHighlights.map((hl) => (
              <button
                key={hl.id}
                type="button"
                onClick={() => {
                  setActiveHighlight(hl);
                  setHighlightSlideIdx(0);
                  setConfirmDeleteHighlightId(null);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-18 group text-center"
              >
                <div className="p-[2px] rounded-full bg-gradient-to-tr from-sky-400 to-blue-600 group-hover:scale-105 transition-transform">
                  <div className="p-[2px] rounded-full bg-white">
                    <img
                      src={hl.coverUrl || profile.avatarUrl}
                      alt={hl.title}
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[#334e68] truncate max-w-[72px]">
                  {hl.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Posts / Reels / Saved / Tagged / Projects Grid */}
      <div className="surface-sky-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-sky-100 pb-3 overflow-x-auto no-scrollbar">
          {([
            { id: 'posts' as const, label: `Posts (${userPosts.length})`, icon: Grid },
            { id: 'reels' as const, label: `Reels (${userVideos.length})`, icon: Film },
            ...(isOwnProfile ? [{ id: 'saved' as const, label: `Saved (${savedPosts.length})`, icon: Bookmark }] : []),
            { id: 'tagged' as const, label: `Tagged (${taggedPosts.length})`, icon: Tag },
            { id: 'projects' as const, label: `Projects (${userProjects.length})`, icon: Briefcase },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setShowcaseTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showcaseTab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'text-[#4b6584] hover:bg-sky-50'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        {showcaseTab === 'posts' && (
          userPosts.length === 0 ? (
            <p className="text-xs text-[#4b6584] py-6 text-center">No posts published yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {userPosts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLightboxPost(p)}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-sky-50 text-left"
                >
                  <img
                    src={p.media[0]?.url}
                    alt={p.caption.slice(0, 60)}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                      p.filterPreset && p.filterPreset !== 'normal' ? `ig-filter-${p.filterPreset}` : ''
                    }`}
                  />
                  {p.pinned && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-semibold backdrop-blur-sm">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  <div className="absolute inset-0 bg-[#0f2744]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-semibold">
                    {!p.hideLikeCount && (
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 fill-white" /> {p.likesCount}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5 fill-white" /> {p.commentsCount}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )
        )}

        {showcaseTab === 'reels' && (
          userVideos.length === 0 ? (
            <p className="text-xs text-[#4b6584] py-6 text-center">No reels published yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {userVideos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onOpenReels?.()}
                  className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-sky-50 text-left"
                >
                  <img
                    src={v.posterUrl || profile.avatarUrl}
                    alt={v.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-slate-950/75 to-transparent text-white">
                    <p className="text-[11px] font-medium line-clamp-2">{v.title}</p>
                  </div>
                </button>
              ))}
            </div>
          )
        )}

        {showcaseTab === 'saved' && isOwnProfile && (
          <div className="space-y-4">
            {savedCollections.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId('all')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                    selectedCollectionId === 'all'
                      ? 'bg-sky-100 border-sky-300 text-sky-800'
                      : 'bg-white border-sky-200 text-[#4b6584] hover:bg-sky-50'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5 text-sky-500" />
                  All Saved ({savedPosts.length})
                </button>
                {savedCollections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setSelectedCollectionId(col.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                      selectedCollectionId === col.id
                        ? 'bg-sky-100 border-sky-300 text-sky-800'
                        : 'bg-white border-sky-200 text-[#4b6584] hover:bg-sky-50'
                    }`}
                  >
                    <FolderHeart className="w-3.5 h-3.5 text-sky-500" />
                    {col.name} ({col.postIds.length})
                  </button>
                ))}
              </div>
            )}
            {displayedSavedPosts.length === 0 ? (
              <p className="text-xs text-[#4b6584] py-6 text-center">
                Bookmark posts from the feed to organize them into collections.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {displayedSavedPosts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setLightboxPost(p)}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-sky-50 text-left"
                  >
                    <img
                      src={p.media[0]?.url}
                      alt={p.caption.slice(0, 60)}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                        p.filterPreset && p.filterPreset !== 'normal' ? `ig-filter-${p.filterPreset}` : ''
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {showcaseTab === 'tagged' && (
          taggedPosts.length === 0 ? (
            <p className="text-xs text-[#4b6584] py-6 text-center">No tagged posts yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {taggedPosts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLightboxPost(p)}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-sky-50 text-left"
                >
                  <img
                    src={p.media[0]?.url}
                    alt={p.caption.slice(0, 60)}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                      p.filterPreset && p.filterPreset !== 'normal' ? `ig-filter-${p.filterPreset}` : ''
                    }`}
                  />
                </button>
              ))}
            </div>
          )
        )}

        {showcaseTab === 'projects' && (
          userProjects.length === 0 ? (
            <p className="text-xs text-[#4b6584] py-6 text-center">No projects showcased yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {userProjects.map((proj) => (
                <div key={proj.id} className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1.5">
                  <p className="text-sm font-semibold text-[#0f2744]">{proj.title}</p>
                  <p className="text-xs text-[#4b6584]">{proj.stage} · {proj.industry}</p>
                  <p className="text-xs text-[#334e68] line-clamp-2">{proj.tagline}</p>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Followers / Following Modal */}
      {followModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/30 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-md max-h-[75vh] flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-sky-100 flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                {followModal === 'followers' ? 'Followers' : 'Following'}
              </h3>
              <button
                type="button"
                onClick={() => setFollowModal(null)}
                className="p-1.5 rounded-lg hover:bg-sky-50 text-[#4b6584]"
                aria-label="Close list"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-sky-100 p-3">
              {(followModal === 'followers' ? followerIds : followingListIds).length === 0 ? (
                <p className="text-xs text-[#4b6584] text-center py-8">
                  {followModal === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
                </p>
              ) : (
                (followModal === 'followers' ? followerIds : followingListIds).map((uid) => {
                  const member = allProfiles.find((p) => p.uid === uid);
                  if (!member) return null;
                  return (
                    <div key={uid} className="py-2.5 px-2 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setFollowModal(null);
                          onOpenProfile?.(member.uid);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80"
                      >
                        <Avatar src={member.avatarUrl} name={member.name} size="sm" tone={member.accentTone} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0f2744] truncate">{member.name}</p>
                          <p className="text-xs text-[#4b6584] truncate">@{member.handle}</p>
                        </div>
                      </button>
                      {onToggleFollow && (
                        <button
                          type="button"
                          onClick={() => onToggleFollow(member.uid)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-50 hover:bg-sky-100 text-sky-700 shrink-0"
                        >
                          Toggle Follow
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile Post Lightbox Modal */}
      {lightboxPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl">
            <div className="md:col-span-7 bg-[#f4f9ff] flex items-center justify-center max-h-[65vh]">
              {lightboxPost.media[0]?.type === 'video' ? (
                <video src={lightboxPost.media[0].url} controls playsInline className="w-full h-full object-contain" />
              ) : (
                <img
                  src={lightboxPost.media[0]?.url}
                  alt={lightboxPost.caption.slice(0, 60)}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${
                    lightboxPost.filterPreset && lightboxPost.filterPreset !== 'normal'
                      ? `ig-filter-${lightboxPost.filterPreset}`
                      : ''
                  }`}
                />
              )}
            </div>
            <div className="md:col-span-5 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={lightboxPost.authorAvatarUrl} name={lightboxPost.authorName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0f2744] truncate inline-flex items-center gap-1.5">
                        {lightboxPost.authorName}
                        {lightboxPost.pinned && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded-md">
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#4b6584] truncate">@{lightboxPost.authorHandle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxPost(null)}
                    className="p-1.5 rounded-lg hover:bg-sky-50 text-[#4b6584]"
                    aria-label="Close post"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-[#0f2744] leading-relaxed whitespace-pre-wrap">
                  {lightboxPost.caption}
                </p>
              </div>
              <div className="pt-3 border-t border-sky-100 flex items-center justify-between">
                <div className="flex items-center gap-4 text-xs text-[#4b6584]">
                  {!lightboxPost.hideLikeCount && (
                    <span className="inline-flex items-center gap-1 font-medium text-[#0f2744]">
                      <Heart className="w-4 h-4 text-rose-500" /> {lightboxPost.likesCount}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-medium text-[#0f2744]">
                    <MessageCircle className="w-4 h-4 text-sky-500" /> {lightboxPost.commentsCount}
                  </span>
                </div>
                {onShareToDm && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = lightboxPost;
                      setLightboxPost(null);
                      onShareToDm({
                        kind: 'post',
                        id: target.id,
                        title: target.caption.slice(0, 70),
                        imageUrl: target.media[0]?.url,
                        ownerHandle: target.authorHandle,
                      });
                    }}
                    className="btn-sky inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send to DM
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {cardOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0f2744]/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCardOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-gradient-to-br from-[#0f2744] via-[#133b6e] to-[#0284c7] text-white p-6 shadow-2xl space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setCardOpen(false)}
              aria-label="Close business card"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3.5">
              <div className="rounded-full ring-2 ring-white/40">
                <Avatar src={profile.avatarUrl} name={profile.name} size="lg" tone={profile.accentTone} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-sky-200">
                  {profile.entrepreneurRole || profile.category || 'Meridian Member'}
                </p>
                <h3 className="font-display font-bold text-xl truncate inline-flex items-center gap-1.5">
                  {profile.name}
                  {profile.verified && <BadgeCheck className="w-4 h-4 text-sky-300 shrink-0" />}
                </h3>
                <p className="text-xs text-sky-100">@{profile.handle}</p>
              </div>
            </div>
            <p className="text-sm text-white/90 leading-relaxed">{profile.headline || profile.bio}</p>
            {profile.currentProject && (
              <div className="text-xs bg-white/10 rounded-xl px-3.5 py-2.5">
                <span className="text-sky-200 block text-[10px] uppercase tracking-wider font-semibold">Current Venture</span>
                <span className="font-medium">{profile.currentProject}</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-[11px] text-sky-100">
              <span>{[profile.city, profile.country].filter(Boolean).join(', ') || profile.region || 'Global'}</span>
              {profile.industry && <span>· {profile.industry}</span>}
            </div>
            <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2">
              <span className="font-display italic font-bold text-sm tracking-tight text-sky-100">Meridian</span>
              <button
                type="button"
                onClick={() => void handleCopyBusinessCard()}
                className="px-3.5 py-1.5 rounded-lg bg-white text-[#0f2744] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-sky-50"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Story Highlight Viewer Modal */}
      {activeHighlight && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setActiveHighlight(null);
            setConfirmDeleteHighlightId(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl overflow-hidden bg-slate-900 border border-slate-700/80 text-white shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header & Progress Bars */}
            <div className="p-4 space-y-3 bg-gradient-to-b from-slate-950/90 to-slate-900/40">
              <div className="flex gap-1">
                {Array.from({ length: Math.max(1, activeHighlightSlides.length) }).map((_, idx) => (
                  <div key={idx} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className={`h-full bg-sky-400 transition-all ${
                        idx <= highlightSlideIdx ? 'w-full' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={activeHighlight.coverUrl || profile.avatarUrl} name={activeHighlight.title} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{activeHighlight.title}</p>
                    <p className="text-[11px] text-slate-300 truncate">
                      @{profile.handle} · {activeHighlight.storyIds.length} story{activeHighlight.storyIds.length === 1 ? '' : ' entries'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isOwnProfile && (
                    confirmDeleteHighlightId === activeHighlight.id ? (
                      <div className="flex items-center gap-1 bg-rose-950/80 border border-rose-500/40 rounded-lg px-2 py-1">
                        <button
                          type="button"
                          disabled={deletingHighlight}
                          onClick={() => void handleConfirmDeleteHighlight(activeHighlight)}
                          className="text-[11px] font-semibold text-rose-200 hover:text-white"
                        >
                          {deletingHighlight ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteHighlightId(null)}
                          className="text-[11px] text-slate-300 hover:text-white px-1"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteHighlightId(activeHighlight.id)}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 text-slate-200 hover:text-rose-200 transition-colors"
                        aria-label="Delete highlight"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveHighlight(null);
                      setConfirmDeleteHighlightId(null);
                    }}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    aria-label="Close highlight"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Slide Body */}
            {(() => {
              const currentSlide = activeHighlightSlides[highlightSlideIdx] || null;
              const totalSlides = Math.max(1, activeHighlightSlides.length);
              return (
                <div className="relative aspect-[4/5] bg-slate-950 flex items-center justify-center overflow-hidden">
                  {currentSlide ? (
                    currentSlide.mediaType === 'video' && currentSlide.mediaUrl ? (
                      <video
                        src={currentSlide.mediaUrl}
                        controls
                        autoPlay
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    ) : currentSlide.mediaType === 'image' && currentSlide.mediaUrl ? (
                      <img
                        src={currentSlide.mediaUrl}
                        alt={currentSlide.caption || activeHighlight.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex flex-col items-center justify-center p-8 text-center"
                        style={{
                          background: currentSlide.bgGradient || 'linear-gradient(135deg, #0284c7 0%, #0f2744 100%)',
                        }}
                      >
                        <p className="text-lg font-semibold leading-relaxed text-white">
                          {currentSlide.caption || activeHighlight.title}
                        </p>
                      </div>
                    )
                  ) : (
                    <div className="relative w-full h-full flex items-center justify-center">
                      {activeHighlight.coverUrl ? (
                        <img
                          src={activeHighlight.coverUrl}
                          alt={activeHighlight.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-80"
                        />
                      ) : null}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent flex flex-col justify-end p-6">
                        <p className="text-base font-semibold text-white">{activeHighlight.title}</p>
                        <p className="text-xs text-slate-300 mt-1">
                          Highlight archive saved by @{profile.handle}
                        </p>
                      </div>
                    </div>
                  )}

                  {currentSlide && currentSlide.mediaType !== 'text' && currentSlide.caption && (
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-slate-950/85 to-transparent">
                      <p className="text-sm text-white leading-snug">{currentSlide.caption}</p>
                    </div>
                  )}

                  {totalSlides > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setHighlightSlideIdx((i) => Math.max(0, i - 1))}
                        disabled={highlightSlideIdx === 0}
                        aria-label="Previous highlight story"
                        className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/60 text-white hover:bg-slate-900 disabled:opacity-30"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHighlightSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}
                        disabled={highlightSlideIdx >= totalSlides - 1}
                        aria-label="Next highlight story"
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/60 text-white hover:bg-slate-900 disabled:opacity-30"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
