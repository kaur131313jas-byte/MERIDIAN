import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BarChart2,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  Send,
  Sparkles,
  Star,
  Trash2,
  Type as TypeIcon,
  Video,
  X,
} from 'lucide-react';
import type { StoryHighlight, StoryRecord, StoryView, UserProfile } from '../shared/types';
import { checkContentModeration, formatRelativeTime } from '../lib/moderation';
import {
  createStory,
  createStoryHighlight,
  deleteStory,
  loadStoryViews,
  markStoryViewed,
  reactToStory,
  uploadMediaBinary,
  uploadVideoBinaryWithProgress,
} from '../lib/dataService';

interface StoriesBarProps {
  stories: StoryRecord[];
  currentUser: UserProfile | null;
  createSignal?: number;
  onRequireAuth: () => void;
  onStoryCreated: (story: StoryRecord) => void;
  onHighlightCreated?: (highlight: StoryHighlight) => void;
  onStoryPollVote?: (storyId: string, choice: 'A' | 'B') => void;
  onReplyToStory: (story: StoryRecord, text: string) => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onNotify: (msg: string) => void;
}

const STORY_GRADIENTS = [
  'linear-gradient(135deg, #0284c7 0%, #38bdf8 55%, #0ea5e9 100%)',
  'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
  'linear-gradient(135deg, #0369a1 0%, #14b8a6 100%)',
  'linear-gradient(135deg, #1d4ed8 0%, #38bdf8 100%)',
  'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
];

const QUICK_EMOJIS = ['🔥', '👏', '💡', '🚀', '❤️', '✨'];

export function StoriesBar({
  stories,
  currentUser,
  createSignal = 0,
  onRequireAuth,
  onStoryCreated,
  onHighlightCreated,
  onStoryPollVote,
  onReplyToStory,
  onOpenProfile,
  onNotify,
}: StoriesBarProps) {
  const [viewerGroupIdx, setViewerGroupIdx] = useState<number | null>(null);
  const [viewerSlideIdx, setViewerSlideIdx] = useState(0);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('meridian_seen_stories') || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch {
      return new Set();
    }
  });
  const [votedPolls, setVotedPolls] = useState<Record<string, 'A' | 'B'>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('meridian_story_votes') || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  });
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [viewsList, setViewsList] = useState<StoryView[]>([]);
  const [highlightTitle, setHighlightTitle] = useState('');
  const [showHighlightForm, setShowHighlightForm] = useState(false);
  const [progress, setProgress] = useState(0);
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);

  // Story creator state
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorMode, setCreatorMode] = useState<'image' | 'video' | 'text'>('image');
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(STORY_GRADIENTS[0]);
  const [audience, setAudience] = useState<'everyone' | 'close_friends'>('everyone');
  const [showPollFields, setShowPollFields] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionA, setPollOptionA] = useState('');
  const [pollOptionB, setPollOptionB] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deletedStoryIds, setDeletedStoryIds] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Automatic 24-hour story expiration refresh every 30s
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (createSignal > 0) {
      if (currentUser) setCreatorOpen(true);
      else onRequireAuth();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createSignal]);

  // Group active stories by owner
  const grouped = useMemo(() => {
    const active = stories.filter((s) => s.expiresAtMs > nowTick && !deletedStoryIds.has(s.id));
    const map = new Map<string, StoryRecord[]>();
    for (const s of active) {
      const list = map.get(s.ownerId) || [];
      list.push(s);
      map.set(s.ownerId, list);
    }
    const groups = Array.from(map.entries()).map(([ownerId, items]) => ({
      ownerId,
      authorName: items[0].authorName,
      authorHandle: items[0].authorHandle,
      authorAvatarUrl: items[0].authorAvatarUrl,
      authorVerified: items[0].authorVerified,
      hasCloseFriends: items.some((i) => i.audience === 'close_friends'),
      items: items.sort((a, b) => a.createdAtMs - b.createdAtMs),
    }));
    // Put current user's stories first
    return groups.sort((a, b) => {
      if (currentUser && a.ownerId === currentUser.uid) return -1;
      if (currentUser && b.ownerId === currentUser.uid) return 1;
      return b.items[b.items.length - 1].createdAtMs - a.items[a.items.length - 1].createdAtMs;
    });
  }, [stories, currentUser, nowTick, deletedStoryIds]);

  const activeGroup = viewerGroupIdx !== null ? grouped[viewerGroupIdx] : null;
  const activeStory = activeGroup ? activeGroup.items[viewerSlideIdx] || activeGroup.items[0] : null;

  // Mark seen + record view + auto-advance progress
  useEffect(() => {
    if (!activeStory || showViewers || showHighlightForm || paused) return;
    setProgress(0);
    setSeenIds((prev) => {
      if (prev.has(activeStory.id)) return prev;
      const next = new Set(prev);
      next.add(activeStory.id);
      try {
        localStorage.setItem('meridian_seen_stories', JSON.stringify(Array.from(next).slice(-120)));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    if (currentUser && activeStory.ownerId !== currentUser.uid) {
      void markStoryViewed(activeStory.id, currentUser);
    }
    const durationMs = Math.max(4000, (activeStory.durationSec || 6) * 1000);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(timer);
        goNext();
      }
    }, 80);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.id, showViewers, showHighlightForm, paused]);

  useEffect(() => {
    if (!showViewers || !activeStory) return;
    void loadStoryViews(activeStory.id).then(setViewsList);
  }, [showViewers, activeStory]);

  const goNext = () => {
    if (!activeGroup || viewerGroupIdx === null) return;
    if (viewerSlideIdx + 1 < activeGroup.items.length) {
      setViewerSlideIdx(viewerSlideIdx + 1);
    } else if (viewerGroupIdx + 1 < grouped.length) {
      setViewerGroupIdx(viewerGroupIdx + 1);
      setViewerSlideIdx(0);
    } else {
      setViewerGroupIdx(null);
      setViewerSlideIdx(0);
    }
    setShowViewers(false);
    setShowHighlightForm(false);
  };

  const goPrev = () => {
    if (!activeGroup || viewerGroupIdx === null) return;
    if (viewerSlideIdx > 0) {
      setViewerSlideIdx(viewerSlideIdx - 1);
    } else if (viewerGroupIdx > 0) {
      const prevGroup = grouped[viewerGroupIdx - 1];
      setViewerGroupIdx(viewerGroupIdx - 1);
      setViewerSlideIdx(Math.max(0, prevGroup.items.length - 1));
    }
    setShowViewers(false);
    setShowHighlightForm(false);
  };

  const handleReact = async (emoji: string) => {
    if (!activeStory) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBurstEmoji(emoji);
    window.setTimeout(() => setBurstEmoji(null), 900);
    try {
      await reactToStory(activeStory.id, currentUser, emoji);
      onNotify(`Reacted ${emoji} to ${activeStory.authorName}'s story.`);
    } catch {
      onNotify('Could not send reaction right now.');
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || !replyText.trim()) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSendingReply(true);
    try {
      const mod = await checkContentModeration(replyText, 'story');
      if (!mod.allowed) {
        onNotify(mod.reasons[0] || 'Message blocked by spam protection.');
        setSendingReply(false);
        return;
      }
      await onReplyToStory(activeStory, replyText.trim());
      setReplyText('');
      onNotify(`Sent reply to ${activeStory.authorName}.`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !activeStory || !highlightTitle.trim()) return;
    try {
      const hl = await createStoryHighlight(currentUser, {
        title: highlightTitle.trim(),
        coverUrl: activeStory.mediaUrl || currentUser.avatarUrl,
        storyIds: [activeStory.id],
      });
      onHighlightCreated?.(hl);
      setHighlightTitle('');
      setShowHighlightForm(false);
      onNotify(`Saved to highlight "${hl.title}".`);
    } catch {
      onNotify('Unable to save highlight.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setCreatorMode(file.type.startsWith('video/') ? 'video' : 'image');
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (creatorMode === 'text' && !caption.trim()) {
      onNotify('Write a short message for your text story.');
      return;
    }
    if (creatorMode !== 'text' && !selectedFile) {
      onNotify('Choose an image or video to upload.');
      return;
    }
    setPublishing(true);
    try {
      const mod = await checkContentModeration(caption, 'story');
      if (!mod.allowed) {
        onNotify(mod.reasons[0] || 'Story caption flagged by moderation.');
        setPublishing(false);
        return;
      }
      let mediaUrl = '';
      let mediaType: StoryRecord['mediaType'] = creatorMode;
      if (creatorMode !== 'text' && selectedFile) {
        if (creatorMode === 'video') {
          setUploadProgress(5);
          mediaUrl = await uploadVideoBinaryWithProgress(selectedFile, selectedFile.type, (pct) => setUploadProgress(pct));
          mediaType = 'video';
        } else {
          setUploadProgress(35);
          const uploaded = await uploadMediaBinary(selectedFile);
          setUploadProgress(100);
          mediaUrl = uploaded.mediaUrl;
          mediaType = uploaded.mediaType === 'video' ? 'video' : 'image';
        }
      }
      const created = await createStory(currentUser, {
        mediaType,
        mediaUrl,
        bgGradient: creatorMode === 'text' ? selectedGradient : '',
        caption: caption.trim(),
        audience,
        pollQuestion: showPollFields && pollQuestion.trim() ? pollQuestion.trim() : undefined,
        pollOptionA: showPollFields && pollOptionA.trim() ? pollOptionA.trim() : undefined,
        pollOptionB: showPollFields && pollOptionB.trim() ? pollOptionB.trim() : undefined,
        durationSec: mediaType === 'video' ? 12 : 6,
      });
      onStoryCreated(created);
      setCreatorOpen(false);
      setCaption('');
      setAudience('everyone');
      setShowPollFields(false);
      setPollQuestion('');
      setPollOptionA('');
      setPollOptionB('');
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      onNotify('Your 24-hour story is live!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish story.');
    } finally {
      setPublishing(false);
    }
  };

  const handleVotePoll = (story: StoryRecord, choice: 'A' | 'B') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (votedPolls[story.id]) return;
    const next = { ...votedPolls, [story.id]: choice };
    setVotedPolls(next);
    try {
      localStorage.setItem('meridian_story_votes', JSON.stringify(next));
    } catch {
      // ignore
    }
    onStoryPollVote?.(story.id, choice);
  };

  return (
    <>
      <div className="surface-sky-card rounded-2xl p-3 sm:p-4 mb-5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-3.5 min-w-max">
          {/* Add Story button */}
          <button
            type="button"
            onClick={() => (currentUser ? setCreatorOpen(true) : onRequireAuth())}
            className="flex flex-col items-center gap-1.5 group shrink-0 w-[68px]"
          >
            <div className="relative h-16 w-16 rounded-full bg-sky-50 border-2 border-dashed border-sky-400 flex items-center justify-center group-hover:scale-105 transition-transform overflow-hidden">
              {currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt="Your story"
                  className="h-full w-full object-cover opacity-85"
                />
              ) : (
                <Sparkles className="h-5 w-5 text-sky-600" />
              )}
              <span className="absolute bottom-0.5 right-0.5 h-5 w-5 rounded-full bg-sky-600 text-white flex items-center justify-center shadow ring-2 ring-white">
                <Plus className="h-3.5 w-3.5" />
              </span>
            </div>
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
              Your story
            </span>
          </button>

          {/* Active story rings */}
          {grouped.map((group, idx) => {
            const hasUnseen = group.items.some((item) => !seenIds.has(item.id));
            return (
              <button
                key={group.ownerId}
                type="button"
                onClick={() => {
                  setViewerGroupIdx(idx);
                  setViewerSlideIdx(0);
                  setPaused(false);
                  setShowViewers(false);
                  setShowHighlightForm(false);
                }}
                className="flex flex-col items-center gap-1.5 group shrink-0 w-[68px]"
              >
                <div
                  className={`p-[2.5px] rounded-full transition-transform group-hover:scale-105 ${
                    group.hasCloseFriends
                      ? 'ig-close-ring'
                      : hasUnseen
                      ? 'ig-ring'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <div className="p-[2px] rounded-full bg-white dark:bg-[#0f1b2d]">
                    {group.authorAvatarUrl ? (
                      <img
                        src={group.authorAvatarUrl}
                        alt={group.authorName}
                        className="h-[54px] w-[54px] rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-[54px] w-[54px] rounded-full bg-sky-100 text-sky-700 font-semibold flex items-center justify-center text-sm">
                        {group.authorName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
                  {currentUser?.uid === group.ownerId
                    ? 'My story'
                    : group.authorName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Screen Story Viewer */}
      {activeStory && activeGroup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-[430px] h-full sm:h-[86vh] sm:rounded-3xl overflow-hidden bg-slate-900 shadow-2xl flex flex-col">
            {/* Progress bars */}
            <div className="absolute top-3 left-3 right-3 z-20 flex gap-1.5">
              {activeGroup.items.map((item, i) => (
                <div key={item.id} className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-100"
                    style={{
                      width: i < viewerSlideIdx ? '100%' : i === viewerSlideIdx ? `${progress}%` : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Header */}
            <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setViewerGroupIdx(null);
                  onOpenProfile(activeStory.ownerId);
                }}
                className="flex items-center gap-2.5 text-left"
              >
                <img
                  src={activeStory.authorAvatarUrl || '/src/assets/images/founder_video_climate_1798274688820.jpg'}
                  alt={activeStory.authorName}
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-white/70"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-white text-sm font-semibold drop-shadow">{activeStory.authorName}</span>
                    {activeStory.authorVerified && <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />}
                    {activeStory.audience === 'close_friends' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-0.5">
                        <Star className="h-2.5 w-2.5 fill-white" />
                        Close Friends
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-white/80">
                    {formatRelativeTime(activeStory.createdAtMs)} · 24h story
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Play story' : 'Pause story'}
                  className="p-2 rounded-full bg-black/40 text-white hover:bg-black/60"
                >
                  {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                {currentUser?.uid === activeStory.ownerId && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowHighlightForm((v) => !v)}
                      title="Save to Highlight"
                      className="p-2 rounded-full bg-black/40 text-white hover:bg-black/60"
                    >
                      <BookmarkPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowViewers((v) => !v)}
                      title="Viewers"
                      className="px-2.5 py-1.5 rounded-full bg-black/40 text-white text-xs flex items-center gap-1 hover:bg-black/60"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {activeStory.viewsCount}
                    </button>
                    {confirmDeleteId === activeStory.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStory(activeStory.id, currentUser.uid);
                          setDeletedStoryIds((prev) => new Set([...Array.from(prev), activeStory.id]));
                          setConfirmDeleteId(null);
                          setViewerGroupIdx(null);
                          onNotify('Story deleted.');
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeStory.id)}
                        title="Delete story"
                        aria-label="Delete story"
                        className="p-2 rounded-full bg-black/40 text-white hover:bg-rose-600/80"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setViewerGroupIdx(null);
                    setShowViewers(false);
                    setShowHighlightForm(false);
                  }}
                  aria-label="Close story"
                  className="p-2 rounded-full bg-black/40 text-white hover:bg-black/60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Media Content */}
            <div className="flex-1 relative flex items-center justify-center">
              {activeStory.mediaType === 'text' ? (
                <div
                  className="w-full h-full flex items-center justify-center px-8 text-center"
                  style={{ background: activeStory.bgGradient || STORY_GRADIENTS[0] }}
                >
                  <p className="text-white text-2xl font-semibold leading-snug drop-shadow-sm">
                    {activeStory.caption}
                  </p>
                </div>
              ) : activeStory.mediaType === 'video' ? (
                <video
                  src={activeStory.mediaUrl}
                  autoPlay
                  playsInline
                  muted={false}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={activeStory.mediaUrl}
                  alt={activeStory.caption}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Tap zones */}
              <button
                type="button"
                aria-label="Previous story"
                onClick={goPrev}
                className="absolute inset-y-20 left-0 w-1/3 flex items-center justify-start pl-2 text-white/0 hover:text-white/90 transition-opacity"
              >
                <ChevronLeft className="h-7 w-7 drop-shadow" />
              </button>
              <button
                type="button"
                aria-label="Next story"
                onClick={goNext}
                className="absolute inset-y-20 right-0 w-1/3 flex items-center justify-end pr-2 text-white/0 hover:text-white/90 transition-opacity"
              >
                <ChevronRight className="h-7 w-7 drop-shadow" />
              </button>

              {burstEmoji && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="text-7xl animate-bounce drop-shadow-xl">{burstEmoji}</span>
                </div>
              )}

              {activeStory.pollQuestion && activeStory.pollOptionA && activeStory.pollOptionB && (
                <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 z-20 rounded-2xl bg-white/95 text-[#0f2744] p-4 shadow-2xl border border-sky-100 space-y-2.5">
                  <p className="text-xs font-extrabold text-center tracking-tight">
                    {activeStory.pollQuestion}
                  </p>
                  {(['A', 'B'] as const).map((choice) => {
                    const label = choice === 'A' ? activeStory.pollOptionA! : activeStory.pollOptionB!;
                    const votesA = activeStory.pollVotesA || 0;
                    const votesB = activeStory.pollVotesB || 0;
                    const total = Math.max(1, votesA + votesB);
                    const pct = Math.round(((choice === 'A' ? votesA : votesB) / total) * 100);
                    const userChoice = votedPolls[activeStory.id];
                    const picked = userChoice === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVotePoll(activeStory, choice);
                        }}
                        className={`relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-center justify-between transition-colors ${
                          picked
                            ? 'border-sky-500 text-sky-900'
                            : 'border-sky-200 hover:border-sky-400 text-[#0f2744]'
                        }`}
                      >
                        {userChoice && (
                          <span
                            className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                              picked ? 'bg-sky-200/80' : 'bg-sky-100/60'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                        {userChoice && (
                          <span className="relative z-10 font-bold tabular-nums">{pct}%</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeStory.mediaType !== 'text' && activeStory.caption && (
                <div className="absolute bottom-24 left-4 right-4 bg-black/45 backdrop-blur-sm text-white text-sm px-3.5 py-2.5 rounded-2xl">
                  {activeStory.caption}
                </div>
              )}
            </div>

            {/* Highlight Save Sheet */}
            {showHighlightForm && (
              <form
                onSubmit={handleSaveHighlight}
                className="absolute inset-x-3 bottom-20 z-30 bg-white rounded-2xl p-3.5 shadow-xl space-y-2.5"
              >
                <p className="text-xs font-semibold text-slate-800">Save to Profile Highlight</p>
                <div className="flex gap-2">
                  <input
                    value={highlightTitle}
                    onChange={(e) => setHighlightTitle(e.target.value)}
                    placeholder="e.g. Launch Week"
                    maxLength={40}
                    className="flex-1 rounded-xl border border-sky-200 px-3 py-1.5 text-sm outline-none focus:border-sky-500 text-slate-900"
                  />
                  <button
                    type="submit"
                    className="btn-sky px-3.5 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Viewer List Sheet (Owner only) */}
            {showViewers && (
              <div className="absolute inset-x-0 bottom-0 z-30 bg-white rounded-t-3xl p-4 max-h-[55%] overflow-y-auto shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Eye className="h-4 w-4 text-sky-600" />
                    Story Viewers ({viewsList.length || activeStory.viewsCount})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowViewers(false)}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {viewsList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {activeStory.isCatalog
                      ? 'Sample catalog story — your own stories show real viewer lists.'
                      : 'No viewers yet. Views appear here as members watch.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {viewsList.map((v) => (
                      <div key={v.viewerId} className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-sky-100 text-sky-700 text-xs font-semibold flex items-center justify-center overflow-hidden">
                            {v.viewerAvatarUrl ? (
                              <img src={v.viewerAvatarUrl} alt={v.viewerName} className="h-full w-full object-cover" />
                            ) : (
                              v.viewerName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <span className="text-sm font-medium text-slate-800">{v.viewerName}</span>
                        </div>
                        <span className="text-xs text-slate-400">{formatRelativeTime(v.viewedAtMs)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quick Reactions & Reply Bar */}
            {!showViewers && (
              <div className="relative z-20 p-3 bg-gradient-to-t from-black/80 to-transparent space-y-2">
                <div className="flex items-center justify-center gap-2">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => void handleReact(em)}
                      className="h-8 w-8 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center text-base transition-transform hover:scale-110"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {currentUser?.uid !== activeStory.ownerId && (
                  <form onSubmit={handleReply} className="flex items-center gap-2">
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply to ${activeStory.authorName.split(' ')[0]}...`}
                      className="flex-1 rounded-full bg-white/15 border border-white/30 text-white placeholder-white/70 px-4 py-2 text-sm outline-none focus:border-sky-300"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReact('❤️')}
                      className="p-2 text-white hover:text-rose-400"
                    >
                      <Heart className="h-5 w-5" />
                    </button>
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="p-2 rounded-full bg-sky-500 text-white disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Story Creator Modal */}
      {creatorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePublishStory}
            className="surface-sky-card w-full max-w-md rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Share a 24-Hour Story</h3>
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                className="p-1.5 rounded-full hover:bg-sky-50 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'image', label: 'Photo', icon: ImageIcon },
                { id: 'video', label: 'Video', icon: Video },
                { id: 'text', label: 'Text', icon: TypeIcon },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCreatorMode(tab.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    creatorMode === tab.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-sky-200 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            {creatorMode === 'text' ? (
              <>
                <div
                  className="rounded-2xl h-48 flex items-center justify-center p-6 text-center"
                  style={{ background: selectedGradient }}
                >
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Share a quick milestone, question, or thought..."
                    maxLength={280}
                    rows={4}
                    className="w-full bg-transparent text-white placeholder-white/75 text-lg font-semibold text-center outline-none resize-none"
                  />
                </div>
                <div className="flex items-center gap-2 justify-center">
                  {STORY_GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedGradient(g)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        selectedGradient === g ? 'border-slate-900 scale-110' : 'border-white'
                      }`}
                      style={{ background: g }}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept={creatorMode === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/jpeg,image/png,image/webp'}
                  onChange={handleFileChange}
                  className="hidden"
                />
                {previewUrl ? (
                  <div className="relative rounded-2xl overflow-hidden h-52 bg-slate-100">
                    {creatorMode === 'video' ? (
                      <video src={previewUrl} controls className="w-full h-full object-cover" />
                    ) : (
                      <img src={previewUrl} alt="Story preview" className="w-full h-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="absolute bottom-2 right-2 px-3 py-1 rounded-full bg-black/60 text-white text-xs"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full h-44 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 flex flex-col items-center justify-center gap-2 text-sky-700 hover:bg-sky-50"
                  >
                    {creatorMode === 'video' ? <Video className="h-7 w-7" /> : <ImageIcon className="h-7 w-7" />}
                    <span className="text-sm font-medium">
                      Upload {creatorMode === 'video' ? 'short video' : 'photo'}
                    </span>
                  </button>
                )}
                <input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a caption (optional)..."
                  maxLength={280}
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-sky-500 text-slate-900"
                />
              </div>
            )}

            {/* Audience + Optional Poll Sticker */}
            <div className="space-y-2.5 pt-1 border-t border-sky-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAudience('everyone')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      audience === 'everyone'
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'border-sky-200 text-slate-600 hover:bg-sky-50'
                    }`}
                  >
                    Everyone
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudience('close_friends')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1 transition-colors ${
                      audience === 'close_friends'
                        ? 'bg-emerald-500 text-white border-emerald-500'
                        : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    <Star className="h-3 w-3 fill-current" />
                    Close Friends
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPollFields((v) => !v)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1 ${
                    showPollFields
                      ? 'bg-sky-50 text-sky-700 border-sky-300'
                      : 'border-sky-200 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  Poll Sticker
                </button>
              </div>

              {showPollFields && (
                <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-3 space-y-2">
                  <input
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask a question..."
                    maxLength={120}
                    className="w-full rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={pollOptionA}
                      onChange={(e) => setPollOptionA(e.target.value)}
                      placeholder="Option 1 (e.g. Yes!)"
                      maxLength={40}
                      className="rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                    />
                    <input
                      value={pollOptionB}
                      onChange={(e) => setPollOptionB(e.target.value)}
                      placeholder="Option 2 (e.g. Later)"
                      maxLength={40}
                      className="rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>

            {publishing && uploadProgress > 0 && (
              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-sky-100 overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 text-right tabular-nums">{uploadProgress}% uploaded</p>
              </div>
            )}

            <button
              type="submit"
              disabled={publishing}
              className="btn-sky w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {publishing ? 'Publishing...' : 'Publish 24h Story'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
