import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Flag,
  Heart,
  Lightbulb,
  MapPin,
  MessageSquare,
  Music,
  Pause,
  Play,
  Plus,
  Rocket,
  Send,
  Share2,
  Sparkles,
  Subtitles,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AmbitionVideo, UserProfile, VideoComment } from '../shared/types';
import type { ShareDmTarget } from '../App';
import {
  deleteVideo,
  incrementVideoView,
  loadVideoComments,
  postVideoComment,
} from '../lib/dataService';
import { AUDIO_TRACKS, audioEngine, getAudioTrackMeta } from '../lib/audioTracks';
import { Avatar } from './Media';

interface VideoFeedViewProps {
  videos: AmbitionVideo[];
  profiles: UserProfile[];
  currentUser: UserProfile | null;
  likedIds: Set<string>;
  savedIds: Set<string>;
  followingIds: Set<string>;
  onToggleLike: (video: AmbitionVideo) => void;
  onToggleSave: (video: AmbitionVideo) => void;
  onToggleFollow: (targetUid: string) => void;
  onShareToDm?: (target: ShareDmTarget) => void;
  onOpenProfile: (uid: string) => void;
  onOpenConnect: (target: UserProfile) => void;
  onOpenRecorder: () => void;
  onOpenReport?: (targetType: 'video', targetId: string, label: string) => void;
  onVideoDeleted?: (videoId: string) => void;
  onSelectTag?: (tag: string) => void;
  onCommentAdded: (videoId: string) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

const INDUSTRIES = [
  'All Industries',
  'Climate & Energy',
  'Software & AI',
  'Fintech & Commerce',
  'Biotech & Health',
  'Robotics & Hardware',
  'Education & Design',
];

const CATEGORIES = [
  { id: 'All', label: 'All', icon: Sparkles },
  { id: 'Co-Founder Search', label: 'Co-Founder', icon: Users },
  { id: 'Product Vision', label: 'Product Vision', icon: Lightbulb },
  { id: 'Business Partner', label: 'Partners', icon: Compass },
  { id: 'Startup Teammate', label: 'Teammates', icon: Rocket },
  { id: 'Collaborator', label: 'Collaborators', icon: UserPlus },
];

const BATCH_SIZE = 4;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function VideoFeedView({
  videos,
  profiles,
  currentUser,
  likedIds,
  savedIds,
  followingIds,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onShareToDm,
  onOpenProfile,
  onOpenConnect,
  onOpenRecorder,
  onOpenReport,
  onVideoDeleted,
  onSelectTag,
  onCommentAdded,
  onRequireAuth,
  onToast,
}: VideoFeedViewProps) {
  const [selectedIndustry, setSelectedIndustry] = useState('All Industries');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [feedMode, setFeedMode] = useState<'for-you' | 'following' | 'saved'>('for-you');
  const [activeIndex, setActiveIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(0.8);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [showCreatorPreview, setShowCreatorPreview] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [commentDrawerOpen, setCommentDrawerOpen] = useState(false);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [catalogComments, setCatalogComments] = useState<Record<string, VideoComment[]>>({});
  const [showCaptions, setShowCaptions] = useState(true);
  const [selectedAudioOverride, setSelectedAudioOverride] = useState<Record<string, string>>({});
  const [heartBurstVideoId, setHeartBurstVideoId] = useState<string | null>(null);
  const [confirmDeleteVideoId, setConfirmDeleteVideoId] = useState<string | null>(null);
  const countedViewsRef = useRef<Set<string>>(new Set());
  const lastTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const singleTapTimerRef = useRef<number | null>(null);

  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const reelRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const handleStageTap = (vid: AmbitionVideo) => {
    const now = Date.now();
    if (lastTapRef.current.id === vid.id && now - lastTapRef.current.time < 300) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { id: '', time: 0 };
      setHeartBurstVideoId(vid.id);
      window.setTimeout(() => {
        setHeartBurstVideoId((prev) => (prev === vid.id ? null : prev));
      }, 750);
      if (!likedIds.has(vid.id)) {
        onToggleLike(vid);
      }
      return;
    }
    lastTapRef.current = { id: vid.id, time: now };
    if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = window.setTimeout(() => {
      setPlaying((p) => !p);
    }, 240);
  };

  const filteredVideos = useMemo(() => {
    let list = videos;
    if (selectedIndustry !== 'All Industries') {
      list = list.filter((v) => v.industry === selectedIndustry);
    }
    if (selectedCategory !== 'All') {
      list = list.filter((v) =>
        v.category.toLowerCase().includes(selectedCategory.toLowerCase().split(' ')[0])
      );
    }
    if (feedMode === 'following') {
      list = list.filter((v) => followingIds.has(v.ownerId));
    } else if (feedMode === 'saved') {
      list = list.filter((v) => savedIds.has(v.id));
    } else if (currentUser?.interests?.length) {
      const myTerms = [...currentUser.interests, ...currentUser.skills].map((s) => s.toLowerCase());
      list = [...list].sort((a, b) => {
        const scoreA = a.tags.filter((t) =>
          myTerms.some((m) => t.toLowerCase().includes(m) || m.includes(t.toLowerCase()))
        ).length;
        const scoreB = b.tags.filter((t) =>
          myTerms.some((m) => t.toLowerCase().includes(m) || m.includes(t.toLowerCase()))
        ).length;
        return scoreB - scoreA || b.createdAtMs - a.createdAtMs;
      });
    }
    return list;
  }, [videos, selectedIndustry, selectedCategory, feedMode, followingIds, savedIds, currentUser]);

  const renderedVideos = useMemo(
    () => filteredVideos.slice(0, visibleCount),
    [filteredVideos, visibleCount]
  );

  const safeIndex = Math.min(activeIndex, Math.max(0, filteredVideos.length - 1));
  const activeVideo = filteredVideos[safeIndex];
  const activeAuthorProfile = useMemo(
    () => (activeVideo ? profiles.find((p) => p.uid === activeVideo.ownerId) || null : null),
    [activeVideo, profiles]
  );

  useEffect(() => {
    setActiveIndex(0);
    setVisibleCount(BATCH_SIZE);
    setShowCreatorPreview(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
  }, [selectedIndustry, selectedCategory, feedMode]);

  useEffect(() => {
    setProgress(0);
    setPlaying(true);
    setShowCreatorPreview(false);
  }, [activeVideo?.id]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || renderedVideos.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idxAttr = entry.target.getAttribute('data-reel-index');
            if (idxAttr !== null) {
              const idx = Number(idxAttr);
              if (!Number.isNaN(idx)) setActiveIndex(idx);
            }
          }
        }
      },
      { root: container, threshold: [0.65] }
    );

    reelRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [renderedVideos]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const sentinel = sentinelRef.current;
    if (!container || !sentinel || visibleCount >= filteredVideos.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingMore) {
          setLoadingMore(true);
          window.setTimeout(() => {
            setVisibleCount((prev) => Math.min(filteredVideos.length, prev + BATCH_SIZE));
            setLoadingMore(false);
          }, 260);
        }
      },
      { root: container, threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredVideos.length, visibleCount, loadingMore]);

  useEffect(() => {
    videoRefs.current.forEach((el, id) => {
      const isCurrent = activeVideo?.id === id;
      el.muted = muted;
      el.volume = muted ? 0 : volume;
      if (isCurrent && playing) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    });
  }, [playing, muted, volume, activeVideo?.id]);

  // Sync ambient soundtrack & increment reel view count
  useEffect(() => {
    if (!activeVideo) {
      audioEngine.stop();
      return;
    }
    if (!countedViewsRef.current.has(activeVideo.id)) {
      countedViewsRef.current.add(activeVideo.id);
      void incrementVideoView(activeVideo.id);
    }
    const trackId =
      (selectedAudioOverride[activeVideo.id] as AmbitionVideo['musicTrackId']) ||
      activeVideo.musicTrackId ||
      'none';
    if (playing && !muted && trackId !== 'none') {
      audioEngine.play(trackId, volume);
    } else {
      audioEngine.stop();
    }
  }, [activeVideo?.id, playing, muted, volume, selectedAudioOverride]);

  useEffect(() => () => audioEngine.stop(), []);

  useEffect(() => {
    if (!activeVideo || activeVideo.videoUrl || !playing) return;
    const duration = Math.max(15, activeVideo.durationSec || 45);
    const stepMs = 200;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / (duration * 1000)) * 100;
        return next >= 100 ? 0 : next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [activeVideo, playing]);

  const scrollToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(filteredVideos.length - 1, nextIdx));
    if (clamped >= visibleCount) {
      setVisibleCount(Math.min(filteredVideos.length, clamped + BATCH_SIZE));
    }
    setActiveIndex(clamped);
    window.requestAnimationFrame(() => {
      const target = reelRefs.current.get(clamped);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        scrollToIndex(safeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        scrollToIndex(safeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'm') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, filteredVideos.length, visibleCount]);

  const openComments = async () => {
    if (!activeVideo) return;
    setCommentDrawerOpen(true);
    if (activeVideo.isCatalog) {
      setComments(
        catalogComments[activeVideo.id] || [
          {
            id: 'seed-c1',
            videoId: activeVideo.id,
            authorId: 'founder-kenji',
            authorName: 'Kenji Takahashi',
            text: 'Clear problem framing. Would love to swap architecture notes once you test pilot two.',
            createdAtMs: Date.now() - 3600_000 * 4,
          },
        ]
      );
      return;
    }
    setCommentsLoading(true);
    try {
      const loaded = await loadVideoComments(activeVideo.id);
      setComments(loaded);
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideo || !commentText.trim()) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = commentText.trim();
    setCommentText('');
    if (activeVideo.isCatalog) {
      const nextComment: VideoComment = {
        id: `local-${Date.now()}`,
        videoId: activeVideo.id,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        text,
        createdAtMs: Date.now(),
      };
      const updated = [nextComment, ...comments];
      setComments(updated);
      setCatalogComments((prev) => ({ ...prev, [activeVideo.id]: updated }));
      onCommentAdded(activeVideo.id);
      return;
    }
    try {
      const created = await postVideoComment(activeVideo.id, currentUser, text);
      setComments((prev) => [created, ...prev]);
      onCommentAdded(activeVideo.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post comment.');
    }
  };

  const handleShare = async (vid: AmbitionVideo) => {
    const shareText = `${vid.authorName} on Meridian: "${vid.title}"`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
        onToast('Video link copied to clipboard.');
      } else {
        onToast('Ready to share this reel.');
      }
    } catch {
      onToast('Video reference copied.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-5 space-y-5">
      {/* Creator Spotlight Strip */}
      <div className="surface-sky-card rounded-2xl p-4 flex items-center gap-4 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={onOpenRecorder}
          className="flex flex-col items-center gap-1.5 shrink-0 group"
        >
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-sky-100 to-sky-200/80 border-2 border-dashed border-sky-400 flex items-center justify-center text-sky-600 group-hover:scale-105 transition-transform">
            <Plus className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-medium text-[#0f2744] whitespace-nowrap">Your Intro</span>
        </button>

        {videos.map((vid, idx) => {
          const isCurrent = vid.id === activeVideo?.id;
          return (
            <button
              key={vid.id}
              type="button"
              onClick={() => {
                setSelectedIndustry('All Industries');
                setSelectedCategory('All');
                setFeedMode('for-you');
                const foundIdx = filteredVideos.findIndex((f) => f.id === vid.id);
                if (foundIdx >= 0) scrollToIndex(foundIdx);
                else setActiveIndex(idx);
              }}
              className="flex flex-col items-center gap-1.5 shrink-0 group"
            >
              <div
                className={`p-0.5 rounded-full transition-all ${
                  isCurrent
                    ? 'bg-gradient-to-tr from-sky-500 to-cyan-300 scale-105'
                    : 'bg-sky-200/80 group-hover:bg-sky-400'
                }`}
              >
                <Avatar src={vid.authorAvatarUrl} name={vid.authorName} size="md" tone={vid.accentTone} />
              </div>
              <span
                className={`text-[11px] whitespace-nowrap max-w-[72px] truncate ${
                  isCurrent ? 'font-semibold text-sky-700' : 'text-[#4b6584]'
                }`}
              >
                {vid.authorName.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Top Feed Filter Controls */}
      <div className="flex flex-col gap-3 border-b border-sky-100 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-sky-100/70 border border-sky-200/70 rounded-xl w-fit">
            {([
              ['for-you', 'For You'],
              ['following', 'Following'],
              ['saved', 'Saved'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFeedMode(key)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  feedMode === key
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-[#4b6584] hover:text-[#0f2744]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
            <select
              aria-label="Filter by industry"
              value={selectedIndustry}
              onChange={(e) => setSelectedIndustry(e.target.value)}
              className="text-xs font-medium px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-300"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onOpenRecorder}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Intro
            </button>
          </div>
        </div>

        {/* Category Filter Strip with crisp Sky Blue Icons */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {CATEGORIES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedCategory(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                selectedCategory === id
                  ? 'border-sky-300 bg-sky-100/80 text-sky-800'
                  : 'border-transparent text-[#4b6584] hover:text-[#0f2744] hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-sky-500" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Vertical Video Feed + Companion Builder Context */}
      {!activeVideo ? (
        <div className="surface-sky-card rounded-2xl p-10 text-center space-y-4">
          <img
            src="/src/assets/images/community_networking_hero_1798276039652.jpg"
            alt="Global startup community"
            referrerPolicy="no-referrer"
            className="w-full max-w-md h-44 mx-auto object-cover rounded-xl border border-sky-100"
          />
          <p className="font-display font-semibold text-base text-[#0f2744]">
            No videos match this filter yet
          </p>
          <p className="text-sm text-[#4b6584] max-w-md mx-auto">
            {feedMode === 'following'
              ? 'Follow founders and builders from the feed to curate your personal ambition stream.'
              : feedMode === 'saved'
              ? 'Bookmark introduction videos you want to revisit or share with a collaborator.'
              : 'Record a 15–90 second intro to share what you are building with the community.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setFeedMode('for-you');
              setSelectedIndustry('All Industries');
              setSelectedCategory('All');
            }}
            className="btn-sky px-5 py-2 text-xs font-medium rounded-xl"
          >
            Browse All Videos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Vertical Snap Scroll Video Stage */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div
              ref={scrollContainerRef}
              className="w-full max-w-[410px] aspect-[9/15] max-h-[70vh] rounded-3xl overflow-y-auto snap-y snap-mandatory no-scrollbar bg-sky-50 border-2 border-white shadow-[0_14px_38px_-14px_rgba(14,116,180,0.28)] ring-1 ring-sky-200/80 relative"
            >
              {renderedVideos.map((vid, idx) => {
                const isActive = idx === safeIndex;
                const creator = profiles.find((p) => p.uid === vid.ownerId) || null;
                return (
                  <div
                    key={vid.id}
                    data-reel-index={idx}
                    ref={(el) => {
                      if (el) reelRefs.current.set(idx, el);
                      else reelRefs.current.delete(idx);
                    }}
                    className="relative w-full h-full snap-start snap-always shrink-0 overflow-hidden bg-sky-100"
                  >
                    {vid.videoUrl ? (
                      <video
                        ref={(el) => {
                          if (el) videoRefs.current.set(vid.id, el);
                          else videoRefs.current.delete(vid.id);
                        }}
                        src={vid.videoUrl}
                        poster={vid.posterUrl || undefined}
                        muted={muted}
                        loop
                        playsInline
                        preload={Math.abs(idx - safeIndex) <= 1 ? 'auto' : 'metadata'}
                        onClick={() => handleStageTap(vid)}
                        onTimeUpdate={(e) => {
                          if (!isActive) return;
                          const el = e.currentTarget;
                          if (el.duration > 0) setProgress((el.currentTime / el.duration) * 100);
                        }}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                    ) : vid.posterUrl ? (
                      <img
                        src={vid.posterUrl}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        loading={idx <= 1 ? 'eager' : 'lazy'}
                        onClick={() => handleStageTap(vid)}
                        className={`w-full h-full object-cover object-top cursor-pointer transition-transform ${
                          isActive && playing ? 'animate-reel-motion' : ''
                        }`}
                      />
                    ) : (
                      <div
                        onClick={() => handleStageTap(vid)}
                        className="w-full h-full bg-gradient-to-br from-sky-100 via-sky-50 to-white flex flex-col justify-center items-center p-8 text-center cursor-pointer"
                      >
                        <p className="font-display font-semibold text-2xl text-[#0f2744]">{vid.authorName}</p>
                        <p className="text-sm text-[#4b6584] mt-2">{vid.title}</p>
                      </div>
                    )}

                    {/* Light Readability Scrim over photography */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#10345c]/72 via-[#10345c]/8 to-transparent" />

                    {/* Progress Bar */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-white/35">
                      <div
                        className="h-full bg-gradient-to-r from-sky-300 to-white transition-[width] duration-200 ease-linear"
                        style={{ width: `${isActive ? Math.min(100, progress) : 0}%` }}
                      />
                    </div>

                    {/* Top Controls */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono tabular-nums text-[#0f2744] bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-lg shadow-sm border border-sky-100">
                        {vid.category} · {formatDuration(vid.durationSec || 45)}
                      </span>
                      <div
                        className="flex items-center gap-1.5 relative"
                        onMouseEnter={() => setShowVolumeSlider(true)}
                        onMouseLeave={() => setShowVolumeSlider(false)}
                      >
                        {showVolumeSlider && isActive && (
                          <div className="hidden sm:flex items-center bg-white/85 backdrop-blur-md px-2.5 py-1.5 rounded-full">
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              aria-label="Volume"
                              value={muted ? 0 : volume}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setVolume(val);
                                if (val > 0 && muted) setMuted(false);
                                if (val === 0) setMuted(true);
                              }}
                              className="w-16 accent-sky-500 h-1 cursor-pointer"
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          aria-label={showCaptions ? 'Hide captions' : 'Show captions'}
                          onClick={() => setShowCaptions((c) => !c)}
                          title="Toggle Captions"
                          className={`w-9 h-9 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors ${
                            showCaptions
                              ? 'bg-sky-600 text-white'
                              : 'bg-white/85 text-[#0f2744] hover:bg-white'
                          }`}
                        >
                          <Subtitles className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={playing ? 'Pause video' : 'Play video'}
                          onClick={() => setPlaying((p) => !p)}
                          className="w-9 h-9 rounded-full bg-white/85 text-[#0f2744] backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                        >
                          {playing && isActive ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={muted ? 'Unmute' : 'Mute'}
                          onClick={() => setMuted((m) => !m)}
                          className="w-9 h-9 rounded-full bg-white/85 text-[#0f2744] backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                        >
                          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Double-tap Instagram Heart Burst */}
                    {heartBurstVideoId === vid.id && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                        <Heart className="w-20 h-20 text-white fill-white drop-shadow-[0_8px_24px_rgba(15,39,68,0.45)] animate-ig-heart-burst" />
                      </div>
                    )}

                    {/* Paused Center Indicator */}
                    {isActive && !playing && (
                      <button
                        type="button"
                        aria-label="Resume video"
                        onClick={() => setPlaying(true)}
                        className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-white/90 text-sky-600 backdrop-blur-md flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                      >
                        <Play className="w-6 h-6 ml-0.5" />
                      </button>
                    )}

                    {/* Vertical Engagement Rail */}
                    <div className="absolute right-3 bottom-24 flex flex-col items-center gap-3 text-white">
                      <button
                        type="button"
                        onClick={() => onToggleLike(vid)}
                        className="flex flex-col items-center gap-1 min-w-[44px]"
                        aria-label="Like video"
                      >
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-all ${
                            likedIds.has(vid.id)
                              ? 'bg-rose-500 text-white scale-105'
                              : 'bg-white/85 hover:bg-white text-[#0f2744]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${likedIds.has(vid.id) ? 'fill-current' : ''}`} />
                        </span>
                        <span className="text-[11px] font-mono tabular-nums">{vid.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void openComments()}
                        className="flex flex-col items-center gap-1 min-w-[44px]"
                        aria-label="Comments"
                      >
                        <span className="w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#0f2744] backdrop-blur-md flex items-center justify-center transition-colors">
                          <MessageSquare className="w-4 h-4" />
                        </span>
                        <span className="text-[11px] font-mono tabular-nums">{vid.commentsCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleSave(vid)}
                        className="flex flex-col items-center gap-1 min-w-[44px]"
                        aria-label="Save video"
                      >
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-all ${
                            savedIds.has(vid.id)
                              ? 'bg-sky-500 text-white scale-105'
                              : 'bg-white/85 hover:bg-white text-[#0f2744]'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${savedIds.has(vid.id) ? 'fill-current' : ''}`} />
                        </span>
                        <span className="text-[11px] font-mono tabular-nums">{vid.savesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (onShareToDm) {
                            onShareToDm({
                              kind: 'video',
                              id: vid.id,
                              title: vid.title,
                              imageUrl: vid.posterUrl || undefined,
                              ownerHandle: creator?.handle,
                            });
                          } else {
                            void handleShare(vid);
                          }
                        }}
                        className="flex flex-col items-center gap-1 min-w-[44px]"
                        aria-label="Share video"
                      >
                        <span className="w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#0f2744] backdrop-blur-md flex items-center justify-center transition-colors">
                          <Share2 className="w-4 h-4" />
                        </span>
                        <span className="text-[11px]">Share</span>
                      </button>

                      {onOpenReport && (
                        <button
                          type="button"
                          onClick={() => onOpenReport('video', vid.id, vid.title)}
                          className="w-8 h-8 rounded-full bg-white/75 hover:bg-white text-[#4b6584] hover:text-amber-600 backdrop-blur-md flex items-center justify-center transition-colors"
                          aria-label="Report video"
                          title="Report video"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Creator Profile Quick Preview Popover (White Sky Card) */}
                    {isActive && showCreatorPreview && creator && (
                      <div className="absolute left-3 right-14 bottom-32 z-20 p-4 rounded-2xl bg-white/95 backdrop-blur-md border border-sky-200 text-[#0f2744] space-y-2.5 shadow-xl">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar src={creator.avatarUrl} name={creator.name} size="sm" tone={creator.accentTone} />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold inline-flex items-center gap-1 truncate">
                                {creator.name}
                                {creator.verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                              </p>
                              <p className="text-[11px] text-[#4b6584] truncate">{creator.headline}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowCreatorPreview(false)}
                            className="text-slate-400 hover:text-[#0f2744]"
                            aria-label="Close preview"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-[#334e68] leading-relaxed line-clamp-2">
                          {creator.ambitions}
                        </p>
                        <p className="text-[11px] text-sky-700 truncate">
                          {creator.skills.slice(0, 3).join(' · ')}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(creator.uid)}
                            className="flex-1 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-medium"
                          >
                            View Profile
                          </button>
                          {creator.uid !== currentUser?.uid && (
                            <button
                              type="button"
                              onClick={() => onOpenConnect(creator)}
                              className="btn-sky flex-1 py-1.5 rounded-lg text-xs font-medium"
                            >
                              Connect
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Bottom Caption Overlay */}
                    <div className="absolute bottom-0 left-0 right-14 p-4 text-white space-y-2">
                      {showCaptions && (vid.captionText || vid.transcriptSnippet) && (
                        <div className="inline-block max-w-full bg-slate-950/65 backdrop-blur-md text-white text-xs leading-snug px-3 py-1.5 rounded-xl border border-white/15">
                          {vid.captionText || vid.transcriptSnippet}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const currentId =
                              selectedAudioOverride[vid.id] || vid.musicTrackId || 'none';
                            const idx = AUDIO_TRACKS.findIndex((t) => t.id === currentId);
                            const next = AUDIO_TRACKS[(idx + 1) % AUDIO_TRACKS.length];
                            setSelectedAudioOverride((prev) => ({ ...prev, [vid.id]: next.id }));
                            if (next.id !== 'none') setMuted(false);
                          }}
                          className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-medium"
                          title="Click to cycle soundtrack"
                        >
                          <Music className="w-3 h-3 text-sky-200" />
                          <span className="max-w-[160px] truncate">
                            {(() => {
                              const tid =
                                (selectedAudioOverride[vid.id] as AmbitionVideo['musicTrackId']) ||
                                vid.musicTrackId ||
                                'none';
                              const m = getAudioTrackMeta(tid);
                              return tid === 'none' ? 'Add Soundtrack' : `${m.title} · ${m.mood}`;
                            })()}
                          </span>
                        </button>
                        {typeof vid.viewsCount === 'number' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-white/85 font-mono">
                            <Eye className="w-3 h-3" />
                            {vid.viewsCount.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (creator) setShowCreatorPreview((v) => !v);
                            else onOpenProfile(vid.ownerId);
                          }}
                          className="flex items-center gap-2.5 text-left group min-w-0 flex-1"
                        >
                          <Avatar
                            src={vid.authorAvatarUrl}
                            name={vid.authorName}
                            size="sm"
                            tone={vid.accentTone}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate group-hover:underline">
                              {vid.authorName}
                            </p>
                            <p className="text-xs text-sky-100 truncate">
                              {vid.authorHeadline}
                            </p>
                          </div>
                        </button>
                        {vid.ownerId !== currentUser?.uid && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(vid.ownerId)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors shrink-0 ${
                              followingIds.has(vid.ownerId)
                                ? 'bg-white/25 text-white backdrop-blur-sm'
                                : 'bg-sky-500 hover:bg-sky-400 text-white'
                            }`}
                          >
                            {followingIds.has(vid.ownerId) ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                      <p className="text-sm font-medium leading-snug line-clamp-2">
                        {vid.title}
                      </p>
                      <p className="text-xs text-sky-100 flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {vid.city}
                          {vid.country ? `, ${vid.country}` : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{vid.industry}</span>
                      </p>
                    </div>
                  </div>
                );
              })}

              {/* Infinite Scroll Loading Sentinel */}
              {visibleCount < filteredVideos.length && (
                <div
                  ref={sentinelRef}
                  className="h-20 snap-start flex items-center justify-center bg-sky-50 text-sky-700 text-xs gap-2"
                >
                  {loadingMore ? (
                    <>
                      <span className="w-4 h-4 border-2 border-sky-200 border-t-sky-500 rounded-full animate-spin" />
                      Loading next reels…
                    </>
                  ) : (
                    'Scroll for more'
                  )}
                </div>
              )}
            </div>

            {/* Reel Navigation Buttons */}
            <div className="flex items-center justify-between w-full max-w-[410px] mt-3 px-1">
              <span className="text-xs font-mono tabular-nums text-[#4b6584]">
                Reel {safeIndex + 1} of {filteredVideos.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => scrollToIndex(safeIndex - 1)}
                  className="px-3 py-1.5 rounded-xl border border-sky-200 bg-white text-[#0f2744] disabled:opacity-40 inline-flex items-center gap-1 text-xs font-medium hover:bg-sky-50 transition-colors"
                >
                  <ChevronUp className="w-3.5 h-3.5 text-sky-500" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safeIndex >= filteredVideos.length - 1}
                  onClick={() => scrollToIndex(safeIndex + 1)}
                  className="px-3 py-1.5 rounded-xl border border-sky-200 bg-white text-[#0f2744] disabled:opacity-40 inline-flex items-center gap-1 text-xs font-medium hover:bg-sky-50 transition-colors"
                >
                  Next
                  <ChevronDown className="w-3.5 h-3.5 text-sky-500" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Context Panel: Vision, Transcript, Connection Actions, Up Next with Preview Covers */}
          <div className="lg:col-span-7 space-y-5">
            <div className="surface-sky-card rounded-2xl p-6 space-y-5 bg-gradient-to-br from-white via-white to-sky-50/70">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <p className="text-xs text-sky-600 font-medium">
                    {activeVideo.industry} · {activeVideo.category}
                  </p>
                  <h2 className="font-display font-semibold text-xl leading-snug text-[#0f2744]">
                    {activeVideo.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {activeVideo.ownerId === currentUser?.uid && (
                    confirmDeleteVideoId === activeVideo.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await deleteVideo(activeVideo.id, currentUser.uid);
                            setConfirmDeleteVideoId(null);
                            if (ok) {
                              onVideoDeleted?.(activeVideo.id);
                              onToast('Reel deleted.');
                            } else {
                              onToast('Could not delete reel.');
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVideoId(null)}
                          className="px-2.5 py-1.5 rounded-xl text-xs text-[#4b6584] border border-sky-200 bg-white hover:bg-sky-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteVideoId(activeVideo.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )
                  )}
                  {activeVideo.ownerId !== currentUser?.uid && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleFollow(activeVideo.ownerId)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                          followingIds.has(activeVideo.ownerId)
                            ? 'border-sky-300 text-sky-800 bg-sky-50'
                            : 'border-sky-200 bg-white text-[#0f2744] hover:bg-sky-50'
                        }`}
                      >
                        {followingIds.has(activeVideo.ownerId) ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-sky-600" /> Following
                          </>
                        ) : (
                          'Follow'
                        )}
                      </button>
                      {activeAuthorProfile && (
                        <button
                          type="button"
                          onClick={() => onOpenConnect(activeAuthorProfile)}
                          className="btn-sky px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Connect
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#334e68]">
                {activeVideo.summary}
              </p>

              {activeVideo.transcriptSnippet && (
                <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-100">
                  <p className="text-xs font-medium text-sky-700 mb-1">
                    Key caption excerpt
                  </p>
                  <p className="text-sm italic text-[#0f2744] leading-relaxed">
                    {activeVideo.transcriptSnippet}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                {activeVideo.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      const clean = tag.replace(/^#/, '');
                      onSelectTag?.(clean);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-100 text-sky-700 hover:bg-sky-100 transition-colors"
                  >
                    #{tag.replace(/^#/, '')}
                  </button>
                ))}
              </div>

              {activeAuthorProfile && (
                <div className="pt-4 border-t border-sky-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-sky-700 font-medium">
                      Current ambition
                    </p>
                    <p className="text-sm text-[#0f2744] max-w-lg">
                      {activeAuthorProfile.ambitions}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(activeAuthorProfile.uid)}
                    className="text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    Open full video profile
                  </button>
                </div>
              )}
            </div>

            {/* Up Next Queue with Visual Preview Covers */}
            <div className="surface-sky-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-[#0f2744]">
                  Up next in your feed
                </h3>
                <span className="text-xs text-[#4b6584] tabular-nums">
                  {renderedVideos.length} of {filteredVideos.length} loaded
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto no-scrollbar">
                {renderedVideos.map((vid, idx) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => scrollToIndex(idx)}
                    className={`group p-2 rounded-xl flex items-center gap-3 text-left transition-all border ${
                      idx === safeIndex
                        ? 'bg-sky-50 border-sky-300'
                        : 'bg-white border-sky-100 hover:border-sky-300 hover:bg-sky-50/50'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-sky-100 relative">
                      {vid.posterUrl ? (
                        <img
                          src={vid.posterUrl}
                          alt={vid.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-sky-500">
                          <Play className="w-4 h-4" />
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 text-[9px] font-mono bg-white/90 text-[#0f2744] px-1 rounded">
                        {formatDuration(vid.durationSec || 45)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-semibold text-[#0f2744] line-clamp-2 leading-snug">
                        {vid.title}
                      </p>
                      <p className="text-[11px] text-[#4b6584] truncate">
                        {vid.authorName} · {vid.city}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
              {visibleCount < filteredVideos.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(filteredVideos.length, prev + BATCH_SIZE))}
                  className="w-full py-2 rounded-xl border border-sky-200 bg-sky-50/60 text-xs font-medium text-sky-700 hover:bg-sky-100 transition-colors"
                >
                  Load more reels
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Comments Drawer */}
      {commentDrawerOpen && activeVideo && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-sky-950/25 backdrop-blur-sm p-0 md:p-4">
          <div className="bg-white border border-sky-200 rounded-t-3xl md:rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-sky-100">
              <div>
                <h3 className="font-display font-semibold text-sm text-[#0f2744]">
                  Discussion
                </h3>
                <p className="text-xs text-[#4b6584] truncate max-w-[300px]">
                  {activeVideo.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close comments"
                onClick={() => setCommentDrawerOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {commentsLoading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-3 w-24 rounded bg-sky-100" />
                  <div className="h-4 w-3/4 rounded bg-sky-100" />
                </div>
              ) : comments.length === 0 ? (
                <p className="text-sm text-[#4b6584]">
                  Start a thoughtful conversation about this ambition.
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <p className="text-xs font-semibold text-[#0f2744]">{c.authorName}</p>
                    <p className="text-sm text-[#334e68] leading-relaxed">{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => void handleSubmitComment(e)}
              className="p-4 border-t border-sky-100 flex items-center gap-2 bg-sky-50/40"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Share a perspective or ask to collaborate…"
                maxLength={600}
                className="flex-1 px-3.5 py-2 text-sm rounded-xl bg-white border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
              <button
                type="submit"
                className="btn-sky px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Post
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
