import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  EyeOff,
  Flag,
  FolderKanban,
  FolderPlus,
  GraduationCap,
  Heart,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  MessageSquareOff,
  MoreHorizontal,
  Music,
  Pencil,
  Pin,
  Plus,
  Repeat2,
  Reply,
  Send,
  Sparkles,
  Tag,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppSection,
  AudioTrackId,
  FeedPreferences,
  InstagramFilter,
  PostComment,
  PostMediaItem,
  SavedCollectionRecord,
  SocialPost,
  StoryHighlight,
  StoryRecord,
  UserProfile,
} from '../shared/types';
import { AUDIO_TRACKS, audioEngine, getAudioTrackMeta } from '../lib/audioTracks';
import {
  createSocialPost,
  deletePost,
  editPost,
  generateAiCaptionDraft,
  hidePost,
  incrementPostShare,
  loadHiddenPostIds,
  loadPostComments,
  loadUserPostStates,
  loadUserRepostIds,
  postCommentOnPost,
  replyToPostComment,
  togglePostLike,
  togglePostPin,
  togglePostRepost,
  togglePostSave,
  updatePostPreferences,
  uploadMediaBinary,
  voteOnPostPoll,
} from '../lib/dataService';
import {
  checkContentModeration,
  extractHashtags,
  extractMentions,
  formatRelativeTime,
} from '../lib/moderation';
import { StoriesBar } from './StoriesBar';
import { Avatar } from './Media';
import type { ShareDmTarget } from '../App';

interface FeedViewProps {
  posts: SocialPost[];
  stories: StoryRecord[];
  profiles: UserProfile[];
  currentUser: UserProfile | null;
  followingIds: string[];
  restrictedIds: string[];
  blockedIds: string[];
  closeFriendIds?: string[];
  savedCollections?: SavedCollectionRecord[];
  initialLikedPostIds?: string[];
  initialRepostedPostIds?: string[];
  composerDraftCaption?: string;
  feedPreferences?: FeedPreferences;
  createPostSignal?: number;
  createStorySignal?: number;
  onRequireAuth: () => void;
  onPostCreated: (post: SocialPost) => void;
  onPostUpdated: (postId: string, patch: Partial<SocialPost>) => void;
  onStoryCreated: (story: StoryRecord) => void;
  onHighlightCreated?: (highlight: StoryHighlight) => void;
  onStoryPollVote?: (storyId: string, choice: 'A' | 'B') => void;
  onReplyToStory: (story: StoryRecord, text: string) => Promise<void>;
  onFollowToggle: (targetUid: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onOpenSection?: (section: AppSection) => void;
  onShareToDm?: (target: ShareDmTarget) => void;
  onSaveToCollection?: (
    post: SocialPost,
    collectionId: string | null,
    collectionName: string
  ) => Promise<void>;
  onMentionNotify: (handle: string, contextLabel: string) => void;
  onReportPost: (post: SocialPost) => void;
  onNotify: (msg: string) => void;
}

const FILTER_PRESETS: Array<{ id: InstagramFilter; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'clarendon', label: 'Clarendon' },
  { id: 'juno', label: 'Juno' },
  { id: 'lark', label: 'Lark' },
  { id: 'moon', label: 'Moon' },
  { id: 'valencia', label: 'Valencia' },
  { id: 'skyline', label: 'Skyline' },
];

const QUICK_COMMENT_EMOJIS = ['❤️', '🙌', '🔥', '👏', '🚀'];

export function FeedView({
  posts,
  stories,
  profiles,
  currentUser,
  followingIds,
  restrictedIds,
  blockedIds,
  closeFriendIds = [],
  savedCollections = [],
  initialLikedPostIds = [],
  initialRepostedPostIds = [],
  composerDraftCaption = '',
  feedPreferences,
  createPostSignal = 0,
  createStorySignal = 0,
  onRequireAuth,
  onPostCreated,
  onPostUpdated,
  onStoryCreated,
  onHighlightCreated,
  onStoryPollVote,
  onReplyToStory,
  onFollowToggle,
  onOpenProfile,
  onOpenHashtag,
  onOpenSection,
  onShareToDm,
  onSaveToCollection,
  onMentionNotify,
  onReportPost,
  onNotify,
}: FeedViewProps) {
  const [feedTab, setFeedTab] = useState<'foryou' | 'following'>('foryou');
  const [formatFilter, setFormatFilter] = useState<'all' | 'image' | 'carousel' | 'video' | 'poll'>('all');
  const [visibleCount, setVisibleCount] = useState(5);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [repostedIds, setRepostedIds] = useState<Set<string>>(new Set());
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});
  const [activeAudioPostId, setActiveAudioPostId] = useState<string | null>(null);
  const [commentsOpenId, setCommentsOpenId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [inlineCommentDrafts, setInlineCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [heartBurstPostId, setHeartBurstPostId] = useState<string | null>(null);
  const [expandedCaptions, setExpandedCaptions] = useState<Set<string>>(new Set());
  const [visibleTagsPostIds, setVisibleTagsPostIds] = useState<Set<string>>(new Set());
  const [postMenuTarget, setPostMenuTarget] = useState<SocialPost | null>(null);
  const [collectionPickerPost, setCollectionPickerPost] = useState<SocialPost | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(new Set());
  const [deletedPostIds, setDeletedPostIds] = useState<Set<string>>(new Set());
  const [pendingLikeIds, setPendingLikeIds] = useState<Set<string>>(new Set());
  const [replyingToComment, setReplyingToComment] = useState<{ postId: string; comment: PostComment } | null>(null);
  const [editingPost, setEditingPost] = useState<SocialPost | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftCaption, setDraftCaption] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftCoAuthor, setDraftCoAuthor] = useState('');
  const [draftTrack, setDraftTrack] = useState<AudioTrackId>('none');
  const [draftFilter, setDraftFilter] = useState<InstagramFilter>('normal');
  const [draftAspect, setDraftAspect] = useState<'square' | 'portrait' | 'landscape'>('portrait');
  const [draftTagsText, setDraftTagsText] = useState('');
  const [draftHideLikes, setDraftHideLikes] = useState(false);
  const [draftDisableComments, setDraftDisableComments] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [draftScheduleAt, setDraftScheduleAt] = useState('');
  const [draftPollQuestion, setDraftPollQuestion] = useState('');
  const [draftPollOptA, setDraftPollOptA] = useState('');
  const [draftPollOptB, setDraftPollOptB] = useState('');
  const [draftFiles, setDraftFiles] = useState<Array<{ file: File; preview: string; type: 'image' | 'video' }>>([]);
  const [publishing, setPublishing] = useState(false);
  const [aiHelperOpen, setAiHelperOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState('Visionary & Concise');
  const [aiBusy, setAiBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (createPostSignal > 0) {
      if (currentUser) {
        if (composerDraftCaption) setDraftCaption(composerDraftCaption);
        setComposerOpen(true);
      } else {
        onRequireAuth();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createPostSignal]);

  useEffect(() => {
    if (!currentUser) {
      setLikedIds(new Set());
      setSavedIds(new Set());
      setRepostedIds(new Set());
      setHiddenPostIds(new Set());
      return;
    }
    if (initialLikedPostIds.length > 0) {
      setLikedIds((prev) => new Set([...Array.from(prev), ...initialLikedPostIds]));
    }
    if (initialRepostedPostIds.length > 0) {
      setRepostedIds((prev) => new Set([...Array.from(prev), ...initialRepostedPostIds]));
    }
    void loadUserPostStates(posts.map((p) => p.id), currentUser.uid)
      .then((res) => {
        const nextLiked = res?.liked instanceof Set ? new Set(res.liked) : new Set<string>();
        for (const id of initialLikedPostIds) nextLiked.add(id);
        setLikedIds(nextLiked);
        setSavedIds(res?.saved instanceof Set ? res.saved : new Set());
      })
      .catch(() => {});
    void loadUserRepostIds(currentUser.uid)
      .then((ids) => setRepostedIds(new Set([...ids, ...initialRepostedPostIds])))
      .catch(() => {});
    void loadHiddenPostIds(currentUser.uid)
      .then((ids) => setHiddenPostIds(new Set(ids)))
      .catch(() => {});
  }, [currentUser, posts.length, initialLikedPostIds, initialRepostedPostIds]);

  // Stop ambient soundtrack when leaving feed
  useEffect(() => () => audioEngine.stop(), []);

  // Personalized algorithmic ranking
  const rankedPosts = useMemo(() => {
    const blockedSet = new Set(blockedIds);
    const restrictedSet = new Set(restrictedIds);
    const followingSet = new Set(followingIds);
    const profileMap = new Map(profiles.map((p) => [p.uid, p]));
    const prefTopics = (feedPreferences?.topics || []).map((t) => t.toLowerCase()).filter(Boolean);
    const prefRoles = (feedPreferences?.preferredRoles || []).map((r) => r.toLowerCase()).filter(Boolean);
    const userKeywords = new Set(
      [
        ...(currentUser?.interests || []),
        ...(currentUser?.skills || []),
        currentUser?.industry || '',
        ...prefTopics,
      ]
        .join(' ')
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 2)
    );

    const visible = posts.filter(
      (p) =>
        (p.status || 'published') === 'published' &&
        !hiddenPostIds.has(p.id) &&
        !deletedPostIds.has(p.id) &&
        !blockedSet.has(p.ownerId) &&
        !restrictedSet.has(p.ownerId)
    );
    const base = (
      feedTab === 'following'
        ? visible.filter((p) => followingSet.has(p.ownerId) || p.ownerId === currentUser?.uid)
        : visible
    ).filter((p) => {
      if (formatFilter === 'all') return true;
      if (formatFilter === 'poll') return Boolean(p.pollQuestion && p.pollOptions && p.pollOptions.length >= 2);
      return p.postKind === formatFilter;
    });

    const scorePost = (p: SocialPost) => {
      const ageHours = Math.max(1, (Date.now() - p.createdAtMs) / 3600_000);
      const engagement =
        p.likesCount * 2 +
        p.commentsCount * 3.5 +
        p.savesCount * 4 +
        p.sharesCount * 2.5 +
        (p.repostsCount || 0) * 4.5;
      let affinity = followingSet.has(p.ownerId) ? 55 : 0;
      const captionWords = `${p.caption} ${p.hashtags.join(' ')}`.toLowerCase();
      for (const kw of userKeywords) {
        if (captionWords.includes(kw)) affinity += 12;
      }
      const author = profileMap.get(p.ownerId);
      if (author?.entrepreneurRole && prefRoles.includes(author.entrepreneurRole.toLowerCase())) {
        affinity += 22;
      }
      if (p.postKind === 'carousel') affinity += 8;
      return (engagement + affinity) / Math.pow(ageHours + 2, 0.55);
    };

    return [...base].sort((a, b) => scorePost(b) - scorePost(a));
  }, [
    posts,
    profiles,
    feedTab,
    formatFilter,
    followingIds,
    restrictedIds,
    blockedIds,
    hiddenPostIds,
    deletedPostIds,
    feedPreferences,
    currentUser,
  ]);

  const displayedPosts = rankedPosts.slice(0, visibleCount);

  // Infinite scroll sentinel
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && visibleCount < rankedPosts.length) {
          setVisibleCount((prev) => Math.min(rankedPosts.length, prev + 4));
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleCount, rankedPosts.length]);

  const handleToggleLike = async (post: SocialPost) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (pendingLikeIds.has(post.id)) return;
    setPendingLikeIds((prev) => new Set([...Array.from(prev), post.id]));
    const isLiked = likedIds.has(post.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    onPostUpdated(post.id, { likesCount: Math.max(0, post.likesCount + (isLiked ? -1 : 1)) });
    try {
      await togglePostLike(post.id, currentUser.uid, isLiked);
    } catch {
      onNotify('Could not update like.');
    } finally {
      setPendingLikeIds((prev) => {
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
    }
  };

  const handleToggleSave = async (post: SocialPost) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const isSaved = savedIds.has(post.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    onPostUpdated(post.id, { savesCount: Math.max(0, post.savesCount + (isSaved ? -1 : 1)) });
    try {
      await togglePostSave(post.id, currentUser.uid, isSaved);
      onNotify(isSaved ? 'Removed from saved posts.' : 'Saved to your collection.');
    } catch {
      onNotify('Could not update save.');
    }
  };

  const handleToggleRepost = async (post: SocialPost) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const isReposted = repostedIds.has(post.id);
    setRepostedIds((prev) => {
      const next = new Set(prev);
      if (isReposted) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    const optimisticCount = Math.max(0, (post.repostsCount || 0) + (isReposted ? -1 : 1));
    onPostUpdated(post.id, { repostsCount: optimisticCount });
    try {
      const res = await togglePostRepost(post.id, currentUser.uid, isReposted);
      onPostUpdated(post.id, { repostsCount: res.repostsCount });
      onNotify(res.reposted ? 'Reposted to your network.' : 'Repost removed.');
    } catch {
      onNotify('Could not update repost.');
    }
  };

  const handleShare = async (post: SocialPost) => {
    const shareText = `${post.authorName} on Meridian: "${post.caption.slice(0, 120)}"`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} — ${window.location.origin}`);
      }
      await incrementPostShare(post.id);
      onPostUpdated(post.id, { sharesCount: post.sharesCount + 1 });
      onNotify('Post link copied to clipboard.');
    } catch {
      onNotify('Ready to share post.');
    }
  };

  const handleOpenComments = async (post: SocialPost) => {
    if (commentsOpenId === post.id) {
      setCommentsOpenId(null);
      return;
    }
    setCommentsOpenId(post.id);
    if (!commentsByPost[post.id]) {
      const loaded = await loadPostComments(post.id);
      setCommentsByPost((prev) => ({ ...prev, [post.id]: loaded }));
    }
  };

  const handleSubmitComment = async (post: SocialPost, textOverride?: string) => {
    const text = (textOverride ?? inlineCommentDrafts[post.id] ?? '').trim();
    if (!text) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSubmittingCommentId(post.id);
    try {
      const mod = await checkContentModeration(text, 'comment');
      if (!mod.allowed) {
        onNotify(mod.reasons[0] || 'Comment blocked by spam protection.');
        setSubmittingCommentId(null);
        return;
      }
      const activeReply = replyingToComment?.postId === post.id ? replyingToComment.comment : null;
      const created = activeReply
        ? await replyToPostComment(post.id, activeReply.id, currentUser, text)
        : await postCommentOnPost(post.id, currentUser, text);
      if (activeReply) setReplyingToComment(null);
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] || []), created],
      }));
      onPostUpdated(post.id, { commentsCount: post.commentsCount + 1 });
      const mentions = extractMentions(text);
      mentions.forEach((handle) => onMentionNotify(handle, `mentioned you in a comment`));
      setInlineCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
      if (commentsOpenId !== post.id) setCommentsOpenId(post.id);
    } catch {
      onNotify('Could not post comment.');
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const triggerDoubleTapLike = (post: SocialPost) => {
    setHeartBurstPostId(post.id);
    window.setTimeout(() => {
      setHeartBurstPostId((prev) => (prev === post.id ? null : prev));
    }, 820);
    if (!likedIds.has(post.id)) {
      void handleToggleLike(post);
    }
  };

  const togglePostMusic = (post: SocialPost) => {
    if (!post.musicTrackId || post.musicTrackId === 'none') return;
    if (activeAudioPostId === post.id) {
      audioEngine.stop();
      setActiveAudioPostId(null);
    } else {
      audioEngine.play(post.musicTrackId, 0.35);
      setActiveAudioPostId(post.id);
    }
  };

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = Math.max(0, 10 - draftFiles.length);
    const additions = files.slice(0, remaining).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      type: (file.type.startsWith('video/') ? 'video' : 'image') as 'image' | 'video',
    }));
    setDraftFiles((prev) => [...prev, ...additions]);
    e.target.value = '';
  };

  const handleRemoveDraftFile = (idx: number) => {
    setDraftFiles((prev) => {
      const copy = [...prev];
      const removed = copy.splice(idx, 1)[0];
      if (removed) URL.revokeObjectURL(removed.preview);
      return copy;
    });
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const hasPollInput = Boolean(draftPollQuestion.trim() && draftPollOptA.trim() && draftPollOptB.trim());
    if (draftFiles.length === 0 && !hasPollInput) {
      onNotify('Add at least one photo/video or complete a poll.');
      return;
    }
    setPublishing(true);
    try {
      const mod = await checkContentModeration(draftCaption, 'post');
      if (!mod.allowed) {
        onNotify(mod.reasons[0] || 'Post flagged by spam & safety protection.');
        setPublishing(false);
        return;
      }
      const mediaItems: PostMediaItem[] = [];
      for (const item of draftFiles) {
        const uploaded = await uploadMediaBinary(item.file);
        mediaItems.push({
          url: uploaded.mediaUrl,
          type: uploaded.mediaType === 'video' ? 'video' : 'image',
          alt: draftCaption.slice(0, 100),
        });
      }
      const hashtags = extractHashtags(draftCaption);
      const mentions = Array.from(
        new Set([...extractMentions(draftCaption), ...extractMentions(draftTagsText)])
      );
      const taggedUids = profiles
        .filter((pr) => mentions.includes(pr.handle.toLowerCase()))
        .map((pr) => pr.uid);
      const trackMeta = getAudioTrackMeta(draftTrack);
      const hasPoll = Boolean(draftPollQuestion.trim() && draftPollOptA.trim() && draftPollOptB.trim());
      const scheduledMs =
        draftStatus === 'scheduled' && draftScheduleAt ? new Date(draftScheduleAt).getTime() : undefined;
      const created = await createSocialPost(currentUser, {
        caption: draftCaption.trim(),
        media: mediaItems,
        postKind: mediaItems.length > 1 ? 'carousel' : mediaItems[0]?.type || 'image',
        hashtags,
        mentions,
        taggedUids,
        coAuthorHandle: draftCoAuthor.replace(/^@/, '').trim() || undefined,
        location: draftLocation.trim(),
        musicTrackId: draftTrack,
        musicTitle: draftTrack !== 'none' ? `${trackMeta.title} · ${trackMeta.artist}` : '',
        filterPreset: draftFilter,
        aspectRatio: draftAspect,
        hideLikeCount: draftHideLikes,
        commentsDisabled: draftDisableComments,
        visibility: 'public',
        status: draftStatus,
        scheduledForMs: scheduledMs && scheduledMs > Date.now() ? scheduledMs : undefined,
        pollQuestion: hasPoll ? draftPollQuestion.trim() : undefined,
        pollOptions: hasPoll
          ? [
              { id: 'opt-1', label: draftPollOptA.trim(), votes: 0 },
              { id: 'opt-2', label: draftPollOptB.trim(), votes: 0 },
            ]
          : undefined,
      });
      if ((created.status || 'published') === 'published') onPostCreated(created);
      mentions.forEach((h) => onMentionNotify(h, `tagged you in a new post`));
      draftFiles.forEach((f) => URL.revokeObjectURL(f.preview));
      setDraftFiles([]);
      setDraftCaption('');
      setDraftLocation('');
      setDraftCoAuthor('');
      setDraftTrack('none');
      setDraftFilter('normal');
      setDraftAspect('portrait');
      setDraftTagsText('');
      setDraftHideLikes(false);
      setDraftDisableComments(false);
      setDraftStatus('published');
      setDraftScheduleAt('');
      setDraftPollQuestion('');
      setDraftPollOptA('');
      setDraftPollOptB('');
      setComposerOpen(false);
      onNotify(
        draftStatus === 'draft'
          ? 'Saved to drafts in Creator Studio.'
          : draftStatus === 'scheduled'
          ? 'Post scheduled! Manage it in Creator Studio.'
          : 'Post published to your feed!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setPublishing(false);
    }
  };

  const renderRichCaption = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9_]+)/g);
    return parts.map((part, i) => {
      if (part.startsWith('#') && part.length > 1) {
        return (
          <button
            key={i}
            type="button"
            onClick={() => onOpenHashtag(part.slice(1).toLowerCase())}
            className="text-sky-600 hover:underline font-medium"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 1) {
        const targetHandle = part.slice(1).toLowerCase();
        const found = profiles.find((p) => p.handle.toLowerCase() === targetHandle);
        return (
          <button
            key={i}
            type="button"
            onClick={() => found && onOpenProfile(found.uid)}
            className="text-sky-600 hover:underline font-medium"
          >
            {part}
          </button>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  const activeStoryOwnerIds = useMemo(() => {
    const now = Date.now();
    return new Set(stories.filter((s) => s.expiresAtMs > now).map((s) => s.ownerId));
  }, [stories]);

  const suggestedCreators = useMemo(() => {
    const followingSet = new Set(followingIds);
    return profiles
      .filter((p) => p.uid !== currentUser?.uid && !followingSet.has(p.uid) && !blockedIds.includes(p.uid))
      .slice(0, 5);
  }, [profiles, followingIds, currentUser, blockedIds]);

  return (
    <div className="max-w-[960px] mx-auto pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Instagram Feed Column */}
        <div className="lg:col-span-8 max-w-[540px] w-full mx-auto">
          {/* Header Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-1 bg-sky-50 dark:bg-[#14233a] border border-sky-200 dark:border-[#274169] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setFeedTab('foryou')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  feedTab === 'foryou'
                    ? 'bg-white dark:bg-[#1d3150] text-sky-700 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                For You
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('following')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  feedTab === 'following'
                    ? 'bg-white dark:bg-[#1d3150] text-sky-700 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Following
              </button>
            </div>

            <button
              type="button"
              onClick={() => (currentUser ? setComposerOpen(true) : onRequireAuth())}
              className="btn-sky px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Create Post
            </button>
          </div>

          {/* Format Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-4">
            {([
              { id: 'all', label: 'All Updates' },
              { id: 'image', label: 'Photos' },
              { id: 'carousel', label: 'Carousels' },
              { id: 'video', label: 'Videos' },
              { id: 'poll', label: 'Polls' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFormatFilter(item.id);
                  setVisibleCount(5);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  formatFilter === item.id
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white dark:bg-[#122036] border-sky-200 dark:border-[#274169] text-slate-600 dark:text-slate-300 hover:bg-sky-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* 24-hour disappearing Stories */}
          <StoriesBar
            stories={stories}
            currentUser={currentUser}
            createSignal={createStorySignal}
            onRequireAuth={onRequireAuth}
            onStoryCreated={onStoryCreated}
            onHighlightCreated={onHighlightCreated}
            onStoryPollVote={onStoryPollVote}
            onReplyToStory={onReplyToStory}
            onOpenProfile={onOpenProfile}
            onNotify={onNotify}
          />

          {/* Posts Feed */}
          {displayedPosts.length === 0 ? (
            <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-white">
                {feedTab === 'following' ? 'Follow creators to fill this feed' : 'No posts yet'}
              </p>
              <p className="text-xs text-slate-500">
                Switch to For You or share the first photo, video, or carousel update.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {displayedPosts.map((post) => {
                const slideIdx = carouselIdx[post.id] || 0;
                const currentMedia = post.media[slideIdx] || post.media[0];
                const isLiked = likedIds?.has(post.id) ?? false;
                const isSaved = savedIds?.has(post.id) ?? false;
                const isReposted = repostedIds?.has(post.id) ?? false;
                const isFollowing = followingIds.includes(post.ownerId);
                const isPlayingAudio = activeAudioPostId === post.id;
                const postComments = commentsByPost[post.id] || [];
                const hasStoryRing = activeStoryOwnerIds?.has(post.ownerId) ?? false;
                const isExpanded = expandedCaptions?.has(post.id) ?? false;
                const showTags = visibleTagsPostIds?.has(post.id) ?? false;
                const aspectCls =
                  post.aspectRatio === 'square'
                    ? 'aspect-square'
                    : post.aspectRatio === 'landscape'
                    ? 'aspect-[4/3]'
                    : 'aspect-[4/5]';
                const filterCls = `ig-filter-${post.filterPreset || 'normal'}`;
                const tagHandles = Array.from(
                  new Set([
                    ...post.mentions,
                    ...profiles.filter((p) => post.taggedUids.includes(p.uid)).map((p) => p.handle),
                  ])
                );

                return (
                  <article key={post.id} className="surface-sky-card rounded-3xl overflow-hidden">
                    {/* Post Author Header */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(post.ownerId)}
                        className="flex items-center gap-3 text-left min-w-0"
                      >
                        <div className={hasStoryRing ? 'ig-ring p-[2px] rounded-full shrink-0' : 'shrink-0'}>
                          <div className={hasStoryRing ? 'p-[1.5px] rounded-full bg-white dark:bg-[#122036]' : ''}>
                            {post.authorAvatarUrl ? (
                              <img
                                src={post.authorAvatarUrl}
                                alt={post.authorName}
                                className="h-9 w-9 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-sky-100 text-sky-700 font-semibold flex items-center justify-center text-xs shrink-0">
                                {post.authorName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {post.authorHandle}
                            </span>
                            {post.authorVerified && (
                              <BadgeCheck className="h-4 w-4 text-sky-500 shrink-0" />
                            )}
                            <span className="text-xs text-slate-400">
                              · {formatRelativeTime(post.createdAtMs)}
                            </span>
                          </div>
                          {post.location ? (
                            <p className="text-[11px] text-slate-500 truncate flex items-center gap-0.5">
                              <MapPin className="h-2.5 w-2.5 text-sky-500" />
                              {post.location}
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-500 truncate">{post.authorHeadline}</p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {currentUser?.uid !== post.ownerId && !isFollowing && (
                          <button
                            type="button"
                            onClick={() => onFollowToggle(post.ownerId)}
                            className="text-xs font-bold text-sky-600 hover:text-sky-700 px-2 py-1 rounded-lg hover:bg-sky-50 transition-colors"
                          >
                            Follow
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPostMenuTarget(post)}
                          aria-label="Post options"
                          className="p-1.5 rounded-full text-slate-500 hover:text-slate-900 hover:bg-sky-50"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                      </div>
                    </div>

                    {/* Media Stage (Aspect Ratio + Filter + Double-Tap Heart + Carousel + Tags) */}
                    <div className={`relative bg-slate-100 dark:bg-slate-900 ${aspectCls} overflow-hidden`}>
                      {currentMedia?.type === 'video' ? (
                        <video
                          src={currentMedia.url}
                          controls
                          playsInline
                          className={`w-full h-full object-cover ${filterCls}`}
                        />
                      ) : (
                        <img
                          src={currentMedia?.url}
                          alt={currentMedia?.alt || post.caption.slice(0, 80)}
                          className={`w-full h-full object-cover select-none cursor-pointer ${filterCls}`}
                          onDoubleClick={() => triggerDoubleTapLike(post)}
                        />
                      )}

                      {/* Double-tap floating heart burst */}
                      {heartBurstPostId === post.id && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                          <Heart className="h-24 w-24 text-white fill-white drop-shadow-[0_8px_24px_rgba(244,63,94,0.65)] animate-ig-heart-burst" />
                        </div>
                      )}

                      {/* Tagged people overlay */}
                      {showTags && tagHandles.length > 0 && (
                        <div className="absolute inset-x-4 bottom-12 z-20 flex flex-wrap gap-1.5 justify-center">
                          {tagHandles.map((handle) => {
                            const target = profiles.find((p) => p.handle.toLowerCase() === handle.toLowerCase());
                            return (
                              <button
                                key={handle}
                                type="button"
                                onClick={() => target && onOpenProfile(target.uid)}
                                className="px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-semibold backdrop-blur-sm hover:bg-slate-900"
                              >
                                @{handle}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {post.media.length > 1 && (
                        <>
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/65 text-white text-[11px] font-semibold flex items-center gap-1 backdrop-blur-sm">
                            <Layers className="h-3 w-3" />
                            {slideIdx + 1}/{post.media.length}
                          </span>
                          {slideIdx > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselIdx((prev) => ({ ...prev, [post.id]: slideIdx - 1 }))
                              }
                              aria-label="Previous slide"
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/85 text-slate-800 flex items-center justify-center shadow hover:bg-white"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                          )}
                          {slideIdx < post.media.length - 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselIdx((prev) => ({ ...prev, [post.id]: slideIdx + 1 }))
                              }
                              aria-label="Next slide"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/85 text-slate-800 flex items-center justify-center shadow hover:bg-white"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          )}
                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                            {post.media.map((_, i) => (
                              <button
                                key={i}
                                type="button"
                                aria-label={`Slide ${i + 1}`}
                                onClick={() => setCarouselIdx((prev) => ({ ...prev, [post.id]: i }))}
                                className={`h-1.5 rounded-full transition-all ${
                                  i === slideIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/55'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}

                      {/* Bottom-left badges: Tags + Music */}
                      <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                        {tagHandles.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleTagsPostIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(post.id)) next.delete(post.id);
                                else next.add(post.id);
                                return next;
                              })
                            }
                            title="Tagged people"
                            className="h-7 w-7 rounded-full bg-slate-900/65 text-white flex items-center justify-center backdrop-blur-sm hover:bg-slate-900/85"
                          >
                            <UserIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {post.musicTrackId && post.musicTrackId !== 'none' && (
                          <button
                            type="button"
                            onClick={() => togglePostMusic(post)}
                            className="px-2.5 py-1 rounded-full bg-slate-900/65 text-white text-[11px] font-medium flex items-center gap-1.5 backdrop-blur-sm hover:bg-slate-900/80"
                          >
                            <Music className="h-3 w-3 text-sky-300" />
                            <span className="max-w-[140px] truncate">
                              {post.musicTitle || getAudioTrackMeta(post.musicTrackId).title}
                            </span>
                            {isPlayingAudio ? (
                              <Volume2 className="h-3.5 w-3.5 text-sky-300" />
                            ) : (
                              <VolumeX className="h-3.5 w-3.5 text-white/75" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Instagram Action Bar */}
                    <div className="px-4 pt-3 pb-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => void handleToggleLike(post)}
                            aria-label="Like"
                            className={`transition-transform active:scale-125 ${
                              isLiked ? 'text-rose-500' : 'text-slate-800 dark:text-slate-200 hover:text-rose-500'
                            }`}
                          >
                            <Heart className={`h-6 w-6 ${isLiked ? 'fill-rose-500' : ''}`} />
                          </button>
                          {!post.commentsDisabled && (
                            <button
                              type="button"
                              onClick={() => void handleOpenComments(post)}
                              aria-label="Comment"
                              className="text-slate-800 dark:text-slate-200 hover:text-sky-600 transition-colors"
                            >
                              <MessageCircle className="h-6 w-6" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleRepost(post)}
                            aria-label="Repost"
                            title="Repost to network"
                            className={`transition-colors flex items-center gap-1 ${
                              isReposted
                                ? 'text-emerald-600'
                                : 'text-slate-800 dark:text-slate-200 hover:text-emerald-600'
                            }`}
                          >
                            <Repeat2 className="h-5 w-5" />
                            {(post.repostsCount || 0) > 0 && (
                              <span className="text-xs font-semibold tabular-nums">
                                {post.repostsCount}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onShareToDm
                                ? onShareToDm({
                                    kind: 'post',
                                    id: post.id,
                                    title: post.caption.slice(0, 80) || `${post.authorName}'s post`,
                                    imageUrl: post.media[0]?.url,
                                    ownerHandle: post.authorHandle,
                                  })
                                : void handleShare(post)
                            }
                            aria-label="Share to Direct"
                            className="text-slate-800 dark:text-slate-200 hover:text-sky-600 transition-colors"
                          >
                            <Send className="h-6 w-6" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {onSaveToCollection && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser) {
                                  onRequireAuth();
                                  return;
                                }
                                setCollectionPickerPost(post);
                              }}
                              title="Save to Collection"
                              className="text-slate-500 hover:text-sky-600 p-1 rounded-lg hover:bg-sky-50"
                            >
                              <FolderPlus className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleSave(post)}
                            className={`transition-colors ${
                              isSaved ? 'text-sky-600' : 'text-slate-800 dark:text-slate-200 hover:text-sky-600'
                            }`}
                            aria-label="Save post"
                          >
                            <Bookmark className={`h-6 w-6 ${isSaved ? 'fill-sky-600' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Like & Repost Counter */}
                      <div className="flex items-center gap-3 text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        <span>
                          {post.hideLikeCount
                            ? 'Liked by builders on Meridian'
                            : `${post.likesCount.toLocaleString()} ${post.likesCount === 1 ? 'like' : 'likes'}`}
                        </span>
                        {(post.repostsCount || 0) > 0 && (
                          <span className="font-medium text-slate-500">
                            · {(post.repostsCount || 0).toLocaleString()} {post.repostsCount === 1 ? 'repost' : 'reposts'}
                          </span>
                        )}
                      </div>

                      {/* Caption with ...more truncation */}
                      <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(post.ownerId)}
                          className="font-bold text-slate-900 dark:text-white mr-1.5 hover:underline"
                        >
                          {post.authorHandle}
                        </button>
                        {post.coAuthorHandle && (
                          <span className="text-xs text-sky-600 font-medium mr-1.5">
                            with @{post.coAuthorHandle}
                          </span>
                        )}
                        {post.caption.length > 140 && !isExpanded ? (
                          <>
                            {renderRichCaption(`${post.caption.slice(0, 140)}…`)}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCaptions((prev) => new Set([...Array.from(prev), post.id]))
                              }
                              className="ml-1 text-xs font-semibold text-slate-400 hover:text-slate-600"
                            >
                              more
                            </button>
                          </>
                        ) : (
                          renderRichCaption(post.caption)
                        )}
                      </div>

                      {/* Interactive Post Poll */}
                      {post.pollQuestion && post.pollOptions && post.pollOptions.length >= 2 && (
                        <div className="rounded-xl border border-sky-100 bg-sky-50/50 dark:bg-[#172844] dark:border-[#274169] p-3 space-y-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{post.pollQuestion}</p>
                          {(() => {
                            const totalVotes = post.pollOptions.reduce((sum, o) => sum + o.votes, 0);
                            return post.pollOptions.map((opt) => {
                              const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={async () => {
                                    if (!currentUser) {
                                      onRequireAuth();
                                      return;
                                    }
                                    const updated = await voteOnPostPoll(post.id, currentUser.uid, opt.id);
                                    if (updated) onPostUpdated(post.id, { pollOptions: updated.pollOptions });
                                  }}
                                  className="relative w-full overflow-hidden rounded-lg border border-sky-200 dark:border-[#2d4a77] bg-white dark:bg-[#122036] px-3 py-2 text-xs font-medium text-left flex items-center justify-between hover:border-sky-400"
                                >
                                  <span
                                    className="absolute inset-y-0 left-0 bg-sky-100 dark:bg-sky-500/20 transition-all duration-300"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <span className="relative z-10 text-slate-800 dark:text-slate-100">{opt.label}</span>
                                  <span className="relative z-10 text-[11px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                                    {pct}%
                                  </span>
                                </button>
                              );
                            });
                          })()}
                        </div>
                      )}

                      {/* View all comments link */}
                      {!post.commentsDisabled && post.commentsCount > 0 && commentsOpenId !== post.id && (
                        <button
                          type="button"
                          onClick={() => void handleOpenComments(post)}
                          className="text-xs font-medium text-slate-500 hover:text-slate-700 block"
                        >
                          View all {post.commentsCount} comments
                        </button>
                      )}

                      {/* Expanded Comments Drawer */}
                      {!post.commentsDisabled && commentsOpenId === post.id && (
                        <div className="pt-2 border-t border-sky-100 dark:border-[#213758] space-y-2">
                          {postComments.length === 0 ? (
                            <p className="text-xs text-slate-400">Be the first to share your thoughts.</p>
                          ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {postComments
                                .filter((c) => !c.parentCommentId)
                                .map((c) => {
                                  const replies = postComments.filter((r) => r.parentCommentId === c.id);
                                  return (
                                    <div key={c.id} className="space-y-1">
                                      <div className="text-xs text-slate-700 dark:text-slate-300 flex items-start justify-between gap-2">
                                        <div>
                                          <span className="font-semibold text-slate-900 dark:text-white mr-1.5">
                                            {c.authorName}
                                          </span>
                                          <span>{renderRichCaption(c.text)}</span>
                                          <button
                                            type="button"
                                            onClick={() => setReplyingToComment({ postId: post.id, comment: c })}
                                            className="ml-2 text-[10px] font-semibold text-sky-600 hover:underline inline-flex items-center gap-0.5"
                                          >
                                            <Reply className="h-2.5 w-2.5" /> Reply
                                          </button>
                                        </div>
                                        <span className="text-[10px] text-slate-400 shrink-0">
                                          {formatRelativeTime(c.createdAtMs)}
                                        </span>
                                      </div>
                                      {replies.length > 0 && (
                                        <div className="pl-4 border-l-2 border-sky-100 dark:border-[#274169] space-y-1">
                                          {replies.map((r) => (
                                            <div key={r.id} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start justify-between gap-2">
                                              <div>
                                                <span className="font-semibold text-slate-900 dark:text-white mr-1">
                                                  {r.authorName}
                                                </span>
                                                <span>{renderRichCaption(r.text)}</span>
                                              </div>
                                              <span className="text-[10px] text-slate-400 shrink-0">
                                                {formatRelativeTime(r.createdAtMs)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 pt-0.5">
                            {QUICK_COMMENT_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() =>
                                  setInlineCommentDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: `${prev[post.id] || ''}${em}`,
                                  }))
                                }
                                className="text-sm hover:scale-125 transition-transform px-1"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Inline "Add a comment..." Row (Always visible unless disabled) */}
                      {post.commentsDisabled ? (
                        <p className="text-[11px] text-slate-400">Comments are turned off for this post.</p>
                      ) : (
                        <div className="space-y-1 pt-1 border-t border-sky-100/60 dark:border-[#213758]">
                          {replyingToComment?.postId === post.id && (
                            <div className="flex items-center justify-between text-[11px] text-sky-600 bg-sky-50/70 px-2.5 py-1 rounded-lg">
                              <span>Replying to {replyingToComment.comment.authorName}</span>
                              <button type="button" onClick={() => setReplyingToComment(null)} className="font-semibold">
                                Cancel
                              </button>
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <input
                              value={inlineCommentDrafts[post.id] || ''}
                              onChange={(e) =>
                                setInlineCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleSubmitComment(post);
                                }
                              }}
                              placeholder={
                                replyingToComment?.postId === post.id
                                  ? `Reply to ${replyingToComment.comment.authorName}…`
                                  : 'Add a comment…'
                              }
                              className="flex-1 bg-transparent py-1 text-xs outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                            />
                            {(inlineCommentDrafts[post.id] || '').trim() && (
                              <button
                                type="button"
                                disabled={submittingCommentId === post.id}
                                onClick={() => void handleSubmitComment(post)}
                                className="text-xs font-bold text-sky-600 hover:text-sky-700 disabled:opacity-50"
                              >
                                Post
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Infinite Scroll Sentinel */}
          <div ref={sentinelRef} className="h-10 flex items-center justify-center mt-4">
            {visibleCount < rankedPosts.length && (
              <span className="text-xs text-slate-400">Loading more posts...</span>
            )}
          </div>
        </div>

        {/* Sticky Instagram Desktop Right Rail */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-20 space-y-5">
          {/* Current User Switcher Card */}
          {currentUser ? (
            <div className="surface-sky-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onOpenProfile(currentUser.uid)}
                className="flex items-center gap-3 min-w-0 text-left"
              >
                <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="md" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    @{currentUser.handle}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{currentUser.name}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onOpenProfile(currentUser.uid)}
                className="text-xs font-bold text-sky-600 hover:text-sky-700 shrink-0"
              >
                Profile
              </button>
            </div>
          ) : (
            <div className="surface-sky-card rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-bold text-slate-900 dark:text-white">Join Meridian</p>
              <p className="text-[11px] text-slate-500">
                Sign in with Google to share reels, polls, collections, and connect with builders.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="btn-sky w-full py-2 rounded-xl text-xs font-semibold"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {/* Suggested for you */}
          {suggestedCreators.length > 0 && (
            <div className="surface-sky-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">Suggested for you</p>
                <button
                  type="button"
                  onClick={() => onOpenSection?.('people')}
                  className="text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:text-sky-600"
                >
                  See All
                </button>
              </div>
              <div className="space-y-3">
                {suggestedCreators.map((creator) => {
                  const isFollowing = followingIds.includes(creator.uid);
                  return (
                    <div key={creator.uid} className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(creator.uid)}
                        className="flex items-center gap-2.5 min-w-0 text-left"
                      >
                        <Avatar src={creator.avatarUrl} name={creator.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {creator.handle}
                            </p>
                            {creator.verified && <BadgeCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">{creator.headline}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onFollowToggle(creator.uid)}
                        className={`text-xs font-bold shrink-0 ${
                          isFollowing ? 'text-slate-500' : 'text-sky-600 hover:text-sky-700'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Meridian Hubs */}
          {onOpenSection && (
            <div className="surface-sky-card rounded-2xl p-4 space-y-2">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Meridian Hubs
              </p>
              <button
                type="button"
                onClick={() => onOpenSection('classroom')}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <GraduationCap className="h-4 w-4 text-sky-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Google Classroom
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSection('projects')}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <FolderKanban className="h-4 w-4 text-sky-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Active Startup Projects
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSection('assistant')}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <Sparkles className="h-4 w-4 text-sky-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  AI Co-Founder Match
                </span>
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Instagram ••• Post Options Menu Modal */}
      {postMenuTarget && (
        <div
          className="fixed inset-0 z-50 bg-sky-950/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPostMenuTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#274169] shadow-2xl overflow-hidden divide-y divide-sky-100 dark:divide-[#213758] text-center"
          >
            <button
              type="button"
              onClick={() => {
                onReportPost(postMenuTarget);
                setPostMenuTarget(null);
              }}
              className="w-full py-3.5 text-sm font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center gap-2"
            >
              <Flag className="h-4 w-4" />
              Report
            </button>
            {currentUser?.uid === postMenuTarget.ownerId ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPost(postMenuTarget);
                    setEditCaption(postMenuTarget.caption);
                    setEditLocation(postMenuTarget.location || '');
                    setPostMenuTarget(null);
                  }}
                  className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
                >
                  <Pencil className="h-4 w-4 text-sky-500" />
                  Edit post
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextVal = !postMenuTarget.hideLikeCount;
                    onPostUpdated(postMenuTarget.id, { hideLikeCount: nextVal });
                    await updatePostPreferences(postMenuTarget.id, { hideLikeCount: nextVal }).catch(() => {});
                    setPostMenuTarget(null);
                    onNotify(nextVal ? 'Like count hidden.' : 'Like count visible.');
                  }}
                  className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
                >
                  <EyeOff className="h-4 w-4 text-sky-500" />
                  {postMenuTarget.hideLikeCount ? 'Unhide like count' : 'Hide like count'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await togglePostPin(
                        postMenuTarget.id,
                        currentUser.uid,
                        Boolean(postMenuTarget.pinned)
                      );
                      onPostUpdated(postMenuTarget.id, { pinned: res.pinned });
                      onNotify(res.pinned ? 'Post pinned to your profile.' : 'Post unpinned from your profile.');
                    } catch {
                      onNotify('Could not update pin state.');
                    } finally {
                      setPostMenuTarget(null);
                    }
                  }}
                  className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
                >
                  <Pin className="h-4 w-4 text-sky-500" />
                  {postMenuTarget.pinned ? 'Unpin from profile' : 'Pin to profile'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextVal = !postMenuTarget.commentsDisabled;
                    onPostUpdated(postMenuTarget.id, { commentsDisabled: nextVal });
                    await updatePostPreferences(postMenuTarget.id, { commentsDisabled: nextVal }).catch(() => {});
                    setPostMenuTarget(null);
                    onNotify(nextVal ? 'Commenting turned off.' : 'Commenting turned on.');
                  }}
                  className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
                >
                  <MessageSquareOff className="h-4 w-4 text-sky-500" />
                  {postMenuTarget.commentsDisabled ? 'Turn on commenting' : 'Turn off commenting'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (confirmDeletePostId !== postMenuTarget.id) {
                      setConfirmDeletePostId(postMenuTarget.id);
                      return;
                    }
                    await deletePost(postMenuTarget.id, currentUser.uid);
                    setDeletedPostIds((prev) => new Set([...Array.from(prev), postMenuTarget.id]));
                    setConfirmDeletePostId(null);
                    setPostMenuTarget(null);
                    onNotify('Post deleted.');
                  }}
                  className="w-full py-3.5 text-sm font-bold text-rose-600 hover:bg-rose-50 flex items-center justify-center gap-2"
                >
                  <Trash2 className="h-4 w-4" />
                  {confirmDeletePostId === postMenuTarget.id ? 'Confirm delete post' : 'Delete post'}
                </button>
              </>
            ) : (
              currentUser && (
                <button
                  type="button"
                  onClick={async () => {
                    await hidePost(currentUser.uid, postMenuTarget.id);
                    setHiddenPostIds((prev) => new Set([...Array.from(prev), postMenuTarget.id]));
                    setPostMenuTarget(null);
                    onNotify('Post hidden from your feed.');
                  }}
                  className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
                >
                  <EyeOff className="h-4 w-4 text-slate-500" />
                  Hide post
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => {
                void handleShare(postMenuTarget);
                setPostMenuTarget(null);
              }}
              className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50 flex items-center justify-center gap-2"
            >
              <Copy className="h-4 w-4 text-sky-500" />
              Copy link
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenProfile(postMenuTarget.ownerId);
                setPostMenuTarget(null);
              }}
              className="w-full py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-sky-50"
            >
              Go to @{postMenuTarget.authorHandle}
            </button>
            <button
              type="button"
              onClick={() => setPostMenuTarget(null)}
              className="w-full py-3.5 text-sm font-medium text-slate-500 hover:bg-sky-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Edit Post Modal */}
      {editingPost && currentUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingPost(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const updated = await editPost(editingPost.id, currentUser.uid, {
                caption: editCaption.trim(),
                location: editLocation.trim(),
                hashtags: extractHashtags(editCaption),
              });
              if (updated) {
                onPostUpdated(editingPost.id, {
                  caption: updated.caption,
                  location: updated.location,
                  hashtags: updated.hashtags,
                  updatedAtMs: updated.updatedAtMs,
                });
                onNotify('Post updated.');
              }
              setEditingPost(null);
            }}
            className="surface-sky-card w-full max-w-md rounded-3xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Post</h3>
              <button type="button" onClick={() => setEditingPost(null)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              rows={4}
              maxLength={2200}
              className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500 text-slate-900"
            />
            <input
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              placeholder="Location"
              maxLength={100}
              className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-xs outline-none focus:border-sky-500 text-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPost(null)} className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-medium text-slate-600">
                Cancel
              </button>
              <button type="submit" className="btn-sky px-5 py-2 rounded-xl text-xs font-semibold">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Save to Collection Picker Modal */}
      {collectionPickerPost && onSaveToCollection && (
        <div
          className="fixed inset-0 z-50 bg-sky-950/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCollectionPickerPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#274169] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Save to Collection
              </h3>
              <button
                type="button"
                onClick={() => setCollectionPickerPost(null)}
                className="p-1 rounded-lg hover:bg-sky-50 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {savedCollections.map((col) => {
                const includes = col.postIds.includes(collectionPickerPost.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={async () => {
                      await onSaveToCollection(collectionPickerPost, col.id, col.name);
                      setSavedIds((prev) => new Set([...Array.from(prev), collectionPickerPost.id]));
                      setCollectionPickerPost(null);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-sky-100 hover:bg-sky-50 text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{col.name}</p>
                      <p className="text-[11px] text-slate-500">{col.postIds.length} saved</p>
                    </div>
                    <span className="text-xs font-semibold text-sky-600">
                      {includes ? 'Saved ✓' : 'Add'}
                    </span>
                  </button>
                );
              })}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCollectionName.trim()) return;
                await onSaveToCollection(collectionPickerPost, null, newCollectionName.trim());
                setSavedIds((prev) => new Set([...Array.from(prev), collectionPickerPost.id]));
                setNewCollectionName('');
                setCollectionPickerPost(null);
              }}
              className="flex gap-2 pt-2 border-t border-sky-100"
            >
              <input
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="New collection name…"
                maxLength={40}
                className="flex-1 rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500"
              />
              <button type="submit" className="btn-sky px-3.5 py-2 rounded-xl text-xs font-semibold">
                Create
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Instagram Create Post Studio Modal (Filters + Aspect Ratios + Tagging + Advanced Toggles) */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePublishPost}
            className="surface-sky-card w-full max-w-lg rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Create New Post</h3>
                <p className="text-xs text-slate-500">
                  Apply filters, choose aspect ratio, tag people, or build a 10-slide carousel.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-full hover:bg-sky-50 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              onChange={handleAddFiles}
              className="hidden"
            />

            {draftFiles.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-40 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 flex flex-col items-center justify-center gap-2 text-sky-700 hover:bg-sky-50"
              >
                <ImageIcon className="h-8 w-8" />
                <span className="text-sm font-semibold">Select photos or videos</span>
                <span className="text-xs text-slate-500">Multi-select creates an interactive carousel</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {draftFiles.map((item, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100">
                      {item.type === 'video' ? (
                        <video src={item.preview} className={`w-full h-full object-cover ig-filter-${draftFilter}`} />
                      ) : (
                        <img
                          src={item.preview}
                          alt={`Slide ${idx + 1}`}
                          className={`w-full h-full object-cover ig-filter-${draftFilter}`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftFile(idx)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/70 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {draftFiles.length < 10 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="aspect-square rounded-xl border-2 border-dashed border-sky-300 bg-sky-50 flex flex-col items-center justify-center text-sky-600 text-xs font-medium"
                    >
                      <Plus className="h-5 w-5" />
                      Add
                    </button>
                  )}
                </div>

                {/* Live Filter Strip */}
                {draftFiles[0]?.type === 'image' && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-600">Photo Filter</p>
                    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {FILTER_PRESETS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setDraftFilter(f.id)}
                          className={`shrink-0 flex flex-col items-center gap-1 p-1 rounded-xl border transition-colors ${
                            draftFilter === f.id
                              ? 'border-sky-500 bg-sky-50'
                              : 'border-transparent hover:bg-sky-50/60'
                          }`}
                        >
                          <img
                            src={draftFiles[0].preview}
                            alt={f.label}
                            className={`w-12 h-12 rounded-lg object-cover ig-filter-${f.id}`}
                          />
                          <span className="text-[10px] font-semibold text-slate-700">{f.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Aspect Ratio Switcher */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Aspect:</span>
                  {([
                    ['square', '1:1'],
                    ['portrait', '4:5'],
                    ['landscape', '16:9'],
                  ] as const).map(([ratio, label]) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setDraftAspect(ratio)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        draftAspect === ratio
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'border-sky-200 text-slate-600 hover:bg-sky-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">Caption</span>
                <button
                  type="button"
                  onClick={() => setAiHelperOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  {aiHelperOpen ? 'Close AI Writer' : 'Draft with AI'}
                </button>
              </div>
              {aiHelperOpen && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input
                      value={aiTopic}
                      onChange={(e) => setAiTopic(e.target.value)}
                      placeholder="What are you announcing or sharing?"
                      maxLength={200}
                      className="sm:col-span-2 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                    />
                    <select
                      value={aiTone}
                      onChange={(e) => setAiTone(e.target.value)}
                      className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                    >
                      <option value="Visionary & Concise">Visionary</option>
                      <option value="Builder Log">Builder Log</option>
                      <option value="Product Launch">Launch</option>
                      <option value="Community Question">Question</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={aiBusy || !aiTopic.trim()}
                      onClick={async () => {
                        setAiBusy(true);
                        try {
                          const drafted = await generateAiCaptionDraft({
                            topic: aiTopic.trim(),
                            tone: aiTone,
                            type: 'post',
                          });
                          const tagSuffix = drafted.hashtags
                            .map((t) => `#${t.replace(/^#/, '')}`)
                            .join(' ');
                          setDraftCaption(
                            [drafted.caption, tagSuffix].filter(Boolean).join('\n\n')
                          );
                          setAiHelperOpen(false);
                          onNotify('AI caption drafted into composer.');
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'AI draft unavailable.');
                        } finally {
                          setAiBusy(false);
                        }
                      }}
                      className="btn-sky px-3 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                    >
                      {aiBusy ? 'Drafting…' : 'Generate Caption'}
                    </button>
                  </div>
                </div>
              )}
              <textarea
                value={draftCaption}
                onChange={(e) => setDraftCaption(e.target.value)}
                rows={3}
                maxLength={2200}
                placeholder="Write your caption... Add #hashtags and @mentions"
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500 text-slate-900"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Location
                </label>
                <input
                  value={draftLocation}
                  onChange={(e) => setDraftLocation(e.target.value)}
                  placeholder="City or Remote"
                  maxLength={100}
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Background Audio
                </label>
                <select
                  value={draftTrack}
                  onChange={(e) => setDraftTrack(e.target.value as AudioTrackId)}
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900 bg-white"
                >
                  {AUDIO_TRACKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.mood})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
                <Tag className="h-3 w-3 text-sky-500" />
                Tag People (@handles)
              </label>
              <input
                value={draftTagsText}
                onChange={(e) => setDraftTagsText(e.target.value)}
                placeholder="@maya_patel @kenji_sato"
                maxLength={140}
                className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900"
              />
            </div>

            {/* Advanced Instagram Post Settings */}
            <div className="flex flex-wrap gap-4 pt-1 border-t border-sky-100 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftHideLikes}
                  onChange={(e) => setDraftHideLikes(e.target.checked)}
                  className="rounded border-sky-300 text-sky-600"
                />
                <span>Hide like count</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftDisableComments}
                  onChange={(e) => setDraftDisableComments(e.target.checked)}
                  className="rounded border-sky-300 text-sky-600"
                />
                <span>Turn off commenting</span>
              </label>
            </div>

            {/* Optional Co-Author, Poll & Publishing Mode */}
            <div className="grid sm:grid-cols-2 gap-3 pt-1 border-t border-sky-100">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Co-Author (@handle)
                </label>
                <input
                  value={draftCoAuthor}
                  onChange={(e) => setDraftCoAuthor(e.target.value)}
                  placeholder="@collaborator"
                  maxLength={32}
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Publish Option
                </label>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900 bg-white"
                >
                  <option value="published">Publish Now</option>
                  <option value="draft">Save as Draft</option>
                  <option value="scheduled">Schedule for Later</option>
                </select>
              </div>
            </div>

            {draftStatus === 'scheduled' && (
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Schedule Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={draftScheduleAt}
                  onChange={(e) => setDraftScheduleAt(e.target.value)}
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-xs outline-none focus:border-sky-500 text-slate-900"
                />
              </div>
            )}

            <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-slate-700">Optional Poll</p>
              <input
                value={draftPollQuestion}
                onChange={(e) => setDraftPollQuestion(e.target.value)}
                placeholder="Ask your network a question…"
                maxLength={140}
                className="w-full rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={draftPollOptA}
                  onChange={(e) => setDraftPollOptA(e.target.value)}
                  placeholder="Option A"
                  maxLength={60}
                  className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                />
                <input
                  value={draftPollOptB}
                  onChange={(e) => setDraftPollOptB(e.target.value)}
                  placeholder="Option B"
                  maxLength={60}
                  className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={publishing}
              className="btn-sky w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {publishing
                ? 'Saving...'
                : draftStatus === 'draft'
                ? 'Save Draft'
                : draftStatus === 'scheduled'
                ? 'Schedule Post'
                : draftFiles.length > 1
                ? `Publish Carousel (${draftFiles.length} slides)`
                : 'Publish Post'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
