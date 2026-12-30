import { useMemo, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  CalendarClock,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Repeat2,
  Send,
  Share2,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AmbitionVideo,
  ProfileAnalyticsRecord,
  SocialPost,
  UserProfile,
} from '../shared/types';
import { deletePost, editPost, generateAiCaptionDraft } from '../lib/dataService';

interface CreatorStudioViewProps {
  currentUser: UserProfile | null;
  posts: SocialPost[];
  videos: AmbitionVideo[];
  followerCount: number;
  followingCount: number;
  analytics: ProfileAnalyticsRecord | null;
  onOpenFeed: (draftCaption?: string) => void;
  onOpenRecorder: () => void;
  onRequireAuth: () => void;
}

export function CreatorStudioView({
  currentUser,
  posts,
  videos,
  followerCount,
  followingCount,
  analytics,
  onOpenFeed,
  onOpenRecorder,
  onRequireAuth,
}: CreatorStudioViewProps) {
  const [studioTab, setStudioTab] = useState<'analytics' | 'drafts'>('analytics');
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [publishedIds, setPublishedIds] = useState<Set<string>>(new Set());
  const [statusNotice, setStatusNotice] = useState('');
  const [copilotTopic, setCopilotTopic] = useState('');
  const [copilotTone, setCopilotTone] = useState<'Founder Story' | 'Product Launch' | 'Tactical Playbook' | 'Community Question'>('Founder Story');
  const [copilotType, setCopilotType] = useState<'post' | 'reel'>('post');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState('');
  const [copilotDraft, setCopilotDraft] = useState<{ caption: string; hashtags: string[]; hook: string } | null>(null);

  const myPosts = useMemo(
    () =>
      currentUser
        ? posts.filter((p) => p.ownerId === currentUser.uid && !removedIds.has(p.id))
        : [],
    [posts, currentUser, removedIds]
  );

  const publishedPosts = useMemo(
    () =>
      myPosts.filter(
        (p) => (p.status || 'published') === 'published' || publishedIds.has(p.id)
      ),
    [myPosts, publishedIds]
  );

  const draftAndScheduled = useMemo(
    () =>
      myPosts.filter(
        (p) =>
          (p.status === 'draft' || p.status === 'scheduled') &&
          !publishedIds.has(p.id)
      ),
    [myPosts, publishedIds]
  );

  const myVideos = useMemo(
    () => (currentUser ? videos.filter((v) => v.ownerId === currentUser.uid) : []),
    [videos, currentUser]
  );

  const stats = useMemo(() => {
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
    const reposts =
      publishedPosts.reduce((s, p) => s + (p.repostsCount || 0), 0) ||
      analytics?.totalReposts ||
      0;
    const reelViews = myVideos.reduce((s, v) => s + (v.viewsCount || 0), 0);
    const postViews = publishedPosts.reduce((s, p) => s + (p.viewsCount || 0), 0);
    const trackedViews = (analytics?.profileViews || 0) + reelViews + postViews;
    const totalEngagements = likes + comments + saves + shares + reposts;
    const engagementRate =
      trackedViews > 0 ? Math.min(100, (totalEngagements / trackedViews) * 100) : 0;

    return {
      likes,
      comments,
      saves,
      shares,
      reposts,
      reelViews,
      postViews,
      trackedViews,
      totalEngagements,
      engagementRate,
    };
  }, [publishedPosts, myVideos, analytics]);

  const engagementMix = useMemo(() => {
    const total = Math.max(1, stats.likes + stats.comments + stats.reposts + stats.saves);
    return [
      { label: 'Likes', count: stats.likes, pct: Math.round((stats.likes / total) * 100), barClass: 'from-rose-500 to-pink-500' },
      { label: 'Comments', count: stats.comments, pct: Math.round((stats.comments / total) * 100), barClass: 'from-sky-500 to-blue-600' },
      { label: 'Reposts', count: stats.reposts, pct: Math.round((stats.reposts / total) * 100), barClass: 'from-emerald-500 to-teal-600' },
      { label: 'Saves', count: stats.saves, pct: Math.round((stats.saves / total) * 100), barClass: 'from-indigo-500 to-violet-600' },
    ];
  }, [stats]);

  const audienceBreakdown = useMemo(() => {
    const tagCounts = new Map<string, number>();
    for (const p of publishedPosts) {
      for (const h of p.hashtags) {
        tagCounts.set(`#${h}`, (tagCounts.get(`#${h}`) || 0) + p.likesCount + p.savesCount + (p.repostsCount || 0) + 1);
      }
    }
    for (const v of myVideos) {
      for (const t of v.tags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + v.likesCount + v.savesCount + 1);
      }
    }
    const items = Array.from(tagCounts.entries())
      .map(([label, score]) => ({ label, score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    const max = Math.max(1, ...items.map((i) => i.score));
    return items.map((i) => ({ ...i, pct: Math.round((i.score / max) * 100) }));
  }, [publishedPosts, myVideos]);

  const combinedContent = useMemo(() => {
    const pRows = publishedPosts.map((p) => ({
      id: p.id,
      type: p.postKind === 'carousel' ? 'Carousel' : p.postKind === 'video' ? 'Video Post' : 'Image Post',
      title: p.caption.slice(0, 56) || 'Untitled Post',
      likes: p.likesCount,
      comments: p.commentsCount,
      reposts: p.repostsCount || 0,
      saves: p.savesCount,
      shares: p.sharesCount,
      views: p.viewsCount || 0,
    }));
    const vRows = myVideos.map((v) => ({
      id: v.id,
      type: 'Reel',
      title: v.title.slice(0, 56),
      likes: v.likesCount,
      comments: v.commentsCount,
      reposts: 0,
      saves: v.savesCount,
      shares: 0,
      views: v.viewsCount || 0,
    }));
    return [...pRows, ...vRows].sort((a, b) => b.likes + b.reposts + b.saves - (a.likes + a.reposts + a.saves));
  }, [publishedPosts, myVideos]);

  const handleExportCsv = () => {
    const headers = ['Title', 'Type', 'Likes', 'Comments', 'Reposts', 'Saves', 'Shares', 'TrackedViews'];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = combinedContent.map((r) =>
      [r.title, r.type, r.likes, r.comments, r.reposts, r.saves, r.shares, r.views].map(escape).join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice('Analytics CSV downloaded.');
  };

  const handleGenerateCopilotDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = copilotTopic.trim();
    if (!topic) {
      setCopilotError('Enter a topic, milestone, or launch angle first.');
      return;
    }
    setCopilotLoading(true);
    setCopilotError('');
    try {
      const res = await generateAiCaptionDraft({
        topic,
        tone: copilotTone,
        type: copilotType,
      });
      setCopilotDraft(res);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Could not generate AI draft.');
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleCopyCopilotDraft = async () => {
    if (!copilotDraft) return;
    const tags = copilotDraft.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ');
    const fullText = [copilotDraft.caption, tags].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(fullText);
      setStatusNotice('AI caption draft copied to clipboard.');
    } catch {
      setStatusNotice('Could not access clipboard.');
    }
  };

  const handlePublishNow = async (post: SocialPost) => {
    if (!currentUser) return;
    await editPost(post.id, currentUser.uid, { status: 'published' });
    setPublishedIds((prev) => new Set([...Array.from(prev), post.id]));
    setStatusNotice('Post published now.');
  };

  const handleDeleteDraft = async (post: SocialPost) => {
    if (!currentUser) return;
    await deletePost(post.id, currentUser.uid);
    setRemovedIds((prev) => new Set([...Array.from(prev), post.id]));
    setStatusNotice('Draft deleted.');
  };

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto surface-sky-card rounded-3xl p-10 text-center space-y-4">
        <BarChart3 className="h-10 w-10 text-sky-600 mx-auto" />
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Creator Studio</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Sign in to unlock post &amp; reel analytics, drafts, scheduled posts, and CSV reporting.
        </p>
        <button type="button" onClick={onRequireAuth} className="btn-sky px-6 py-2.5 rounded-xl text-sm font-semibold">
          Sign In to Continue
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pb-16 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Creator Studio</h2>
          <p className="text-sm text-slate-500">
            Tracked engagement, drafts, and scheduled publishing for your posts and reels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-slate-700 text-xs font-semibold hover:bg-sky-50 flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5 text-sky-600" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onOpenFeed()}
            className="px-4 py-2 rounded-xl border border-sky-200 bg-white text-sky-700 text-xs font-semibold hover:bg-sky-50 flex items-center gap-1.5"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            New Post
          </button>
          <button
            type="button"
            onClick={onOpenRecorder}
            className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Record Reel
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-4 py-2 flex items-center justify-between">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice('')} className="text-sky-600 font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Studio Tabs */}
      <div className="inline-flex items-center gap-1 bg-sky-50 p-1 rounded-xl border border-sky-200">
        <button
          type="button"
          onClick={() => setStudioTab('analytics')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            studioTab === 'analytics' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Analytics Overview
        </button>
        <button
          type="button"
          onClick={() => setStudioTab('drafts')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
            studioTab === 'drafts' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Drafts &amp; Scheduled ({draftAndScheduled.length})
        </button>
      </div>

      {studioTab === 'drafts' ? (
        <div className="surface-sky-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-sky-600" />
            Drafts &amp; Scheduled Posts
          </h3>
          {draftAndScheduled.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No drafts or scheduled posts</p>
              <p className="text-xs text-slate-500">
                Choose &ldquo;Save as Draft&rdquo; or &ldquo;Schedule for Later&rdquo; in the feed post composer to manage content here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-sky-100">
              {draftAndScheduled.map((item) => (
                <div key={item.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.caption || 'Untitled post'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.status === 'scheduled' && item.scheduledForMs
                        ? `Scheduled for ${new Date(item.scheduledForMs).toLocaleString()}`
                        : 'Saved draft'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePublishNow(item)}
                      className="btn-sky px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Send className="h-3 w-3" /> Publish Now
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(item)}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      aria-label="Delete draft"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              { label: 'Tracked Views', value: stats.trackedViews.toLocaleString(), icon: Eye, tone: 'text-sky-600 bg-sky-50' },
              { label: 'Engagement Rate', value: `${stats.engagementRate.toFixed(1)}%`, icon: TrendingUp, tone: 'text-emerald-600 bg-emerald-50' },
              { label: 'Total Likes', value: stats.likes.toLocaleString(), icon: Heart, tone: 'text-rose-600 bg-rose-50' },
              { label: 'Followers / Following', value: `${followerCount} / ${followingCount}`, icon: Users, tone: 'text-indigo-600 bg-indigo-50' },
            ].map((card) => (
              <div key={card.label} className="surface-sky-card rounded-2xl p-4 space-y-2">
                <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${card.tone}`}>
                  <card.icon className="h-4 w-4" />
                </div>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{card.value}</p>
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
              </div>
            ))}
          </div>

          {/* Secondary Engagement Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="surface-sky-card rounded-2xl p-4 flex items-center gap-3">
              <MessageCircle className="h-5 w-5 text-sky-600 shrink-0" />
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{stats.comments}</p>
                <p className="text-xs text-slate-500">Comments</p>
              </div>
            </div>
            <div className="surface-sky-card rounded-2xl p-4 flex items-center gap-3">
              <Repeat2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{stats.reposts}</p>
                <p className="text-xs text-slate-500">Reposts</p>
              </div>
            </div>
            <div className="surface-sky-card rounded-2xl p-4 flex items-center gap-3">
              <Bookmark className="h-5 w-5 text-sky-600 shrink-0" />
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{stats.saves}</p>
                <p className="text-xs text-slate-500">Saves</p>
              </div>
            </div>
            <div className="surface-sky-card rounded-2xl p-4 flex items-center gap-3">
              <Share2 className="h-5 w-5 text-sky-600 shrink-0" />
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{stats.shares}</p>
                <p className="text-xs text-slate-500">Shares</p>
              </div>
            </div>
          </div>

          {/* AI Content Copilot */}
          <div className="surface-sky-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  AI Content Copilot
                </h3>
              </div>
              <div className="inline-flex items-center gap-1 bg-sky-50 p-1 rounded-xl border border-sky-200">
                {(['post', 'reel'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setCopilotType(kind)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      copilotType === kind ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </div>
            <form onSubmit={handleGenerateCopilotDraft} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={copilotTopic}
                onChange={(e) => setCopilotTopic(e.target.value)}
                placeholder="What are you announcing or sharing? (e.g., Q2 climate hardware pilot results)"
                className="sm:col-span-6 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <select
                value={copilotTone}
                onChange={(e) => setCopilotTone(e.target.value as typeof copilotTone)}
                aria-label="Caption tone"
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="Founder Story">Founder Story</option>
                <option value="Product Launch">Product Launch</option>
                <option value="Tactical Playbook">Tactical Playbook</option>
                <option value="Community Question">Community Question</option>
              </select>
              <button
                type="submit"
                disabled={copilotLoading}
                className="sm:col-span-3 btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {copilotLoading ? 'Generating...' : 'Generate Draft'}
              </button>
            </form>
            {copilotError && (
              <p className="text-xs text-rose-600 font-medium">{copilotError}</p>
            )}
            {copilotDraft && (
              <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 space-y-3">
                {copilotDraft.hook && (
                  <p className="text-xs font-semibold text-sky-900">
                    Opening hook: {copilotDraft.hook}
                  </p>
                )}
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {copilotDraft.caption}
                </p>
                {copilotDraft.hashtags.length > 0 && (
                  <p className="text-xs font-medium text-sky-700">
                    {copilotDraft.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyCopilotDraft()}
                    className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-slate-700 text-xs font-semibold hover:bg-sky-50 inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tags = copilotDraft.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ');
                      onOpenFeed([copilotDraft.caption, tags].filter(Boolean).join('\n\n'));
                    }}
                    className="btn-sky px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Open in Post Composer
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            {/* Content Performance Table */}
            <div className="lg:col-span-2 surface-sky-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Film className="h-4 w-4 text-sky-600" />
                  Content Performance ({combinedContent.length})
                </h3>
                <span className="text-[11px] text-slate-400">Real tracked counts only</span>
              </div>
              {combinedContent.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No published content yet</p>
                  <p className="text-xs text-slate-500">
                    Publish a post, carousel, or reel to see tracked engagement statistics here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-sky-100 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Content</th>
                        <th className="py-2 px-2 font-semibold">Type</th>
                        <th className="py-2 px-2 font-semibold text-right">Likes</th>
                        <th className="py-2 px-2 font-semibold text-right">Comments</th>
                        <th className="py-2 px-2 font-semibold text-right">Reposts</th>
                        <th className="py-2 px-2 font-semibold text-right">Saves</th>
                        <th className="py-2 pl-2 font-semibold text-right">Views</th>
                      </tr>
                    </thead>
                    <tbody>
                      {combinedContent.map((row) => (
                        <tr key={row.id} className="border-b border-sky-50 text-slate-700 dark:text-slate-300">
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white max-w-[220px] truncate">
                            {row.title}
                          </td>
                          <td className="py-2.5 px-2 text-sky-700 font-semibold text-[11px]">
                            {row.type}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{row.likes}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{row.comments}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{row.reposts}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{row.saves}</td>
                          <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                            {row.views}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Engagement Breakdown & Topic Affinity */}
            <div className="space-y-5">
              <div className="surface-sky-card rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-sky-600" />
                  Engagement Breakdown
                </h3>
                <div className="space-y-2.5">
                  {engagementMix.map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                        <span className="text-slate-500 tabular-nums">
                          {item.count} ({item.pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-sky-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${item.barClass}`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-sky-card rounded-3xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-sky-600" />
                  Topic Affinity
                </h3>
                <p className="text-xs text-slate-500">
                  Hashtags and topics receiving the most tracked interaction on your content.
                </p>
                {audienceBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Add #hashtags to your posts to track audience affinity.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {audienceBreakdown.map((item) => (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                          <span className="text-slate-500 tabular-nums">{item.score} pts</span>
                        </div>
                        <div className="h-2 rounded-full bg-sky-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600"
                            style={{ width: `${item.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
