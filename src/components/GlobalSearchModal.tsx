import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  FileText,
  FolderKanban,
  Globe2,
  Landmark,
  Rocket,
  Search,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { AppSection } from '../shared/types';
import { type GlobalSearchResult, runGlobalSearch } from '../lib/ecosystemApi';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenProfile: (uid: string) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  onNavigate,
  onOpenProfile,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setLoading(false);
      setError('');
      return;
    }
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      runGlobalSearch(trimmed)
        .then(setResults)
        .catch((err) => setError(err instanceof Error ? err.message : 'Search failed.'))
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const totalCount = results
    ? results.people.length +
      results.posts.length +
      results.projects.length +
      results.launches.length +
      results.investors.length +
      results.opportunities.length +
      results.services.length +
      results.communities.length +
      results.events.length +
      results.learning.length
    : 0;

  const jump = (section: AppSection) => {
    onNavigate(section);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0f2744]/50 backdrop-blur-sm flex items-start justify-center pt-16 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#0f1b2d] border border-sky-200 dark:border-[#274169] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-sky-100 dark:border-[#213758]">
          <Search className="w-4 h-4 text-sky-500 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, posts, startups, investors, opportunities, services, guides…"
            className="flex-1 bg-transparent text-sm text-[#0f2744] dark:text-white placeholder:text-[#64748b] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-lg text-[#64748b] hover:text-[#0f2744] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {query.trim().length < 2 ? (
            <p className="text-xs text-[#64748b] text-center py-6">
              Type at least 2 characters to search across the entire Meridian ecosystem.
            </p>
          ) : loading ? (
            <p className="text-xs text-[#64748b] text-center py-6">Searching…</p>
          ) : error ? (
            <p className="text-xs text-rose-600 text-center py-6">{error}</p>
          ) : totalCount === 0 ? (
            <p className="text-xs text-[#64748b] text-center py-6">
              No results found for “{query.trim()}”.
            </p>
          ) : (
            results && (
              <>
                {results.people.length > 0 && (
                  <ResultGroup title="People" icon={Users}>
                    {results.people.map((p) => (
                      <button
                        key={p.uid}
                        type="button"
                        onClick={() => {
                          onOpenProfile(p.uid);
                          onClose();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5 transition-colors"
                      >
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">
                          {p.name} <span className="text-[#64748b] font-normal">@{p.handle}</span>
                        </p>
                        <p className="text-[11px] text-[#4b6584] dark:text-slate-300 truncate">{p.headline || p.entrepreneurRole || p.industry}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.projects.length > 0 && (
                  <ResultGroup title="Projects & Startups" icon={FolderKanban}>
                    {results.projects.map((pr) => (
                      <button key={pr.id} type="button" onClick={() => jump('projects')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{pr.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{pr.stage} · {pr.industry} — {pr.tagline}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.posts.length > 0 && (
                  <ResultGroup title="Posts" icon={FileText}>
                    {results.posts.map((post) => (
                      <button key={post.id} type="button" onClick={() => jump('home')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{post.authorName} (@{post.authorHandle})</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{post.caption}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.launches.length > 0 && (
                  <ResultGroup title="Product Launches" icon={Rocket}>
                    {results.launches.map((l) => (
                      <button key={l.id} type="button" onClick={() => jump('ventures')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{l.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{l.category} · {l.tagline}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.investors.length > 0 && (
                  <ResultGroup title="Investors" icon={Landmark}>
                    {results.investors.map((inv) => (
                      <button key={inv.id} type="button" onClick={() => jump('ventures')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{inv.name} · {inv.firm}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{inv.stages.join(', ')} · {inv.sectors.join(', ')}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.opportunities.length > 0 && (
                  <ResultGroup title="Opportunities" icon={Sparkles}>
                    {results.opportunities.map((opp) => (
                      <button key={opp.id} type="button" onClick={() => jump('ventures')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{opp.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{opp.type} · {opp.organization}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.services.length > 0 && (
                  <ResultGroup title="Marketplace Services" icon={ShoppingBag}>
                    {results.services.map((svc) => (
                      <button key={svc.id} type="button" onClick={() => jump('ventures')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{svc.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{svc.category} · ${svc.priceUsd}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.communities.length > 0 && (
                  <ResultGroup title="Communities" icon={Globe2}>
                    {results.communities.map((c) => (
                      <button key={c.id} type="button" onClick={() => jump('ecosystem')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{c.name}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{c.topic} — {c.description}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.events.length > 0 && (
                  <ResultGroup title="Events" icon={Calendar}>
                    {results.events.map((ev) => (
                      <button key={ev.id} type="button" onClick={() => jump('ecosystem')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{ev.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{ev.format} · {ev.location} · {ev.dateIso}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}

                {results.learning.length > 0 && (
                  <ResultGroup title="Learning Hub" icon={BookOpen}>
                    {results.learning.map((lr) => (
                      <button key={lr.id} type="button" onClick={() => jump('ventures')} className="w-full text-left px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/5">
                        <p className="text-xs font-semibold text-[#0f2744] dark:text-white">{lr.title}</p>
                        <p className="text-[11px] text-[#4b6584] truncate">{lr.category} · {lr.format}</p>
                      </button>
                    ))}
                  </ResultGroup>
                )}
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function ResultGroup({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Search;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="px-3 text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider inline-flex items-center gap-1.5">
        <Icon className="w-3 h-3" /> {title}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}
