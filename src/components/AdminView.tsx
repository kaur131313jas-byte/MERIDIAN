import { useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { SafetyReportRecord } from '../shared/types';
import {
  type AdminOverview,
  adminRemoveContent,
  adminSetReportStatus,
  adminVerifyInvestor,
  adminVerifyUser,
  fetchAdminOverview,
  moderateWithAi,
} from '../lib/ecosystemApi';

interface AdminViewProps {
  onToast: (msg: string) => void;
}

type AdminTab = 'overview' | 'verification' | 'reports' | 'content' | 'audit';
type ContentCategory = 'posts' | 'videos' | 'launches' | 'services';

export function AdminView({ onToast }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [contentCat, setContentCat] = useState<ContentCategory>('posts');
  const [contentQuery, setContentQuery] = useState('');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  // Advisory AI moderation sandbox
  const [modType, setModType] = useState('post');
  const [modText, setModText] = useState('');
  const [modBusy, setModBusy] = useState(false);
  const [modError, setModError] = useState('');
  const [modResult, setModResult] = useState<{
    riskLevel: 'low' | 'medium' | 'high';
    flags: string[];
    recommendation: 'approve' | 'review' | 'hold';
    reasoning: string;
  } | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
    } catch (err) {
      setOverview(null);
      setError(err instanceof Error ? err.message : 'Admin access denied.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleToggleUserVerify = async (uid: string, verified: boolean) => {
    try {
      const updated = await adminVerifyUser(uid, verified);
      setOverview((prev) =>
        prev ? { ...prev, users: prev.users.map((u) => (u.uid === uid ? updated : u)) } : prev
      );
      onToast(verified ? 'User marked verified.' : 'Verification removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update user.');
    }
  };

  const handleToggleInvestorVerify = async (id: string, verified: boolean) => {
    try {
      const updated = await adminVerifyInvestor(id, verified);
      setOverview((prev) =>
        prev
          ? { ...prev, investors: prev.investors.map((i) => (i.id === id ? updated : i)) }
          : prev
      );
      onToast(verified ? 'Investor marked verified.' : 'Investor verification removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update investor.');
    }
  };

  const handleReportStatus = async (id: string, status: SafetyReportRecord['status']) => {
    try {
      const updated = await adminSetReportStatus(id, status);
      setOverview((prev) =>
        prev ? { ...prev, reports: prev.reports.map((r) => (r.id === id ? updated : r)) } : prev
      );
      onToast(`Report marked ${status}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update report.');
    }
  };

  const handleRemoveContent = async (type: 'post' | 'video' | 'service' | 'launch', id: string) => {
    try {
      await adminRemoveContent(type, id);
      setPendingDelete(null);
      onToast(`Removed ${type}.`);
      void loadOverview();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not remove content.');
    }
  };

  const runModerationCheck = async (contentType: string, text: string) => {
    if (!text.trim()) return;
    setModBusy(true);
    setModError('');
    setModResult(null);
    try {
      const res = await moderateWithAi({ contentType, text: text.trim() });
      setModResult(res);
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'AI moderation unavailable.');
    } finally {
      setModBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto surface-sky-card rounded-2xl p-10 text-center text-sm text-[#4b6584]">
        Verifying administrator access…
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="max-w-xl mx-auto surface-sky-card rounded-2xl p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto text-rose-600">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display font-bold text-lg text-[#0f2744] dark:text-white">Administrator Access Required</h2>
        <p className="text-xs text-[#4b6584] dark:text-slate-300 leading-relaxed">
          {error || 'Sign in with the verified administrator Google account to view platform moderation, verification controls, and audit logs.'}
        </p>
      </div>
    );
  }

  const statEntries = Object.entries(overview.stats);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="surface-sky-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1.5 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Meridian Admin Control Center
          </p>
          <h2 className="font-display font-bold text-2xl text-[#0f2744] dark:text-white tracking-tight">
            Operations, Verification &amp; Moderation
          </h2>
          <p className="text-xs text-[#4b6584] dark:text-slate-300 mt-1">
            Server-verified administrator view displaying live store metrics and immutable audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-sky-50/80 dark:bg-[#14233a] p-1 rounded-xl border border-sky-200/80 dark:border-[#274169]">
          {([
            { id: 'overview', label: 'Overview', icon: Activity },
            { id: 'verification', label: 'Verification', icon: Users },
            { id: 'content', label: 'Content', icon: Trash2 },
            { id: 'reports', label: `Reports (${overview.reports.length})`, icon: ShieldAlert },
            { id: 'audit', label: `Audit Log (${overview.auditLogs.length})`, icon: ShieldCheck },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'text-[#334e68] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/5'
              }`}
            >
              <t.icon className="w-3.5 h-3.5 shrink-0" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {statEntries.map(([key, value]) => (
            <div key={key} className="surface-sky-card rounded-2xl p-4 space-y-1">
              <p className="text-[11px] font-semibold text-[#64748b] uppercase tracking-wider">
                {key.replace(/([A-Z])/g, ' $1')}
              </p>
              <p className="font-display font-bold text-2xl text-[#0f2744] dark:text-white tabular-nums">
                {Number(value).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'verification' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="surface-sky-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
              Members ({overview.users.length})
            </h3>
            <div className="divide-y divide-sky-100 dark:divide-[#213758] max-h-[420px] overflow-y-auto">
              {overview.users.map((u) => (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0f2744] dark:text-white truncate inline-flex items-center gap-1">
                      {u.name}
                      {u.verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                    </p>
                    <p className="text-[#64748b] truncate">@{u.handle} · {u.entrepreneurRole || u.industry || 'Member'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleUserVerify(u.uid, !u.verified)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 border transition-colors ${
                      u.verified
                        ? 'border-sky-200 text-[#4b6584] hover:border-rose-300 hover:text-rose-600'
                        : 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    {u.verified ? 'Unverify' : 'Verify'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-sky-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
              Investor Profiles ({overview.investors.length})
            </h3>
            {overview.investors.length === 0 ? (
              <p className="text-xs text-[#4b6584]">No user-submitted investor profiles yet.</p>
            ) : (
              <div className="divide-y divide-sky-100 dark:divide-[#213758] max-h-[420px] overflow-y-auto">
                {overview.investors.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0f2744] dark:text-white truncate inline-flex items-center gap-1">
                        {inv.name}
                        {inv.verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                      </p>
                      <p className="text-[#64748b] truncate">{inv.role} · {inv.firm}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleInvestorVerify(inv.id, !inv.verified)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 border transition-colors ${
                        inv.verified
                          ? 'border-sky-200 text-[#4b6584] hover:text-rose-600'
                          : 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                      }`}
                    >
                      {inv.verified ? 'Unverify' : 'Verify'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-5">
          {/* Advisory AI Moderation Review */}
          <div className="surface-sky-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" />
              AI-Assisted Content Review (Advisory)
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={modType}
                onChange={(e) => setModType(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]"
              >
                <option value="post">Post</option>
                <option value="comment">Comment</option>
                <option value="message">Message</option>
                <option value="listing">Marketplace Listing</option>
              </select>
              <input
                value={modText}
                onChange={(e) => setModText(e.target.value)}
                placeholder="Paste reported text for spam, scam, or abuse screening…"
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]"
              />
              <button
                type="button"
                disabled={modBusy || !modText.trim()}
                onClick={() => void runModerationCheck(modType, modText)}
                className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 shrink-0"
              >
                {modBusy ? 'Analyzing…' : 'Analyze'}
              </button>
            </div>
            {modError && <p className="text-xs text-rose-600">{modError}</p>}
            {modResult && (
              <div className="rounded-xl bg-sky-50/70 dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] p-4 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-bold text-[#0f2744] dark:text-white">
                    Risk: <span className={modResult.riskLevel === 'high' ? 'text-rose-600' : modResult.riskLevel === 'medium' ? 'text-amber-600' : 'text-emerald-600'}>{modResult.riskLevel.toUpperCase()}</span>
                  </span>
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    Recommendation: {modResult.recommendation.toUpperCase()}
                  </span>
                </div>
                {modResult.flags.length > 0 && (
                  <p className="text-[#4b6584] dark:text-slate-300">Flags: {modResult.flags.join(', ')}</p>
                )}
                <p className="text-[#334e68] dark:text-slate-200 leading-relaxed">{modResult.reasoning}</p>
              </div>
            )}
          </div>

          {/* Reports Queue */}
          <div className="surface-sky-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
              Safety Reports Queue ({overview.reports.length})
            </h3>
            {overview.reports.length === 0 ? (
              <p className="text-xs text-[#4b6584]">No reports submitted yet.</p>
            ) : (
              <div className="divide-y divide-sky-100 dark:divide-[#213758]">
                {overview.reports.map((rep) => {
                  const deletable = rep.targetType === 'post' || rep.targetType === 'video';
                  const delKey = `${rep.targetType}:${rep.targetId}`;
                  return (
                    <div key={rep.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
                      <div className="space-y-1 min-w-0">
                        <p className="font-semibold text-[#0f2744] dark:text-white">
                          [{rep.targetType}] {rep.reason}
                        </p>
                        <p className="text-[#4b6584] dark:text-slate-300">{rep.details || 'No additional notes.'}</p>
                        <p className="text-[11px] text-[#64748b] tabular-nums">
                          Target ID: {rep.targetId} · {new Date(rep.createdAtMs).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={rep.status}
                          onChange={(e) => void handleReportStatus(rep.id, e.target.value as SafetyReportRecord['status'])}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-xs font-semibold"
                        >
                          <option value="open">Open</option>
                          <option value="reviewed">Reviewed</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setModType(rep.targetType);
                            setModText(`${rep.reason}\n${rep.details}`);
                            void runModerationCheck(rep.targetType, `${rep.reason}\n${rep.details}`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-200 text-sky-600 hover:bg-sky-50 text-[11px] font-semibold"
                        >
                          AI Check
                        </button>
                        {deletable && (
                          pendingDelete === delKey ? (
                            <button
                              type="button"
                              onClick={() => void handleRemoveContent(rep.targetType as 'post' | 'video', rep.targetId)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              Confirm Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(delKey)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              aria-label="Remove reported content"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'content' && (
        <div className="surface-sky-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-sky-50/80 dark:bg-[#14233a] p-1 rounded-xl border border-sky-200/80 dark:border-[#274169]">
              {([
                { id: 'posts', label: `Posts (${overview.posts?.length || 0})` },
                { id: 'videos', label: `Reels (${overview.videos?.length || 0})` },
                { id: 'launches', label: `Launches (${overview.launches?.length || 0})` },
                { id: 'services', label: `Services (${overview.services?.length || 0})` },
              ] as const).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setContentCat(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    contentCat === c.id
                      ? 'bg-sky-600 text-white'
                      : 'text-[#334e68] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/5'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <input
              value={contentQuery}
              onChange={(e) => setContentQuery(e.target.value)}
              placeholder="Filter content…"
              className="px-3 py-1.5 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            />
          </div>

          <div className="divide-y divide-sky-100 dark:divide-[#213758] max-h-[520px] overflow-y-auto">
            {contentCat === 'posts' &&
              (overview.posts || [])
                .filter((p) => !contentQuery.trim() || `${p.authorName} ${p.caption}`.toLowerCase().includes(contentQuery.toLowerCase()))
                .map((p) => {
                  const delKey = `post:${p.id}`;
                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f2744] dark:text-white truncate">{p.authorName} (@{p.authorHandle})</p>
                        <p className="text-[#4b6584] dark:text-slate-300 line-clamp-1">{p.caption || 'Media post'}</p>
                      </div>
                      {pendingDelete === delKey ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => void handleRemoveContent('post', p.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold">Confirm</button>
                          <button type="button" onClick={() => setPendingDelete(null)} className="px-2 py-1 rounded-lg border border-sky-200 text-[#4b6584]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPendingDelete(delKey)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0" aria-label="Remove post"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  );
                })}

            {contentCat === 'videos' &&
              (overview.videos || [])
                .filter((v) => !contentQuery.trim() || `${v.authorName} ${v.title}`.toLowerCase().includes(contentQuery.toLowerCase()))
                .map((v) => {
                  const delKey = `video:${v.id}`;
                  return (
                    <div key={v.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f2744] dark:text-white truncate">{v.title}</p>
                        <p className="text-[#4b6584] dark:text-slate-300 truncate">{v.authorName} · {v.industry}</p>
                      </div>
                      {pendingDelete === delKey ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => void handleRemoveContent('video', v.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold">Confirm</button>
                          <button type="button" onClick={() => setPendingDelete(null)} className="px-2 py-1 rounded-lg border border-sky-200 text-[#4b6584]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPendingDelete(delKey)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0" aria-label="Remove reel"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  );
                })}

            {contentCat === 'launches' &&
              (overview.launches || [])
                .filter((l) => !contentQuery.trim() || `${l.title} ${l.ownerName}`.toLowerCase().includes(contentQuery.toLowerCase()))
                .map((l) => {
                  const delKey = `launch:${l.id}`;
                  return (
                    <div key={l.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f2744] dark:text-white truncate">{l.title}</p>
                        <p className="text-[#4b6584] dark:text-slate-300 truncate">{l.ownerName} · {l.category} · {l.tagline}</p>
                      </div>
                      {pendingDelete === delKey ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => void handleRemoveContent('launch', l.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold">Confirm</button>
                          <button type="button" onClick={() => setPendingDelete(null)} className="px-2 py-1 rounded-lg border border-sky-200 text-[#4b6584]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPendingDelete(delKey)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0" aria-label="Remove launch"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  );
                })}

            {contentCat === 'services' &&
              (overview.services || [])
                .filter((s) => !contentQuery.trim() || `${s.title} ${s.sellerName}`.toLowerCase().includes(contentQuery.toLowerCase()))
                .map((s) => {
                  const delKey = `service:${s.id}`;
                  return (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f2744] dark:text-white truncate">{s.title}</p>
                        <p className="text-[#4b6584] dark:text-slate-300 truncate">{s.sellerName} · ${s.priceUsd} · {s.category}</p>
                      </div>
                      {pendingDelete === delKey ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => void handleRemoveContent('service', s.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold">Confirm</button>
                          <button type="button" onClick={() => setPendingDelete(null)} className="px-2 py-1 rounded-lg border border-sky-200 text-[#4b6584]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPendingDelete(delKey)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0" aria-label="Remove service"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  );
                })}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="surface-sky-card rounded-2xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
            Administrator Audit Log ({overview.auditLogs.length})
          </h3>
          {overview.auditLogs.length === 0 ? (
            <p className="text-xs text-[#4b6584]">No administrative actions recorded yet.</p>
          ) : (
            <div className="divide-y divide-sky-100 dark:divide-[#213758] max-h-[500px] overflow-y-auto">
              {overview.auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#0f2744] dark:text-white">{log.action}</span>{' '}
                    <span className="text-[#4b6584] dark:text-slate-300">— {log.details}</span>
                    <p className="text-[11px] text-[#64748b]">{log.actorEmail} · {log.targetType}:{log.targetId}</p>
                  </div>
                  <span className="text-[11px] text-[#64748b] tabular-nums shrink-0">
                    {new Date(log.createdAtMs).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
