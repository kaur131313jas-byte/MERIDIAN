import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Compass,
  Globe2,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CollaborationOpportunity,
  FeedPreferences,
  OpportunityCategory,
  UserProfile,
} from '../shared/types';
import { computeSmartMatches, haversineKm } from '../lib/matching';
import { createOpportunity, respondToOpportunity } from '../lib/dataService';
import { Avatar } from './Media';

interface PeopleDiscoveryViewProps {
  profiles: UserProfile[];
  opportunities: CollaborationOpportunity[];
  currentUser: UserProfile | null;
  searchQuery: string;
  feedPreferences?: FeedPreferences;
  onOpenProfile: (uid: string) => void;
  onOpenConnect: (target: UserProfile) => void;
  onOpportunityCreated: (opp: CollaborationOpportunity) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

const FIND_CATEGORIES: Array<'All' | OpportunityCategory> = [
  'All',
  'Co-Founder',
  'Business Partner',
  'Startup Teammate',
  'Investor & Mentor',
  'Collaborator',
  'Ambitious Friends',
  'Similar Goals',
];

const REGIONS = ['Worldwide', 'Europe', 'North America', 'Asia-Pacific', 'Latin America'];

function QualitativeBar({ label, value }: { label: string; value: number }) {
  const filled = Math.max(1, Math.min(5, Math.round(value)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#4b6584]">{label}</span>
        <span className="font-mono tabular-nums text-[#0f2744] font-medium">
          {filled}/5
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              step <= filled
                ? 'bg-gradient-to-r from-sky-500 to-cyan-400'
                : 'bg-sky-100'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function PeopleDiscoveryView({
  profiles,
  opportunities,
  currentUser,
  searchQuery,
  feedPreferences,
  onOpenProfile,
  onOpenConnect,
  onOpportunityCreated,
  onRequireAuth,
  onToast,
}: PeopleDiscoveryViewProps) {
  const [tab, setTab] = useState<'matches' | 'opportunities'>('matches');
  const [localQuery, setLocalQuery] = useState('');
  const [region, setRegion] = useState('Worldwide');
  const [categoryFilter, setCategoryFilter] = useState<'All' | OpportunityCategory>('All');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'best-match' | 'nearest' | 'recent'>('best-match');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [nearMeLoading, setNearMeLoading] = useState(false);

  const [visionOpen, setVisionOpen] = useState(false);
  const [visionGoals, setVisionGoals] = useState(currentUser?.ambitions || '');
  const [visionSkills, setVisionSkills] = useState(currentUser?.skills.join(', ') || '');
  const [visionInterests, setVisionInterests] = useState(currentUser?.interests.join(', ') || '');
  const [visionIdea, setVisionIdea] = useState(currentUser?.currentProject || '');
  const [visionNeed, setVisionNeed] = useState(currentUser?.lookingFor.join(', ') || '');
  const [visionActive, setVisionActive] = useState(false);
  const [aiMatches, setAiMatches] = useState<Array<{ uid: string; reason: string; focus: string }>>([]);
  const [aiLoading, setAiLoading] = useState(false);

  const [showNewOpp, setShowNewOpp] = useState(false);
  const [oppTitle, setOppTitle] = useState('');
  const [oppCategory, setOppCategory] = useState<OpportunityCategory>('Co-Founder');
  const [oppDesc, setOppDesc] = useState('');
  const [oppSkills, setOppSkills] = useState('');
  const [oppRegion, setOppRegion] = useState('Worldwide');
  const [oppIndustry, setOppIndustry] = useState('Software & AI');
  const [oppCommitment, setOppCommitment] = useState('Full-time or trial sprint');
  const [postingOpp, setPostingOpp] = useState(false);

  const [respondingOpp, setRespondingOpp] = useState<CollaborationOpportunity | null>(null);
  const [pitchText, setPitchText] = useState('');

  const effectiveQuery = `${searchQuery} ${localQuery}`.trim().toLowerCase();

  const visionOverride = useMemo(() => {
    if (!visionActive) return undefined;
    return {
      goals: visionGoals.trim(),
      skills: visionSkills.split(',').map((s) => s.trim()).filter(Boolean),
      interests: visionInterests.split(',').map((s) => s.trim()).filter(Boolean),
      startupIdea: visionIdea.trim(),
      collaborationNeed: visionNeed.trim(),
    };
  }, [visionActive, visionGoals, visionSkills, visionInterests, visionIdea, visionNeed]);

  const matches = useMemo(() => {
    let list = computeSmartMatches(currentUser, profiles, visionOverride);
    if (effectiveQuery) {
      list = list.filter((m) =>
        `${m.profile.name} ${m.profile.headline} ${m.profile.ambitions} ${m.profile.vision} ${m.profile.skills.join(' ')} ${m.profile.industry} ${m.profile.city} ${m.profile.country}`
          .toLowerCase()
          .includes(effectiveQuery)
      );
    }
    if (region !== 'Worldwide') {
      list = list.filter((m) => m.profile.region === region);
    }
    if (industryFilter !== 'All') {
      list = list.filter((m) => m.profile.industry === industryFilter);
    }
    if (categoryFilter !== 'All') {
      const token = categoryFilter.toLowerCase().split(' ')[0];
      list = list.filter(
        (m) =>
          m.profile.lookingFor.some((r) => r.toLowerCase().includes(token)) ||
          (categoryFilter === 'Startup Teammate' &&
            m.profile.lookingFor.some((r) =>
              /engineer|employee|team|designer|operator|builder/i.test(r)
            ))
      );
    }

    if (sortBy === 'nearest' && userCoords) {
      list = [...list].sort((a, b) => {
        const da =
          a.profile.lat != null && a.profile.lng != null
            ? haversineKm(userCoords.lat, userCoords.lng, a.profile.lat, a.profile.lng)
            : 99999;
        const db =
          b.profile.lat != null && b.profile.lng != null
            ? haversineKm(userCoords.lat, userCoords.lng, b.profile.lat, b.profile.lng)
            : 99999;
        return da - db;
      });
    } else if (sortBy === 'recent') {
      list = [...list].sort((a, b) => (b.profile.verified ? 1 : 0) - (a.profile.verified ? 1 : 0));
    } else if (
      feedPreferences &&
      (feedPreferences.topics.length > 0 || feedPreferences.preferredRoles.length > 0)
    ) {
      const topics = feedPreferences.topics.map((t) => t.toLowerCase());
      const roles = feedPreferences.preferredRoles.map((r) => r.toLowerCase());
      const prefBoost = (p: UserProfile) => {
        let s = 0;
        if (p.entrepreneurRole && roles.includes(p.entrepreneurRole.toLowerCase())) s += 3;
        const bag = `${p.industry} ${p.interests.join(' ')} ${p.skills.join(' ')}`.toLowerCase();
        for (const t of topics) {
          if (bag.includes(t)) s += 1;
        }
        return s;
      };
      list = [...list].sort((a, b) => {
        const baseDiff =
          b.dimensions.visionAlignment +
          b.dimensions.skillComplement +
          prefBoost(b.profile) -
          (a.dimensions.visionAlignment + a.dimensions.skillComplement + prefBoost(a.profile));
        return baseDiff;
      });
    }

    return list;
  }, [
    currentUser,
    profiles,
    visionOverride,
    effectiveQuery,
    region,
    industryFilter,
    categoryFilter,
    sortBy,
    userCoords,
    feedPreferences,
  ]);

  const filteredOpps = useMemo(() => {
    let list = opportunities;
    if (categoryFilter !== 'All') {
      list = list.filter((o) => o.category === categoryFilter);
    }
    if (region !== 'Worldwide') {
      list = list.filter(
        (o) =>
          o.region.toLowerCase().includes(region.toLowerCase()) ||
          o.region.toLowerCase().includes('global')
      );
    }
    if (effectiveQuery) {
      list = list.filter((o) =>
        `${o.title} ${o.description} ${o.ownerName} ${o.industry} ${o.skillsNeeded.join(' ')}`
          .toLowerCase()
          .includes(effectiveQuery)
      );
    }
    return list;
  }, [opportunities, categoryFilter, region, effectiveQuery]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      onToast('Location discovery is not supported by this browser.');
      return;
    }
    setNearMeLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortBy('nearest');
        setNearMeLoading(false);
        onToast('Sorted people closest to your location.');
      },
      () => {
        setNearMeLoading(false);
        onToast('Location permission declined. Showing worldwide discovery.');
      }
    );
  };

  const runAiMatching = async () => {
    setAiLoading(true);
    setVisionActive(true);
    try {
      const userProfileText = [
        `Name: ${currentUser?.name || 'Builder'}`,
        `Goals & Ambitions: ${visionGoals || currentUser?.ambitions || 'Build ambitious products'}`,
        `Skills: ${visionSkills || currentUser?.skills.join(', ') || 'Generalist'}`,
        `Interests: ${visionInterests || currentUser?.interests.join(', ') || 'Startups'}`,
        `Current Idea: ${visionIdea || currentUser?.currentProject || 'Exploring'}`,
        `Looking For: ${visionNeed || currentUser?.lookingFor.join(', ') || 'Collaborators'}`,
        `Region: ${region !== 'Worldwide' ? region : currentUser?.region || 'Global'}`,
      ].join('\n');

      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userProfile: userProfileText,
          candidates: profiles
            .filter((p) => p.uid !== currentUser?.uid)
            .slice(0, 12)
            .map((p) => ({
              uid: p.uid,
              name: p.name,
              headline: p.headline,
              ambitions: p.ambitions,
              skills: p.skills,
              industry: p.industry,
              region: p.region,
            })),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'AI Vision Match is unavailable right now.');
      }
      const data = (await res.json()) as {
        recommendations: Array<{ uid: string; reason: string; focus: string }>;
      };
      setAiMatches(data.recommendations || []);
      onToast('AI Vision Match analyzed your brief.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Matching unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePublishOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setPostingOpp(true);
    try {
      const created = await createOpportunity(currentUser, {
        category: oppCategory,
        title: oppTitle.trim(),
        description: oppDesc.trim(),
        skillsNeeded: oppSkills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        region: oppRegion,
        industry: oppIndustry,
        commitment: oppCommitment,
      });
      onOpportunityCreated(created);
      setShowNewOpp(false);
      setOppTitle('');
      setOppDesc('');
      setOppSkills('');
      onToast('Collaboration opportunity published.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to publish opportunity.');
    } finally {
      setPostingOpp(false);
    }
  };

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respondingOpp || !pitchText.trim()) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      if (!respondingOpp.isCatalog) {
        await respondToOpportunity(respondingOpp.id, currentUser, pitchText.trim());
      }
      onToast(`Response sent to ${respondingOpp.ownerName}.`);
      setRespondingOpp(null);
      setPitchText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send response.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Editorial Sky Blue & White Community Hero Banner */}
      <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-4 bg-gradient-to-br from-white via-white to-sky-50">
          <div className="space-y-2">
            <h2 className="font-display font-semibold text-2xl lg:text-3xl text-[#0f2744] tracking-tight">
              Find your people
            </h2>
            <p className="text-sm text-[#4b6584] max-w-xl leading-relaxed">
              Connect with co-founders, business partners, startup teammates, and mentors matched on shared ambitions and complementary strengths.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setTab('matches')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'matches'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-[#4b6584]'
                }`}
              >
                AI Vision Match
              </button>
              <button
                type="button"
                onClick={() => setTab('opportunities')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'opportunities'
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-[#4b6584]'
                }`}
              >
                Open Roles
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setShowNewOpp(true);
              }}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Post Opportunity
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 relative min-h-[180px]">
          <img
            src="/src/assets/images/community_networking_hero_1798276039652.jpg"
            alt="Global startup founders collaborating at a sunlit networking gathering"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/40 via-transparent to-transparent hidden lg:block" />
        </div>
      </div>

      {/* Inline Search + Advanced Filters + Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-sky-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Filter by ambition, skill, industry, or city…"
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200">
            <Globe2 className="w-3.5 h-3.5 text-sky-500" />
            <select
              aria-label="Filter by region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="text-xs font-medium bg-transparent text-[#0f2744] focus:outline-none"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Filter by industry"
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-medium text-[#0f2744] focus:outline-none"
          >
            <option value="All">All industries</option>
            <option value="Climate & Energy">Climate & Energy</option>
            <option value="Software & AI">Software & AI</option>
            <option value="Fintech & Commerce">Fintech & Commerce</option>
            <option value="Biotech & Health">Biotech & Health</option>
            <option value="Robotics & Hardware">Robotics & Hardware</option>
            <option value="Education & Design">Education & Design</option>
          </select>

          <select
            aria-label="Sort results"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'best-match' | 'nearest' | 'recent')}
            className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-medium text-[#0f2744] focus:outline-none"
          >
            <option value="best-match">Sort: Best Match</option>
            <option value="nearest">Sort: Nearest</option>
            <option value="recent">Sort: Verified First</option>
          </select>

          <button
            type="button"
            onClick={requestLocation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50 whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-sky-500" />
            {nearMeLoading ? 'Locating…' : userCoords ? 'Near Me On' : 'Near Me'}
          </button>

          {tab === 'matches' && (
            <button
              type="button"
              onClick={() => setVisionOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                visionOpen || visionActive
                  ? 'border-sky-400 bg-sky-500 text-white'
                  : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Vision Match Brief
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {FIND_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === cat
                ? 'bg-sky-500 text-white border-sky-500 shadow-sm shadow-sky-200'
                : 'bg-white text-[#4b6584] border-sky-200 hover:text-[#0f2744] hover:bg-sky-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Interactive AI Vision Match Workspace */}
      {tab === 'matches' && visionOpen && (
        <div className="surface-sky-card rounded-2xl p-6 space-y-4 bg-gradient-to-br from-white to-sky-50/80">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600">
                <Sparkles className="w-3.5 h-3.5" />
                Voluntary matching inputs
              </div>
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Tune your AI Vision Match criteria
              </h3>
              <p className="text-xs text-[#4b6584]">
                Indicators reflect qualitative overlap across what you voluntarily share below — never guaranteed outcomes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVisionOpen(false)}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-100 text-[#4b6584]"
              aria-label="Close Vision Match brief"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0f2744] mb-1">Goals & ambitions</label>
              <textarea
                rows={2}
                value={visionGoals}
                onChange={(e) => setVisionGoals(e.target.value)}
                placeholder="Launch a climate telemetry platform for commercial buildings..."
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0f2744] mb-1">Startup idea or current focus</label>
              <textarea
                rows={2}
                value={visionIdea}
                onChange={(e) => setVisionIdea(e.target.value)}
                placeholder="Low-cost hardware sensor kit paired with automated forecasting..."
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0f2744] mb-1">Your skills & expertise</label>
              <input
                value={visionSkills}
                onChange={(e) => setVisionSkills(e.target.value)}
                placeholder="Product Strategy, Enterprise Sales, Finance"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0f2744] mb-1">Interests & industries</label>
              <input
                value={visionInterests}
                onChange={(e) => setVisionInterests(e.target.value)}
                placeholder="ClimateTech, Robotics, Grid Infrastructure"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#0f2744] mb-1">Who you want to collaborate with</label>
              <input
                value={visionNeed}
                onChange={(e) => setVisionNeed(e.target.value)}
                placeholder="Technical co-founder with embedded systems or Rust experience..."
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {visionActive ? (
              <button
                type="button"
                onClick={() => {
                  setVisionActive(false);
                  setAiMatches([]);
                }}
                className="text-xs text-[#4b6584] hover:text-[#0f2744]"
              >
                Reset to profile defaults
              </button>
            ) : (
              <span className="text-xs text-[#4b6584]">Applies live to match rankings</span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setVisionActive(true);
                  onToast('Matches re-ranked from your Vision brief.');
                }}
                className="px-4 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50"
              >
                Apply Filters
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runAiMatching()}
                className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiLoading ? 'Analyzing…' : 'Run AI Vision Match'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Personalized Highlight Row */}
      {tab === 'matches' && aiMatches.length > 0 && (
        <div className="surface-sky-card rounded-2xl p-5 space-y-4 bg-gradient-to-br from-sky-50/70 to-white">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-500" />
              AI Vision Match Recommendations
            </h3>
            <button
              type="button"
              onClick={() => setAiMatches([])}
              className="text-xs text-[#4b6584] hover:text-[#0f2744]"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {aiMatches.map((item) => {
              const p = profiles.find((pr) => pr.uid === item.uid);
              if (!p) return null;
              return (
                <div
                  key={item.uid}
                  className="p-4 rounded-xl bg-white border border-sky-200/80 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p.uid)}
                      className="flex items-center gap-2.5 text-left min-w-0"
                    >
                      <Avatar src={p.avatarUrl} name={p.name} size="sm" tone={p.accentTone} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0f2744] truncate">{p.name}</p>
                        <p className="text-xs text-sky-600 truncate">{item.focus}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenConnect(p)}
                      className="btn-sky px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
                    >
                      Connect
                    </button>
                  </div>
                  <p className="text-xs text-[#334e68] leading-relaxed">{item.reason}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'matches' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#4b6584]">
            <span className="tabular-nums">
              {matches.length} people matched{visionActive ? ' · using your Vision brief' : ''}
            </span>
          </div>

          {matches.length === 0 ? (
            <div className="surface-sky-card rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[#0f2744]">No matching profiles</p>
              <p className="text-xs text-[#4b6584]">Try widening your region, industry, or category filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {matches.map(({ profile, reason, compatibilityBand, complementarySkills, sharedAmbitions, dimensions }) => {
                const dist =
                  userCoords && profile.lat != null && profile.lng != null
                    ? Math.round(haversineKm(userCoords.lat, userCoords.lng, profile.lat, profile.lng))
                    : null;

                return (
                  <article
                    key={profile.uid}
                    className="group surface-sky-card hover:border-sky-300 transition-all rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    {/* Soft Sky Accent Banner */}
                    <div className="h-24 bg-gradient-to-r from-sky-100 via-sky-50 to-cyan-50 relative overflow-hidden">
                      {profile.introPosterUrl && (
                        <img
                          src={profile.introPosterUrl}
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover object-top opacity-45 group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-b from-sky-100/15 via-white/25 to-white/95" />
                    </div>

                    <div className="px-5 pb-5 -mt-10 relative flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-4">
                        <div className="flex items-end gap-3">
                          <button type="button" onClick={() => onOpenProfile(profile.uid)} className="shrink-0">
                            <Avatar src={profile.avatarUrl} name={profile.name} size="lg" tone={profile.accentTone} />
                          </button>
                          <div className="min-w-0 flex-1 pb-0.5">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(profile.uid)}
                              className="inline-flex items-center gap-1.5 text-left"
                            >
                              <span className="font-display font-semibold text-base text-[#0f2744] truncate hover:text-sky-700">
                                {profile.name}
                              </span>
                              {profile.verified && (
                                <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />
                              )}
                            </button>
                            <p className="text-xs text-[#4b6584] line-clamp-1">
                              {profile.headline}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs text-[#4b6584] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>
                            {profile.city}, {profile.country}
                            {dist !== null ? ` · ${dist.toLocaleString()} km` : ''}
                          </span>
                        </p>

                        <p className="text-xs text-[#334e68] leading-relaxed line-clamp-2">
                          {profile.ambitions}
                        </p>

                        {/* Why recommended */}
                        <div className="p-3.5 rounded-xl bg-sky-50/75 border border-sky-100 space-y-2.5">
                          <p className="text-xs font-semibold text-sky-700">
                            Why you match · {compatibilityBand}
                          </p>
                          <p className="text-xs leading-relaxed text-[#334e68]">
                            {reason}
                          </p>
                          <div className="space-y-1.5 pt-1 border-t border-sky-200/60">
                            <QualitativeBar label="Vision alignment" value={dimensions.visionAlignment} />
                            <QualitativeBar label="Skill complement" value={dimensions.skillComplement} />
                            <QualitativeBar label="Collaboration fit" value={dimensions.collabReadiness} />
                          </div>
                        </div>

                        <div className="space-y-1 text-xs">
                          <p className="text-[#4b6584]">
                            Strengths:{' '}
                            <span className="font-medium text-[#0f2744]">
                              {complementarySkills.length > 0
                                ? complementarySkills.join(' · ')
                                : profile.skills.slice(0, 3).join(' · ')}
                            </span>
                          </p>
                          {sharedAmbitions.length > 0 && (
                            <p className="text-sky-700">
                              Mutual interests: {sharedAmbitions.slice(0, 3).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-sky-100">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(profile.uid)}
                          className="text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          View profile
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenConnect(profile)}
                          className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Connect
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredOpps.map((opp) => (
            <article
              key={opp.id}
              className="surface-sky-card hover:border-sky-300 transition-colors rounded-2xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <p className="text-xs text-sky-600 font-medium">
                  {opp.category} · {opp.industry} · {opp.region}
                </p>
                <h3 className="font-display font-semibold text-base text-[#0f2744] leading-snug">
                  {opp.title}
                </h3>
                <p className="text-sm text-[#4b6584] leading-relaxed">
                  {opp.description}
                </p>
                <p className="text-xs text-[#4b6584]">
                  Skills: <span className="text-[#0f2744] font-medium">{opp.skillsNeeded.join(' · ')}</span>
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-sky-100 gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(opp.ownerId)}
                  className="text-xs font-medium text-[#334e68] hover:text-sky-700 hover:underline truncate"
                >
                  Posted by {opp.ownerName} · {opp.commitment}
                </button>
                <button
                  type="button"
                  onClick={() => setRespondingOpp(opp)}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Respond
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* New Opportunity Modal */}
      {showNewOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-sky-100">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Publish collaboration opportunity
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowNewOpp(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handlePublishOpp(e)} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Category</label>
                <select
                  value={oppCategory}
                  onChange={(e) => setOppCategory(e.target.value as OpportunityCategory)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                >
                  {FIND_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Title</label>
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={oppTitle}
                  onChange={(e) => setOppTitle(e.target.value)}
                  placeholder="Seeking technical co-founder for industrial analytics"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Description</label>
                <textarea
                  required
                  minLength={10}
                  maxLength={1200}
                  rows={3}
                  value={oppDesc}
                  onChange={(e) => setOppDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Region</label>
                  <select
                    value={oppRegion}
                    onChange={(e) => setOppRegion(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Industry</label>
                  <input
                    value={oppIndustry}
                    onChange={(e) => setOppIndustry(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Skills needed</label>
                  <input
                    value={oppSkills}
                    onChange={(e) => setOppSkills(e.target.value)}
                    placeholder="Rust, Sales, CAD"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Commitment</label>
                  <input
                    value={oppCommitment}
                    onChange={(e) => setOppCommitment(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewOpp(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4b6584]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={postingOpp}
                  className="btn-sky px-5 py-2 rounded-xl text-xs font-medium"
                >
                  {postingOpp ? 'Publishing…' : 'Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Respond Modal */}
      {respondingOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-base text-[#0f2744]">
                  Respond to {respondingOpp.ownerName}
                </h3>
                <p className="text-xs text-[#4b6584] mt-0.5">{respondingOpp.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close response dialog"
                onClick={() => setRespondingOpp(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitResponse(e)} className="space-y-4">
              <textarea
                required
                rows={4}
                maxLength={800}
                value={pitchText}
                onChange={(e) => setPitchText(e.target.value)}
                placeholder="Briefly share why your background fits and propose a concrete next conversation."
                className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRespondingOpp(null)}
                  className="px-4 py-2 text-xs font-medium text-[#4b6584]"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-sky px-5 py-2 rounded-xl text-xs font-medium">
                  Send Response
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
