import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Hash,
  Heart,
  Layers,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AmbitionVideo, PostComment, SocialPost, UserProfile } from '../shared/types';
import {
  clearRecentSearches,
  loadFollowedHashtags,
  loadPostComments,
  loadRecentSearches,
  postCommentOnPost,
  saveRecentSearch,
  toggleFollowHashtag,
  togglePostLike,
} from '../lib/dataService';
import { formatRelativeTime } from '../lib/moderation';
import type { ShareDmTarget } from '../App';

interface ExploreViewProps {
  posts: SocialPost[];
  videos: AmbitionVideo[];
  profiles: UserProfile[];
  currentUser: UserProfile | null;
  followingIds: string[];
  savedPostIds?: Set<string>;
  initialHashtag?: string;
  onClearHashtag?: () => void;
  onFollowToggle: (uid: string) => void;
  onToggleSavePost?: (post: SocialPost) => void;
  onPostUpdated?: (postId: string, patch: Partial<SocialPost>) => void;
  onShareToDm?: (target: ShareDmTarget) => void;
  onOpenProfile: (uid: string) => void;
  onOpenReels: () => void;
}

export function ExploreView({
  posts,
  videos,
  profiles,
  currentUser,
  followingIds,
  savedPostIds = new Set(),
  initialHashtag = '',
  onClearHashtag,
  onFollowToggle,
  onToggleSavePost,
  onPostUpdated,
  onShareToDm,
  onOpenProfile,
  onOpenReels,
}: ExploreViewProps) {
  const [queryText, setQueryText] = useState(initialHashtag ? `#${initialHashtag}` : '');
  const [activeTag, setActiveTag] = useState(initialHashtag.toLowerCase());
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [lightboxSlideIdx, setLightboxSlideIdx] = useState(0);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [tab, setTab] = useState<'all' | 'posts' | 'reels' | 'creators'>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [followedTags, setFollowedTags] = useState<string[]>([]);

  useEffect(() => {
    if (!currentUser) return;
    void loadRecentSearches(currentUser.uid).then(setRecentSearches);
    void loadFollowedHashtags(currentUser.uid).then(setFollowedTags);
  }, [currentUser]);

  // Trending hashtags ranked by usage + engagement
  const trendingHashtags = useMemo(() => {
    const scores = new Map<string, { count: number; engagement: number }>();
    for (const p of posts) {
      const eng = p.likesCount + p.commentsCount * 2 + p.savesCount * 2;
      for (const h of p.hashtags) {
        const key = h.toLowerCase();
        const prev = scores.get(key) || { count: 0, engagement: 0 };
        scores.set(key, { count: prev.count + 1, engagement: prev.engagement + eng });
      }
    }
    for (const v of videos) {
      for (const t of v.tags) {
        const key = t.toLowerCase().replace(/\s+/g, '');
        const prev = scores.get(key) || { count: 0, engagement: 0 };
        scores.set(key, { count: prev.count + 1, engagement: prev.engagement + v.likesCount });
      }
    }
    return Array.from(scores.entries())
      .map(([tag, s]) => ({ tag, ...s }))
      .sort((a, b) => b.engagement - a.engagement)
      .slice(0, 12);
  }, [posts, videos]);

  // Trending creators ranked by post/video engagement + verification
  const trendingCreators = useMemo(() => {
    const engMap = new Map<string, number>();
    for (const p of posts) {
      engMap.set(p.ownerId, (engMap.get(p.ownerId) || 0) + p.likesCount + p.savesCount * 2);
    }
    for (const v of videos) {
      engMap.set(v.ownerId, (engMap.get(v.ownerId) || 0) + v.likesCount + v.savesCount * 2);
    }
    return [...profiles]
      .filter((p) => p.uid !== currentUser?.uid)
      .sort(
        (a, b) =>
          (engMap.get(b.uid) || 0) + (b.verified ? 40 : 0) -
          ((engMap.get(a.uid) || 0) + (a.verified ? 40 : 0))
      );
  }, [profiles, posts, videos, currentUser]);

  const normalizedQuery = queryText.trim().toLowerCase().replace(/^#/, '');

  const filteredPosts = useMemo(() => {
    return [...posts]
      .filter((p) => {
        if (activeTag && !p.hashtags.some((h) => h.toLowerCase() === activeTag)) return false;
        if (normalizedQuery) {
          const hay = `${p.caption} ${p.authorName} ${p.authorHandle} ${p.hashtags.join(' ')} ${p.location || ''}`.toLowerCase();
          return hay.includes(normalizedQuery);
        }
        return true;
      })
      .sort((a, b) => b.likesCount + b.savesCount * 2 - (a.likesCount + a.savesCount * 2));
  }, [posts, activeTag, normalizedQuery]);

  const filteredVideos = useMemo(() => {
    return [...videos]
      .filter((v) => {
        if (activeTag && !v.tags.some((t) => t.toLowerCase().replace(/\s+/g, '') === activeTag)) return false;
        if (normalizedQuery) {
          const hay = `${v.title} ${v.summary} ${v.authorName} ${v.tags.join(' ')} ${v.industry}`.toLowerCase();
          return hay.includes(normalizedQuery);
        }
        return true;
      })
      .sort((a, b) => b.likesCount + b.savesCount - (a.likesCount + a.savesCount));
  }, [videos, activeTag, normalizedQuery]);

  const filteredCreators = useMemo(() => {
    if (!normalizedQuery) return trendingCreators;
    return trendingCreators.filter((c) => {
      const hay = `${c.name} ${c.handle} ${c.headline} ${c.industry} ${c.city} ${c.skills.join(' ')}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [trendingCreators, normalizedQuery]);

  const selectHashtag = (tag: string) => {
    if (activeTag === tag) {
      setActiveTag('');
      setQueryText('');
      onClearHashtag?.();
    } else {
      setActiveTag(tag);
      setQueryText(`#${tag}`);
    }
  };

  const openLightbox = (post: SocialPost) => {
    setSelectedPost(post);
    setLightboxSlideIdx(0);
    setCommentDraft('');
    if (!commentsByPost[post.id]) {
      void loadPostComments(post.id).then((list) =>
        setCommentsByPost((prev) => ({ ...prev, [post.id]: list }))
      );
    }
  };

  const handleToggleLightboxLike = async (post: SocialPost) => {
    const already = likedPostIds.has(post.id);
    setLikedPostIds((prev) => {
      const next = new Set(prev);
      if (already) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    const nextLikes = Math.max(0, post.likesCount + (already ? -1 : 1));
    setSelectedPost((prev) => (prev?.id === post.id ? { ...prev, likesCount: nextLikes } : prev));
    onPostUpdated?.(post.id, { likesCount: nextLikes });
    if (currentUser) {
      await togglePostLike(post.id, currentUser.uid, already).catch(() => {});
    }
  };

  const handleSubmitLightboxComment = async (post: SocialPost) => {
    if (!commentDraft.trim() || !currentUser) return;
    const created = await postCommentOnPost(post.id, currentUser, commentDraft.trim());
    setCommentsByPost((prev) => ({
      ...prev,
      [post.id]: [...(prev[post.id] || []), created],
    }));
    const nextCount = post.commentsCount + 1;
    setSelectedPost((prev) => (prev?.id === post.id ? { ...prev, commentsCount: nextCount } : prev));
    onPostUpdated?.(post.id, { commentsCount: nextCount });
    setCommentDraft('');
  };

  return (
    <div className="max-w-5xl mx-auto pb-16 space-y-6">
      {/* Search Bar */}
      <div className="surface-sky-card rounded-2xl p-3 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-sky-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (activeTag && e.target.value !== `#${activeTag}`) setActiveTag('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && currentUser && queryText.trim()) {
                void saveRecentSearch(currentUser.uid, queryText.trim()).then(setRecentSearches);
              }
            }}
            placeholder="Search creators, topics, posts, or #hashtags..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sm outline-none focus:border-sky-500 text-slate-900"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setActiveTag('');
                onClearHashtag?.();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 bg-sky-50 p-1 rounded-xl border border-sky-200 shrink-0">
          {([
            { id: 'all', label: 'All' },
            { id: 'posts', label: 'Posts' },
            { id: 'reels', label: 'Reels' },
            { id: 'creators', label: 'Creators' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.id ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Recent Searches */}
      {currentUser && recentSearches.length > 0 && !queryText && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 inline-flex items-center gap-1 font-medium">
            <Clock className="h-3.5 w-3.5" /> Recent:
          </span>
          {recentSearches.slice(0, 6).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQueryText(q)}
              className="px-2.5 py-1 rounded-full bg-white border border-sky-200 text-slate-700 hover:bg-sky-50 font-medium"
            >
              {q}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              void clearRecentSearches(currentUser.uid).then(() => setRecentSearches([]));
            }}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-500 ml-1"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      )}

      {/* Trending Hashtags */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wide">
            <TrendingUp className="h-3.5 w-3.5 text-sky-600" />
            Trending Hashtags
          </div>
          {activeTag && currentUser && (
            <button
              type="button"
              onClick={async () => {
                const next = await toggleFollowHashtag(currentUser.uid, activeTag);
                setFollowedTags(next);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                followedTags.includes(activeTag)
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-sky-700 border-sky-300 hover:bg-sky-50'
              }`}
            >
              {followedTags.includes(activeTag) ? `Following #${activeTag}` : `Follow #${activeTag}`}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {trendingHashtags.map((item) => {
            const isFollowed = followedTags.includes(item.tag);
            return (
              <button
                key={item.tag}
                type="button"
                onClick={() => selectHashtag(item.tag)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  activeTag === item.tag
                    ? 'bg-sky-600 text-white border-sky-600'
                    : isFollowed
                    ? 'bg-sky-50 text-sky-800 border-sky-300'
                    : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
                }`}
              >
                <Hash className="h-3 w-3" />
                {item.tag}
                <span className={`text-[10px] ${activeTag === item.tag ? 'text-sky-100' : 'text-slate-400'}`}>
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Trending Creators */}
      {(tab === 'all' || tab === 'creators') && filteredCreators.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wide">
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            Recommended Creators
          </div>
          <div className={tab === 'creators' ? 'grid sm:grid-cols-2 lg:grid-cols-3 gap-4' : 'flex gap-3.5 overflow-x-auto pb-2'}>
            {filteredCreators.map((creator) => {
              const isFollowing = followingIds.includes(creator.uid);
              return (
                <div
                  key={creator.uid}
                  className={`surface-sky-card rounded-2xl p-4 flex flex-col gap-3 ${
                    tab === 'creators' ? '' : 'w-56 shrink-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(creator.uid)}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <img
                      src={creator.avatarUrl || '/src/assets/images/founder_video_climate_1798274688820.jpg'}
                      alt={creator.name}
                      className="h-12 w-12 rounded-full object-cover ring-2 ring-sky-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-semibold text-slate-900 truncate">{creator.name}</span>
                        {creator.verified && <BadgeCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">@{creator.handle}</p>
                    </div>
                  </button>
                  <p className="text-xs text-slate-600 line-clamp-2">{creator.headline}</p>
                  <button
                    type="button"
                    onClick={() => onFollowToggle(creator.uid)}
                    className={`mt-auto w-full py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      isFollowing
                        ? 'bg-sky-50 text-sky-700 border border-sky-200'
                        : 'btn-sky'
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

      {/* Trending Posts & Reels Grid */}
      {(tab === 'all' || tab === 'posts' || tab === 'reels') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              {activeTag ? `#${activeTag} Discoveries` : 'Trending Posts & Reels'}
            </h3>
            <span className="text-xs text-slate-400">
              {tab === 'reels' ? filteredVideos.length : filteredPosts.length + (tab === 'all' ? filteredVideos.length : 0)} items
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 sm:gap-2 auto-rows-[125px] sm:auto-rows-[190px] grid-flow-dense">
            {(tab === 'all' || tab === 'posts') &&
              filteredPosts.map((post, idx) => {
                const isTall = tab === 'all' && idx % 7 === 2;
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => openLightbox(post)}
                    className={`group relative rounded-xl sm:rounded-2xl overflow-hidden bg-slate-100 text-left ${
                      isTall ? 'row-span-2' : ''
                    }`}
                  >
                    {post.media[0]?.type === 'video' ? (
                      <video
                        src={post.media[0].url}
                        className={`w-full h-full object-cover ig-filter-${post.filterPreset || 'normal'}`}
                        muted
                      />
                    ) : (
                      <img
                        src={post.media[0]?.url}
                        alt={post.caption.slice(0, 60)}
                        className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ig-filter-${
                          post.filterPreset || 'normal'
                        }`}
                      />
                    )}
                    {post.media.length > 1 && (
                      <span className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-slate-900/60 text-white backdrop-blur-sm">
                        <Layers className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-bold">
                      <span className="flex items-center gap-1">
                        <Heart className="h-4 w-4 fill-white" />
                        {post.likesCount}
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageCircle className="h-4 w-4 fill-white" />
                        {post.commentsCount}
                      </span>
                    </div>
                  </button>
                );
              })}

            {(tab === 'all' || tab === 'reels') &&
              filteredVideos.map((vid, idx) => {
                const isTall = tab === 'all' || idx % 4 === 0;
                return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={onOpenReels}
                    className={`group relative rounded-xl sm:rounded-2xl overflow-hidden bg-slate-100 text-left ${
                      isTall ? 'row-span-2' : ''
                    }`}
                  >
                    <img
                      src={vid.posterUrl || vid.authorAvatarUrl}
                      alt={vid.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-full bg-slate-950/65 text-white text-[10px] font-semibold flex items-center gap-1 backdrop-blur-sm">
                      <Film className="h-3 w-3" />
                      Reel
                    </span>
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex flex-col justify-end p-2.5 text-white">
                      <p className="text-xs font-semibold line-clamp-2">{vid.title}</p>
                      <div className="flex items-center gap-2 text-[11px] mt-0.5 text-white/85">
                        <span>{vid.authorName}</span>
                        <span>· {vid.likesCount} likes</span>
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Interactive 2-Column Instagram Lightbox Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="surface-sky-card max-w-3xl w-full rounded-3xl overflow-hidden shadow-2xl grid md:grid-cols-2 max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Media Stage */}
            <div className="relative bg-slate-950 aspect-square md:aspect-auto md:min-h-[420px] flex items-center justify-center">
              {selectedPost.media[lightboxSlideIdx]?.type === 'video' ? (
                <video
                  src={selectedPost.media[lightboxSlideIdx].url}
                  controls
                  className={`w-full h-full object-cover ig-filter-${selectedPost.filterPreset || 'normal'}`}
                />
              ) : (
                <img
                  src={selectedPost.media[lightboxSlideIdx]?.url || selectedPost.media[0]?.url}
                  alt={selectedPost.caption}
                  className={`w-full h-full object-cover ig-filter-${selectedPost.filterPreset || 'normal'}`}
                />
              )}
              {selectedPost.media.length > 1 && (
                <>
                  {lightboxSlideIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setLightboxSlideIdx((i) => i - 1)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/85 text-slate-900 flex items-center justify-center shadow"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}
                  {lightboxSlideIdx < selectedPost.media.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setLightboxSlideIdx((i) => i + 1)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/85 text-slate-900 flex items-center justify-center shadow"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Right Interactive Panel */}
            <div className="p-5 flex flex-col gap-3 max-h-[88vh] bg-white dark:bg-[#122036]">
              <div className="flex items-center justify-between pb-2.5 border-b border-sky-100 dark:border-[#274169]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPost(null);
                      onOpenProfile(selectedPost.ownerId);
                    }}
                    className="flex items-center gap-2.5 text-left min-w-0"
                  >
                    <img
                      src={selectedPost.authorAvatarUrl || '/src/assets/images/founder_video_climate_1798274688820.jpg'}
                      alt={selectedPost.authorName}
                      className="h-9 w-9 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        @{selectedPost.authorHandle}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{selectedPost.location || selectedPost.authorName}</p>
                    </div>
                  </button>
                  {currentUser?.uid !== selectedPost.ownerId && (
                    <button
                      type="button"
                      onClick={() => onFollowToggle(selectedPost.ownerId)}
                      className="text-xs font-bold text-sky-600 hover:text-sky-700 ml-1 shrink-0"
                    >
                      {followingIds.includes(selectedPost.ownerId) ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPost(null)}
                  className="p-1.5 rounded-full hover:bg-sky-50 text-slate-500"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {selectedPost.caption}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPost.hashtags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setSelectedPost(null);
                        selectHashtag(tag);
                      }}
                      className="text-xs text-sky-600 bg-sky-50 px-2.5 py-0.5 rounded-full font-medium"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
                {(commentsByPost[selectedPost.id] || []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-sky-100/70">
                    {(commentsByPost[selectedPost.id] || []).map((c) => (
                      <div key={c.id} className="text-xs flex justify-between gap-2">
                        <p className="text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white mr-1.5">
                            {c.authorName}
                          </span>
                          {c.text}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(c.createdAtMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Bar */}
              <div className="pt-2.5 border-t border-sky-100 dark:border-[#274169] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleLightboxLike(selectedPost)}
                      className={likedPostIds.has(selectedPost.id) ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'}
                    >
                      <Heart className={`h-5 w-5 ${likedPostIds.has(selectedPost.id) ? 'fill-rose-500' : ''}`} />
                    </button>
                    {onShareToDm && (
                      <button
                        type="button"
                        onClick={() =>
                          onShareToDm({
                            kind: 'post',
                            id: selectedPost.id,
                            title: selectedPost.caption.slice(0, 80) || selectedPost.authorName,
                            imageUrl: selectedPost.media[0]?.url,
                            ownerHandle: selectedPost.authorHandle,
                          })
                        }
                        className="text-slate-700 dark:text-slate-200 hover:text-sky-600"
                      >
                        <Send className="h-5 w-5" />
                      </button>
                    )}
                  </div>
                  {onToggleSavePost && (
                    <button
                      type="button"
                      onClick={() => onToggleSavePost(selectedPost)}
                      className={savedPostIds.has(selectedPost.id) ? 'text-sky-600' : 'text-slate-700 dark:text-slate-200'}
                    >
                      <Bookmark className={`h-5 w-5 ${savedPostIds.has(selectedPost.id) ? 'fill-sky-600' : ''}`} />
                    </button>
                  )}
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {selectedPost.hideLikeCount
                    ? 'Liked by builders on Meridian'
                    : `${selectedPost.likesCount} likes`}
                </p>

                {currentUser && !selectedPost.commentsDisabled && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSubmitLightboxComment(selectedPost);
                        }
                      }}
                      placeholder="Add a comment…"
                      className="flex-1 rounded-full bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs outline-none focus:border-sky-500 text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitLightboxComment(selectedPost)}
                      disabled={!commentDraft.trim()}
                      className="text-xs font-bold text-sky-600 disabled:opacity-40"
                    >
                      Post
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
