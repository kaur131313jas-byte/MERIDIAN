import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  BookOpen,
  Briefcase,
  ChevronUp,
  ExternalLink,
  Landmark,
  Plus,
  Rocket,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  InvestorProfileRecord,
  LearningResource,
  MarketplaceOrder,
  MarketplaceService,
  OpportunityListing,
  ProductLaunchRecord,
  ProjectStage,
  UserProfile,
} from '../shared/types';
import {
  bookmarkLearning,
  createInvestor,
  createLaunch,
  createLearning,
  createOpportunity,
  createOrder,
  createService,
  deleteInvestor,
  deleteLaunch,
  deleteLearning,
  deleteOpportunity,
  deleteService,
  fetchInvestors,
  fetchLaunches,
  fetchLearning,
  fetchOpportunities,
  fetchOrders,
  fetchServices,
  postLaunchFeedback,
  reviewService,
  updateOrderStatus,
  upvoteLaunch,
} from '../lib/ecosystemApi';

interface VenturesHubViewProps {
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

type VenturesTab = 'launches' | 'investors' | 'opportunities' | 'marketplace' | 'learning';

function safeExternalUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

const LAUNCH_CATEGORIES: ProductLaunchRecord['category'][] = [
  'SaaS',
  'Mobile App',
  'Website',
  'Digital Tool',
  'AI Product',
  'Creative Project',
];

const PROJECT_STAGES: ProjectStage[] = ['Concept', 'Prototype', 'Beta', 'Launched', 'Scaling'];

const OPPORTUNITY_TYPES: OpportunityListing['type'][] = [
  'Competition',
  'Hackathon',
  'Grant',
  'Scholarship',
  'Internship',
  'Job',
  'Mentorship',
  'Accelerator',
  'Incubator',
  'Conference',
  'Collaboration',
];

const SERVICE_CATEGORIES: MarketplaceService['category'][] = [
  'Software Development',
  'Graphic Design',
  'Marketing',
  'Business Consulting',
  'Video Editing',
  'Web Development',
  'Digital Products',
  'Startup Services',
];

const LEARNING_CATEGORIES: LearningResource['category'][] = [
  'Entrepreneurship',
  'Technology',
  'AI',
  'Business',
  'Design',
  'Fundraising',
  'Career',
];

const LEARNING_FORMATS: LearningResource['format'][] = [
  'Guide',
  'Playbook',
  'Workshop',
  'Course',
  'Case Study',
];

const ORDER_STATUSES: MarketplaceOrder['status'][] = [
  'requested',
  'accepted',
  'in_progress',
  'delivered',
  'completed',
  'cancelled',
];

export function VenturesHubView({ currentUser, onRequireAuth, onToast }: VenturesHubViewProps) {
  const [tab, setTab] = useState<VenturesTab>('launches');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [launches, setLaunches] = useState<ProductLaunchRecord[]>([]);
  const [investors, setInvestors] = useState<InvestorProfileRecord[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityListing[]>([]);
  const [services, setServices] = useState<MarketplaceService[]>([]);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [learning, setLearning] = useState<LearningResource[]>([]);

  // Filters
  const [investorSectorFilter, setInvestorSectorFilter] = useState('');
  const [investorStageFilter, setInvestorStageFilter] = useState('');
  const [oppTypeFilter, setOppTypeFilter] = useState<string>('all');
  const [serviceCatFilter, setServiceCatFilter] = useState<string>('all');
  const [learningCatFilter, setLearningCatFilter] = useState<string>('all');

  // Forms toggles
  const [showLaunchForm, setShowLaunchForm] = useState(false);
  const [showInvestorForm, setShowInvestorForm] = useState(false);
  const [showOppForm, setShowOppForm] = useState(false);
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [showLearningForm, setShowLearningForm] = useState(false);

  // Selected reader / drawers
  const [activeFeedbackLaunchId, setActiveFeedbackLaunchId] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');

  const [activeOrderService, setActiveOrderService] = useState<MarketplaceService | null>(null);
  const [orderBrief, setOrderBrief] = useState('');
  const [activeReviewServiceId, setActiveReviewServiceId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const [activeLearningItem, setActiveLearningItem] = useState<LearningResource | null>(null);

  // Form states
  const [launchDraft, setLaunchDraft] = useState({
    title: '',
    tagline: '',
    description: '',
    category: 'SaaS' as ProductLaunchRecord['category'],
    demoUrl: '',
    stage: 'Beta' as ProjectStage,
  });

  const [investorDraft, setInvestorDraft] = useState({
    name: '',
    firm: '',
    role: 'Partner',
    stages: 'Pre-Seed, Seed',
    sectors: 'AI, SaaS',
    checkSize: '$50k - $250k',
    regions: 'Global',
    thesis: '',
    portfolio: '',
    websiteUrl: '',
  });

  const [oppDraft, setOppDraft] = useState({
    title: '',
    organization: '',
    type: 'Grant' as OpportunityListing['type'],
    deadlineIso: '',
    location: 'Remote',
    region: 'Global',
    eligibility: '',
    summary: '',
    sourceUrl: '',
  });

  const [serviceDraft, setServiceDraft] = useState({
    title: '',
    category: 'Software Development' as MarketplaceService['category'],
    description: '',
    priceUsd: 250,
    deliveryDays: 7,
    portfolioUrl: '',
  });

  const [learningDraft, setLearningDraft] = useState({
    title: '',
    category: 'Entrepreneurship' as LearningResource['category'],
    format: 'Playbook' as LearningResource['format'],
    durationLabel: '10 min read',
    summary: '',
    content: '',
    resourceUrl: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [lRes, iRes, oRes, sRes, lrRes] = await Promise.all([
        fetchLaunches(),
        fetchInvestors(),
        fetchOpportunities(),
        fetchServices(),
        fetchLearning(),
      ]);
      setLaunches(lRes.launches);
      setInvestors(iRes.investors);
      setOpportunities(oRes.opportunities);
      setServices(sRes.services);
      setLearning(lrRes.resources);
      if (currentUser) {
        const ordRes = await fetchOrders().catch(() => ({ orders: [] }));
        setOrders(ordRes.orders);
      } else {
        setOrders([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Ventures Hub data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);

  const filteredInvestors = useMemo(() => {
    return investors.filter((inv) => {
      const secOk =
        !investorSectorFilter.trim() ||
        inv.sectors.some((s) => s.toLowerCase().includes(investorSectorFilter.trim().toLowerCase()));
      const stgOk =
        !investorStageFilter.trim() ||
        inv.stages.some((s) => s.toLowerCase().includes(investorStageFilter.trim().toLowerCase()));
      return secOk && stgOk;
    });
  }, [investors, investorSectorFilter, investorStageFilter]);

  const filteredOpps = useMemo(() => {
    if (oppTypeFilter === 'all') return opportunities;
    return opportunities.filter((o) => o.type === oppTypeFilter);
  }, [opportunities, oppTypeFilter]);

  const filteredServices = useMemo(() => {
    if (serviceCatFilter === 'all') return services;
    return services.filter((s) => s.category === serviceCatFilter);
  }, [services, serviceCatFilter]);

  const filteredLearning = useMemo(() => {
    if (learningCatFilter === 'all') return learning;
    return learning.filter((r) => r.category === learningCatFilter);
  }, [learning, learningCatFilter]);

  const requireSignedIn = (): boolean => {
    if (!currentUser) {
      onRequireAuth();
      return false;
    }
    return true;
  };

  const handleCreateLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setSubmitting(true);
    try {
      const created = await createLaunch(launchDraft);
      setLaunches((prev) => [created, ...prev]);
      setLaunchDraft({ title: '', tagline: '', description: '', category: 'SaaS', demoUrl: '', stage: 'Beta' });
      setShowLaunchForm(false);
      onToast('Product launch published.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not publish launch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (id: string) => {
    if (!requireSignedIn()) return;
    try {
      const updated = await upvoteLaunch(id);
      setLaunches((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not upvote.');
    }
  };

  const handleSubmitFeedback = async (id: string) => {
    if (!requireSignedIn() || !feedbackText.trim()) return;
    try {
      const updated = await postLaunchFeedback(id, feedbackRating, feedbackText.trim());
      setLaunches((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setFeedbackText('');
      setActiveFeedbackLaunchId(null);
      onToast('Feedback posted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not submit feedback.');
    }
  };

  const handleCreateInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setSubmitting(true);
    try {
      const splitList = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
      const created = await createInvestor({
        name: investorDraft.name.trim(),
        firm: investorDraft.firm.trim(),
        role: investorDraft.role.trim(),
        stages: splitList(investorDraft.stages),
        sectors: splitList(investorDraft.sectors),
        checkSize: investorDraft.checkSize.trim(),
        regions: splitList(investorDraft.regions),
        thesis: investorDraft.thesis.trim(),
        portfolio: splitList(investorDraft.portfolio),
        websiteUrl: investorDraft.websiteUrl.trim() || undefined,
      });
      setInvestors((prev) => [created, ...prev]);
      setInvestorDraft({
        name: '',
        firm: '',
        role: 'Partner',
        stages: 'Pre-Seed, Seed',
        sectors: 'AI, SaaS',
        checkSize: '$50k - $250k',
        regions: 'Global',
        thesis: '',
        portfolio: '',
        websiteUrl: '',
      });
      setShowInvestorForm(false);
      onToast('Investor profile submitted (pending verification).');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not submit investor profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setSubmitting(true);
    try {
      const created = await createOpportunity({
        title: oppDraft.title.trim(),
        organization: oppDraft.organization.trim(),
        type: oppDraft.type,
        deadlineIso: oppDraft.deadlineIso.trim(),
        location: oppDraft.location.trim(),
        region: oppDraft.region.trim(),
        eligibility: oppDraft.eligibility.trim(),
        summary: oppDraft.summary.trim(),
        sourceUrl: oppDraft.sourceUrl.trim(),
      });
      setOpportunities((prev) => [created, ...prev]);
      setOppDraft({
        title: '',
        organization: '',
        type: 'Grant',
        deadlineIso: '',
        location: 'Remote',
        region: 'Global',
        eligibility: '',
        summary: '',
        sourceUrl: '',
      });
      setShowOppForm(false);
      onToast('Opportunity listed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not list opportunity.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setSubmitting(true);
    try {
      const created = await createService({
        title: serviceDraft.title.trim(),
        category: serviceDraft.category,
        description: serviceDraft.description.trim(),
        priceUsd: Number(serviceDraft.priceUsd) || 0,
        deliveryDays: Number(serviceDraft.deliveryDays) || 1,
        portfolioUrl: serviceDraft.portfolioUrl.trim() || undefined,
      });
      setServices((prev) => [created, ...prev]);
      setServiceDraft({
        title: '',
        category: 'Software Development',
        description: '',
        priceUsd: 250,
        deliveryDays: 7,
        portfolioUrl: '',
      });
      setShowServiceForm(false);
      onToast('Service published to Marketplace.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not publish service.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn() || !activeOrderService || !orderBrief.trim()) return;
    setSubmitting(true);
    try {
      const order = await createOrder(activeOrderService.id, orderBrief.trim());
      setOrders((prev) => [order, ...prev]);
      setActiveOrderService(null);
      setOrderBrief('');
      onToast('Order request sent to provider.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create order request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrderStatus = async (orderId: string, status: MarketplaceOrder['status']) => {
    try {
      const updated = await updateOrderStatus(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      onToast(`Order updated to ${status.replace('_', ' ')}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update order.');
    }
  };

  const handleReviewService = async (serviceId: string) => {
    if (!requireSignedIn() || !reviewComment.trim()) return;
    try {
      const updated = await reviewService(serviceId, reviewRating, reviewComment.trim());
      setServices((prev) => prev.map((s) => (s.id === serviceId ? updated : s)));
      setActiveReviewServiceId(null);
      setReviewComment('');
      onToast('Review submitted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not submit review.');
    }
  };

  const handleCreateLearning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setSubmitting(true);
    try {
      const created = await createLearning({
        title: learningDraft.title.trim(),
        category: learningDraft.category,
        format: learningDraft.format,
        durationLabel: learningDraft.durationLabel.trim(),
        summary: learningDraft.summary.trim(),
        content: learningDraft.content.trim(),
        resourceUrl: learningDraft.resourceUrl.trim() || undefined,
      });
      setLearning((prev) => [created, ...prev]);
      setLearningDraft({
        title: '',
        category: 'Entrepreneurship',
        format: 'Playbook',
        durationLabel: '10 min read',
        summary: '',
        content: '',
        resourceUrl: '',
      });
      setShowLearningForm(false);
      onToast('Resource published to Learning Hub.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not publish resource.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookmarkLearning = async (id: string) => {
    if (!requireSignedIn()) return;
    try {
      const updated = await bookmarkLearning(id);
      setLearning((prev) => prev.map((r) => (r.id === id ? updated : r)));
      if (activeLearningItem?.id === id) setActiveLearningItem(updated);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not toggle bookmark.');
    }
  };

  const tabs: Array<{ id: VenturesTab; label: string; icon: typeof Rocket; count: number }> = [
    { id: 'launches', label: 'Launches', icon: Rocket, count: launches.length },
    { id: 'investors', label: 'Investors', icon: Landmark, count: investors.length },
    { id: 'opportunities', label: 'Opportunities', icon: Sparkles, count: opportunities.length },
    { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag, count: services.length },
    { id: 'learning', label: 'Learning', icon: BookOpen, count: learning.length },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="surface-sky-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1.5 mb-1">
            <Briefcase className="w-3.5 h-3.5" />
            Meridian Ventures Hub
          </p>
          <h2 className="font-display font-bold text-2xl text-[#0f2744] dark:text-white tracking-tight">
            Launch, Funding, Opportunities &amp; Market
          </h2>
          <p className="text-sm text-[#4b6584] dark:text-slate-300 mt-1">
            Real community-submitted launches, investor profiles, opportunities, services, and playbooks—no fabricated listings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-sky-50/80 dark:bg-[#14233a] p-1 rounded-xl border border-sky-200/80 dark:border-[#274169]">
          {tabs.map((t) => (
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
              <span>{t.label}</span>
              <span className={`tabular-nums text-[11px] ${tab === t.id ? 'text-sky-100' : 'text-[#64748b]'}`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="surface-sky-card rounded-2xl p-10 text-center text-sm text-[#4b6584]">
          Loading Ventures Hub…
        </div>
      ) : (
        <>
          {/* ========== PRODUCT LAUNCHES ========== */}
          {tab === 'launches' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#4b6584] dark:text-slate-300">
                  Ship products, gather upvotes, and collect structured ratings from builders.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (requireSignedIn()) setShowLaunchForm((v) => !v);
                  }}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showLaunchForm ? 'Cancel' : 'Submit Launch'}
                </button>
              </div>

              {showLaunchForm && (
                <form onSubmit={(e) => void handleCreateLaunch(e)} className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">New Product Launch</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      value={launchDraft.title}
                      onChange={(e) => setLaunchDraft({ ...launchDraft, title: e.target.value })}
                      placeholder="Product name"
                      className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                    />
                    <input
                      required
                      value={launchDraft.tagline}
                      onChange={(e) => setLaunchDraft({ ...launchDraft, tagline: e.target.value })}
                      placeholder="One-line tagline"
                      className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                    />
                    <select
                      value={launchDraft.category}
                      onChange={(e) => setLaunchDraft({ ...launchDraft, category: e.target.value as ProductLaunchRecord['category'] })}
                      className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                    >
                      {LAUNCH_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select
                      value={launchDraft.stage}
                      onChange={(e) => setLaunchDraft({ ...launchDraft, stage: e.target.value as ProjectStage })}
                      className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                    >
                      {PROJECT_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <input
                    value={launchDraft.demoUrl}
                    onChange={(e) => setLaunchDraft({ ...launchDraft, demoUrl: e.target.value })}
                    placeholder="Demo or website URL (https://...)"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                  />
                  <textarea
                    required
                    rows={3}
                    value={launchDraft.description}
                    onChange={(e) => setLaunchDraft({ ...launchDraft, description: e.target.value })}
                    placeholder="What problem does it solve, who is it for, and what feedback would help most?"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                  />
                  <div className="flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                      {submitting ? 'Publishing…' : 'Publish Launch'}
                    </button>
                  </div>
                </form>
              )}

              {launches.length === 0 ? (
                <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
                  <Rocket className="w-7 h-7 text-sky-400 mx-auto" />
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">No product launches yet</p>
                  <p className="text-xs text-[#4b6584] dark:text-slate-300">Be the first builder to launch a product for community feedback.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {launches.map((launch) => {
                    const hasUpvoted = Boolean(currentUser && launch.upvotes.includes(currentUser.uid));
                    const safeUrl = safeExternalUrl(launch.demoUrl);
                    const avgRating =
                      launch.feedback.length > 0
                        ? (launch.feedback.reduce((acc, f) => acc + f.rating, 0) / launch.feedback.length).toFixed(1)
                        : null;
                    return (
                      <div key={launch.id} className="surface-sky-card rounded-2xl p-5 space-y-3">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white">{launch.title}</h3>
                              <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">{launch.category}</span>
                              <span className="text-[11px] text-[#64748b]">· {launch.stage}</span>
                            </div>
                            <p className="text-xs font-medium text-[#334e68] dark:text-slate-200">{launch.tagline}</p>
                            <p className="text-xs text-[#4b6584] dark:text-slate-300 leading-relaxed">{launch.description}</p>
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#64748b]">
                              <span>By {launch.ownerName} (@{launch.ownerHandle})</span>
                              {avgRating && (
                                <span className="inline-flex items-center gap-1 text-amber-600 font-semibold tabular-nums">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  {avgRating} ({launch.feedback.length})
                                </span>
                              )}
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sky-600 hover:underline inline-flex items-center gap-1 font-medium"
                                >
                                  Live Demo <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleUpvote(launch.id)}
                            className={`flex flex-col items-center justify-center w-14 py-2 rounded-xl border text-xs font-bold shrink-0 tabular-nums transition-colors ${
                              hasUpvoted
                                ? 'bg-sky-600 border-sky-600 text-white'
                                : 'bg-white dark:bg-[#17263d] border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white hover:border-sky-400'
                            }`}
                          >
                            <ChevronUp className="w-4 h-4" />
                            <span>{launch.upvotes.length}</span>
                          </button>
                        </div>

                        <div className="pt-2 border-t border-sky-100 dark:border-[#213758] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#4b6584] dark:text-slate-300 tabular-nums">
                              Community Feedback ({launch.feedback.length})
                            </span>
                            <div className="flex items-center gap-3">
                              {currentUser?.uid === launch.ownerId && (
                                confirmDeleteKey === `launch:${launch.id}` ? (
                                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await deleteLaunch(launch.id);
                                          setLaunches((prev) => prev.filter((l) => l.id !== launch.id));
                                          setConfirmDeleteKey(null);
                                          onToast('Launch removed.');
                                        } catch (err) {
                                          onToast(err instanceof Error ? err.message : 'Could not delete launch.');
                                        }
                                      }}
                                      className="font-semibold text-rose-600 hover:underline"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="text-[#4b6584] hover:underline"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(`launch:${launch.id}`)}
                                    className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (!requireSignedIn()) return;
                                  setActiveFeedbackLaunchId(activeFeedbackLaunchId === launch.id ? null : launch.id);
                                }}
                                className="text-[11px] font-semibold text-sky-600 hover:underline"
                              >
                                Leave feedback
                              </button>
                            </div>
                          </div>

                          {activeFeedbackLaunchId === launch.id && (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <select
                                value={feedbackRating}
                                onChange={(e) => setFeedbackRating(Number(e.target.value))}
                                className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]"
                              >
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>{n} / 5</option>
                                ))}
                              </select>
                              <input
                                value={feedbackText}
                                onChange={(e) => setFeedbackText(e.target.value)}
                                placeholder="Share actionable product feedback…"
                                className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSubmitFeedback(launch.id)}
                                className="btn-sky px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0"
                              >
                                Post
                              </button>
                            </div>
                          )}

                          {launch.feedback.length > 0 && (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto">
                              {launch.feedback.map((fb) => (
                                <div key={fb.id} className="text-xs bg-sky-50/70 dark:bg-[#17263d] rounded-lg px-3 py-2 flex items-start justify-between gap-2">
                                  <div>
                                    <span className="font-semibold text-[#0f2744] dark:text-white">{fb.authorName}: </span>
                                    <span className="text-[#334e68] dark:text-slate-300">{fb.comment}</span>
                                  </div>
                                  <span className="text-[11px] font-semibold text-amber-600 shrink-0 tabular-nums">{fb.rating}/5</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========== INVESTOR NETWORK ========== */}
          {tab === 'investors' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={investorSectorFilter}
                    onChange={(e) => setInvestorSectorFilter(e.target.value)}
                    placeholder="Filter by sector…"
                    className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                  />
                  <input
                    value={investorStageFilter}
                    onChange={(e) => setInvestorStageFilter(e.target.value)}
                    placeholder="Filter by stage…"
                    className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (requireSignedIn()) setShowInvestorForm((v) => !v);
                  }}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showInvestorForm ? 'Cancel' : 'Submit Investor Profile'}
                </button>
              </div>

              <p className="text-[11px] text-[#4b6584] dark:text-slate-400">
                User-submitted investor profiles are labeled as unverified until reviewed by an administrator. No investor records are pre-fabricated.
              </p>

              {showInvestorForm && (
                <form onSubmit={(e) => void handleCreateInvestor(e)} className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">Submit Investor Profile</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input required value={investorDraft.name} onChange={(e) => setInvestorDraft({ ...investorDraft, name: e.target.value })} placeholder="Full name" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input required value={investorDraft.firm} onChange={(e) => setInvestorDraft({ ...investorDraft, firm: e.target.value })} placeholder="Firm or angel syndicate" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input required value={investorDraft.role} onChange={(e) => setInvestorDraft({ ...investorDraft, role: e.target.value })} placeholder="Role (e.g. Partner, Angel)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.stages} onChange={(e) => setInvestorDraft({ ...investorDraft, stages: e.target.value })} placeholder="Stages (comma separated)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.sectors} onChange={(e) => setInvestorDraft({ ...investorDraft, sectors: e.target.value })} placeholder="Sectors (comma separated)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.checkSize} onChange={(e) => setInvestorDraft({ ...investorDraft, checkSize: e.target.value })} placeholder="Check size (e.g. $50k–$250k)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.regions} onChange={(e) => setInvestorDraft({ ...investorDraft, regions: e.target.value })} placeholder="Regions (comma separated)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.portfolio} onChange={(e) => setInvestorDraft({ ...investorDraft, portfolio: e.target.value })} placeholder="Notable portfolio (optional)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={investorDraft.websiteUrl} onChange={(e) => setInvestorDraft({ ...investorDraft, websiteUrl: e.target.value })} placeholder="Website URL (https://...)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  </div>
                  <textarea required rows={2} value={investorDraft.thesis} onChange={(e) => setInvestorDraft({ ...investorDraft, thesis: e.target.value })} placeholder="Investment thesis and what founders should include in outreach" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <div className="flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                      {submitting ? 'Submitting…' : 'Submit for Review'}
                    </button>
                  </div>
                </form>
              )}

              {filteredInvestors.length === 0 ? (
                <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
                  <Landmark className="w-7 h-7 text-sky-400 mx-auto" />
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">No investor profiles match</p>
                  <p className="text-xs text-[#4b6584] dark:text-slate-300">Submit a real investor or syndicate profile to populate this directory.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredInvestors.map((inv) => {
                    const safeUrl = safeExternalUrl(inv.websiteUrl);
                    return (
                      <div key={inv.id} className="surface-sky-card rounded-2xl p-5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white inline-flex items-center gap-1.5">
                              {inv.name}
                              {inv.verified && <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />}
                            </h3>
                            <p className="text-xs text-[#4b6584] dark:text-slate-300">{inv.role} · {inv.firm}</p>
                          </div>
                          <span className={`text-[11px] font-semibold whitespace-nowrap ${inv.verified ? 'text-sky-600' : 'text-amber-600'}`}>
                            {inv.verified ? 'Verified' : 'User-submitted'}
                          </span>
                        </div>
                        <p className="text-xs text-[#334e68] dark:text-slate-200 leading-relaxed">{inv.thesis}</p>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-sky-100 dark:border-[#213758] text-[11px]">
                          <div>
                            <span className="text-[#64748b] block">Stages</span>
                            <span className="font-medium text-[#0f2744] dark:text-white">{inv.stages.join(', ') || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[#64748b] block">Check Size</span>
                            <span className="font-medium text-[#0f2744] dark:text-white tabular-nums">{inv.checkSize || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[#64748b] block">Sectors</span>
                            <span className="font-medium text-[#0f2744] dark:text-white">{inv.sectors.join(', ') || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[#64748b] block">Regions</span>
                            <span className="font-medium text-[#0f2744] dark:text-white">{inv.regions.join(', ') || '—'}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          {safeUrl ? (
                            <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-sky-600 hover:underline inline-flex items-center gap-1 font-medium">
                              Visit Website <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span />
                          )}
                          {currentUser?.uid === inv.ownerId && (
                            confirmDeleteKey === `inv:${inv.id}` ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await deleteInvestor(inv.id);
                                      setInvestors((prev) => prev.filter((x) => x.id !== inv.id));
                                      setConfirmDeleteKey(null);
                                      onToast('Investor profile removed.');
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'Could not delete profile.');
                                    }
                                  }}
                                  className="font-semibold text-rose-600 hover:underline"
                                >
                                  Confirm
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteKey(null)} className="text-[#4b6584]">
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`inv:${inv.id}`)}
                                className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Delete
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
          )}

          {/* ========== OPPORTUNITIES ========== */}
          {tab === 'opportunities' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={oppTypeFilter}
                  onChange={(e) => setOppTypeFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                >
                  <option value="all">All Opportunity Types</option>
                  {OPPORTUNITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (requireSignedIn()) setShowOppForm((v) => !v);
                  }}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showOppForm ? 'Cancel' : 'Post Opportunity'}
                </button>
              </div>

              {showOppForm && (
                <form onSubmit={(e) => void handleCreateOpp(e)} className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">Share Verified Opportunity</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input required value={oppDraft.title} onChange={(e) => setOppDraft({ ...oppDraft, title: e.target.value })} placeholder="Title" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input required value={oppDraft.organization} onChange={(e) => setOppDraft({ ...oppDraft, organization: e.target.value })} placeholder="Organization" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <select value={oppDraft.type} onChange={(e) => setOppDraft({ ...oppDraft, type: e.target.value as OpportunityListing['type'] })} className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]">
                      {OPPORTUNITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input required type="date" value={oppDraft.deadlineIso} onChange={(e) => setOppDraft({ ...oppDraft, deadlineIso: e.target.value })} className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={oppDraft.location} onChange={(e) => setOppDraft({ ...oppDraft, location: e.target.value })} placeholder="Location / Remote" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={oppDraft.region} onChange={(e) => setOppDraft({ ...oppDraft, region: e.target.value })} placeholder="Region (e.g. Global)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  </div>
                  <input value={oppDraft.eligibility} onChange={(e) => setOppDraft({ ...oppDraft, eligibility: e.target.value })} placeholder="Eligibility criteria" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <input required value={oppDraft.sourceUrl} onChange={(e) => setOppDraft({ ...oppDraft, sourceUrl: e.target.value })} placeholder="Official source / application URL (https://...)" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <textarea required rows={2} value={oppDraft.summary} onChange={(e) => setOppDraft({ ...oppDraft, summary: e.target.value })} placeholder="Brief description of the program, funding, or role" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <div className="flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                      {submitting ? 'Publishing…' : 'Publish Opportunity'}
                    </button>
                  </div>
                </form>
              )}

              {filteredOpps.length === 0 ? (
                <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
                  <Sparkles className="w-7 h-7 text-sky-400 mx-auto" />
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">No opportunities listed yet</p>
                  <p className="text-xs text-[#4b6584] dark:text-slate-300">Share hackathons, grants, scholarships, accelerators, or jobs with verified links.</p>
                </div>
              ) : (
                <div className="divide-y divide-sky-100 dark:divide-[#213758] surface-sky-card rounded-2xl overflow-hidden">
                  {filteredOpps.map((opp) => {
                    const safeUrl = safeExternalUrl(opp.sourceUrl);
                    return (
                      <div key={opp.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">{opp.type}</span>
                            <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white">{opp.title}</h3>
                          </div>
                          <p className="text-xs font-medium text-[#334e68] dark:text-slate-200">
                            {opp.organization} · {opp.location} ({opp.region})
                          </p>
                          <p className="text-xs text-[#4b6584] dark:text-slate-300 leading-relaxed">{opp.summary}</p>
                          {opp.eligibility && (
                            <p className="text-[11px] text-[#64748b]">Eligibility: {opp.eligibility}</p>
                          )}
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <span className="text-xs font-semibold text-[#0f2744] dark:text-white tabular-nums">
                            Due {opp.deadlineIso || 'Rolling'}
                          </span>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-sky px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              Apply <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {currentUser?.uid === opp.ownerId && (
                            confirmDeleteKey === `opp:${opp.id}` ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await deleteOpportunity(opp.id);
                                      setOpportunities((prev) => prev.filter((x) => x.id !== opp.id));
                                      setConfirmDeleteKey(null);
                                      onToast('Opportunity deleted.');
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'Could not delete opportunity.');
                                    }
                                  }}
                                  className="font-semibold text-rose-600 hover:underline"
                                >
                                  Confirm
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteKey(null)} className="text-[#4b6584]">
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`opp:${opp.id}`)}
                                className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Delete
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
          )}

          {/* ========== MARKETPLACE & ORDERS ========== */}
          {tab === 'marketplace' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={serviceCatFilter}
                  onChange={(e) => setServiceCatFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                >
                  <option value="all">All Service Categories</option>
                  {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (requireSignedIn()) setShowServiceForm((v) => !v);
                  }}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showServiceForm ? 'Cancel' : 'List a Service'}
                </button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/20 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                Payment disclosure: Meridian tracks service requests and order statuses only. Online escrow/checkout requires connecting a payment provider (such as Stripe) before processing funds.
              </div>

              {showServiceForm && (
                <form onSubmit={(e) => void handleCreateService(e)} className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">Offer a Professional Service</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input required value={serviceDraft.title} onChange={(e) => setServiceDraft({ ...serviceDraft, title: e.target.value })} placeholder="Service title" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <select value={serviceDraft.category} onChange={(e) => setServiceDraft({ ...serviceDraft, category: e.target.value as MarketplaceService['category'] })} className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]">
                      {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input required type="number" min={0} value={serviceDraft.priceUsd} onChange={(e) => setServiceDraft({ ...serviceDraft, priceUsd: Number(e.target.value) })} placeholder="Starting price (USD)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input required type="number" min={1} value={serviceDraft.deliveryDays} onChange={(e) => setServiceDraft({ ...serviceDraft, deliveryDays: Number(e.target.value) })} placeholder="Delivery days" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  </div>
                  <input value={serviceDraft.portfolioUrl} onChange={(e) => setServiceDraft({ ...serviceDraft, portfolioUrl: e.target.value })} placeholder="Portfolio URL (https://...)" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <textarea required rows={3} value={serviceDraft.description} onChange={(e) => setServiceDraft({ ...serviceDraft, description: e.target.value })} placeholder="Deliverables, scope, and ideal client" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <div className="flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                      {submitting ? 'Publishing…' : 'Publish Service'}
                    </button>
                  </div>
                </form>
              )}

              {filteredServices.length === 0 ? (
                <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
                  <ShoppingBag className="w-7 h-7 text-sky-400 mx-auto" />
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">No services listed yet</p>
                  <p className="text-xs text-[#4b6584] dark:text-slate-300">List development, design, marketing, or advisory services for founders.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredServices.map((svc) => {
                    const safeUrl = safeExternalUrl(svc.portfolioUrl);
                    const avg =
                      svc.reviews.length > 0
                        ? (svc.reviews.reduce((a, r) => a + r.rating, 0) / svc.reviews.length).toFixed(1)
                        : null;
                    return (
                      <div key={svc.id} className="surface-sky-card rounded-2xl p-5 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">{svc.category}</span>
                            <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white">{svc.title}</h3>
                            <p className="text-xs text-[#64748b]">By {svc.sellerName} (@{svc.sellerHandle})</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-display font-bold text-base text-[#0f2744] dark:text-white tabular-nums">
                              ${svc.priceUsd.toLocaleString()}
                            </p>
                            <p className="text-[11px] text-[#64748b] tabular-nums">{svc.deliveryDays}d delivery</p>
                          </div>
                        </div>
                        <p className="text-xs text-[#334e68] dark:text-slate-300 leading-relaxed flex-1">{svc.description}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sky-100 dark:border-[#213758]">
                          <div className="flex items-center gap-3 text-[11px]">
                            {avg ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-600 tabular-nums">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {avg} ({svc.reviews.length})
                              </span>
                            ) : (
                              <span className="text-[#64748b]">No reviews yet</span>
                            )}
                            {safeUrl && (
                              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-sky-600 hover:underline inline-flex items-center gap-1">
                                Portfolio <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireSignedIn()) return;
                                setActiveReviewServiceId(activeReviewServiceId === svc.id ? null : svc.id);
                              }}
                              className="text-xs font-semibold text-[#4b6584] hover:text-sky-600"
                            >
                              Review
                            </button>
                              {currentUser?.uid === svc.sellerId && (
                                confirmDeleteKey === `svc:${svc.id}` ? (
                                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await deleteService(svc.id);
                                          setServices((prev) => prev.filter((x) => x.id !== svc.id));
                                          setConfirmDeleteKey(null);
                                          onToast('Service removed.');
                                        } catch (err) {
                                          onToast(err instanceof Error ? err.message : 'Could not delete service.');
                                        }
                                      }}
                                      className="font-semibold text-rose-600 hover:underline"
                                    >
                                      Confirm
                                    </button>
                                    <button type="button" onClick={() => setConfirmDeleteKey(null)} className="text-[#4b6584]">
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(`svc:${svc.id}`)}
                                    className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                )
                              )}
                              {currentUser?.uid !== svc.sellerId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!requireSignedIn()) return;
                                    setActiveOrderService(svc);
                                  }}
                                  className="btn-sky px-3 py-1.5 rounded-lg text-xs font-semibold"
                                >
                                  Request Order
                                </button>
                              )}
                          </div>
                        </div>

                        {activeReviewServiceId === svc.id && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} className="px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]">
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}/5</option>)}
                            </select>
                            <input value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Write a review…" className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                            <button type="button" onClick={() => void handleReviewService(svc.id)} className="btn-sky px-3 py-1.5 rounded-lg text-xs font-semibold">
                              Post
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Orders Tracker */}
              {currentUser && (
                <div className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white tabular-nums">
                    Your Order Requests ({orders.length})
                  </h3>
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#4b6584] dark:text-slate-300">Orders you place or receive will appear here.</p>
                  ) : (
                    <div className="divide-y divide-sky-100 dark:divide-[#213758]">
                      {orders.map((ord) => (
                        <div key={ord.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-[#0f2744] dark:text-white">
                              {ord.serviceTitle} · <span className="tabular-nums">${ord.priceUsd.toLocaleString()}</span>
                            </p>
                            <p className="text-[#4b6584] dark:text-slate-300">
                              Buyer: {ord.buyerName} · Seller: {ord.sellerName}
                            </p>
                            <p className="text-[#64748b] truncate">{ord.brief}</p>
                          </div>
                          <select
                            value={ord.status}
                            onChange={(e) => void handleOrderStatus(ord.id, e.target.value as MarketplaceOrder['status'])}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-xs font-semibold shrink-0"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>{st.replace('_', ' ')}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========== LEARNING HUB ========== */}
          {tab === 'learning' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={learningCatFilter}
                  onChange={(e) => setLearningCatFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
                >
                  <option value="all">All Learning Categories</option>
                  {LEARNING_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (requireSignedIn()) setShowLearningForm((v) => !v);
                  }}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showLearningForm ? 'Cancel' : 'Publish Resource'}
                </button>
              </div>

              {showLearningForm && (
                <form onSubmit={(e) => void handleCreateLearning(e)} className="surface-sky-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">Publish Learning Resource</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input required value={learningDraft.title} onChange={(e) => setLearningDraft({ ...learningDraft, title: e.target.value })} placeholder="Resource title" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <select value={learningDraft.category} onChange={(e) => setLearningDraft({ ...learningDraft, category: e.target.value as LearningResource['category'] })} className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]">
                      {LEARNING_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={learningDraft.format} onChange={(e) => setLearningDraft({ ...learningDraft, format: e.target.value as LearningResource['format'] })} className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]">
                      {LEARNING_FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={learningDraft.durationLabel} onChange={(e) => setLearningDraft({ ...learningDraft, durationLabel: e.target.value })} placeholder="Duration (e.g. 12 min read)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                    <input value={learningDraft.resourceUrl} onChange={(e) => setLearningDraft({ ...learningDraft, resourceUrl: e.target.value })} placeholder="External link (optional https://...)" className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  </div>
                  <input required value={learningDraft.summary} onChange={(e) => setLearningDraft({ ...learningDraft, summary: e.target.value })} placeholder="Short summary" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <textarea required rows={4} value={learningDraft.content} onChange={(e) => setLearningDraft({ ...learningDraft, content: e.target.value })} placeholder="Full guide, checklist, or workshop notes…" className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169]" />
                  <div className="flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                      {submitting ? 'Publishing…' : 'Publish'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredLearning.map((res) => {
                  const bookmarked = Boolean(currentUser && res.bookmarks.includes(currentUser.uid));
                  return (
                    <div key={res.id} className="surface-sky-card rounded-2xl p-5 flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                            {res.category} · {res.format} · {res.durationLabel}
                          </p>
                          <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white mt-0.5">{res.title}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleBookmarkLearning(res.id)}
                          aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark resource'}
                          className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                            bookmarked ? 'border-sky-500 bg-sky-50 text-sky-600' : 'border-sky-200 dark:border-[#274169] text-[#64748b] hover:text-sky-600'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-sky-600' : ''}`} />
                        </button>
                      </div>
                      <p className="text-xs text-[#4b6584] dark:text-slate-300 leading-relaxed flex-1">{res.summary}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-sky-100 dark:border-[#213758] text-xs">
                        <span className="text-[#64748b]">By {res.authorName}</span>
                        <div className="flex items-center gap-3">
                          {currentUser?.uid === res.authorId && (
                            confirmDeleteKey === `learn:${res.id}` ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await deleteLearning(res.id);
                                      setLearning((prev) => prev.filter((x) => x.id !== res.id));
                                      setConfirmDeleteKey(null);
                                      onToast('Resource deleted.');
                                    } catch (err) {
                                      onToast(err instanceof Error ? err.message : 'Could not delete resource.');
                                    }
                                  }}
                                  className="font-semibold text-rose-600 hover:underline"
                                >
                                  Confirm
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteKey(null)} className="text-[#4b6584]">
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`learn:${res.id}`)}
                                className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Delete
                              </button>
                            )
                          )}
                          <button type="button" onClick={() => setActiveLearningItem(res)} className="font-semibold text-sky-600 hover:underline">
                            Read Guide
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Order Request Modal */}
      {activeOrderService && (
        <div className="fixed inset-0 z-50 bg-[#0f2744]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={(e) => void handlePlaceOrder(e)} className="bg-white dark:bg-[#0f1b2d] border border-sky-200 dark:border-[#274169] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white">Request Order</h3>
                <p className="text-xs text-[#4b6584] dark:text-slate-300">
                  {activeOrderService.title} · <span className="tabular-nums">${activeOrderService.priceUsd.toLocaleString()}</span>
                </p>
              </div>
              <button type="button" onClick={() => setActiveOrderService(null)} className="text-[#64748b] hover:text-[#0f2744]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              required
              rows={4}
              value={orderBrief}
              onChange={(e) => setOrderBrief(e.target.value)}
              placeholder="Describe scope, goals, and target deadline…"
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            />
            <p className="text-[11px] text-[#64748b]">
              No charge is processed here. Coordinate payment directly with the provider or connect Stripe in production.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveOrderService(null)} className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50">
                {submitting ? 'Sending…' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Learning Reader Modal */}
      {activeLearningItem && (
        <div className="fixed inset-0 z-50 bg-[#0f2744]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f1b2d] border border-sky-200 dark:border-[#274169] rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-sky-100 dark:border-[#213758] flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-sky-600">
                  {activeLearningItem.category} · {activeLearningItem.format} · {activeLearningItem.durationLabel}
                </p>
                <h3 className="font-display font-bold text-lg text-[#0f2744] dark:text-white mt-0.5">
                  {activeLearningItem.title}
                </h3>
                <p className="text-xs text-[#64748b]">By {activeLearningItem.authorName}</p>
              </div>
              <button type="button" onClick={() => setActiveLearningItem(null)} className="text-[#64748b] hover:text-[#0f2744]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm text-[#334e68] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {activeLearningItem.content}
            </div>
            <div className="px-6 py-3 border-t border-sky-100 dark:border-[#213758] flex items-center justify-between">
              {safeExternalUrl(activeLearningItem.resourceUrl) ? (
                <a
                  href={safeExternalUrl(activeLearningItem.resourceUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-sky-600 hover:underline inline-flex items-center gap-1"
                >
                  External Source <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span />
              )}
              <button type="button" onClick={() => setActiveLearningItem(null)} className="btn-sky px-4 py-1.5 rounded-lg text-xs font-semibold">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
