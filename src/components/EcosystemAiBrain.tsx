import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Brain,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Edit3,
  Layers,
  Loader2,
  Rocket,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AIMemoryItem, StartupBuilderProject, UserProfile } from '../shared/types';
import {
  addWorkspaceTask,
  clearAiMemories,
  createAiMemory,
  createWorkspace,
  deleteAiMemory,
  deleteStartupBlueprint,
  fetchAiAgents,
  fetchAiMemories,
  fetchStartupBlueprints,
  generateBlueprintWithAi,
  runAiAgent,
  saveStartupBlueprint,
  updateAiMemory,
  type AgentDef,
  type AgentResult,
} from '../lib/ecosystemApi';
import { createProject } from '../lib/dataService';

const BUILDER_STEPS: Array<{ key: keyof StartupBuilderProject; label: string; hint: string }> = [
  { key: 'ideaDescription', label: '01. Idea Description', hint: 'What are you building and why now?' },
  { key: 'problem', label: '02. Problem Identification', hint: 'What painful, frequent problem exists today?' },
  { key: 'targetAudience', label: '03. Target Audience', hint: 'Who is the sharpest initial customer segment?' },
  { key: 'marketResearch', label: '04. Market Research', hint: 'Demand signals and validation experiments needed.' },
  { key: 'competitorAnalysis', label: '05. Competitor Analysis', hint: 'Existing alternatives and switching costs.' },
  { key: 'businessModel', label: '06. Business Model', hint: 'Pricing, revenue streams, and unit economics.' },
  { key: 'productRoadmap', label: '07. Product Roadmap', hint: 'MVP scope (30 days), Beta (60 days), Scale (90 days).' },
  { key: 'branding', label: '08. Branding & Naming', hint: 'Positioning, voice, and naming directions.' },
  { key: 'websitePlan', label: '09. Website Planning', hint: 'Landing page sections, proof points, and primary CTA.' },
  { key: 'technicalRequirements', label: '10. Technical Requirements', hint: 'Stack, architecture, data model, and security.' },
  { key: 'launchStrategy', label: '11. Launch Strategy', hint: 'First 10-50 early users and launch sequencing.' },
  { key: 'marketingPlan', label: '12. Marketing Plan', hint: 'Repeatable distribution channels and content loops.' },
];

export function MultiAgentBrainPanel({
  currentUser,
  onToast,
}: {
  currentUser: UserProfile | null;
  onToast?: (msg: string) => void;
}) {
  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [selectedId, setSelectedId] = useState<string>('startup-advisor');
  const [includeMemory, setIncludeMemory] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AgentResult | null>(null);
  const [history, setHistory] = useState<Array<{ role: string; text: string }>>([]);

  useEffect(() => {
    void fetchAiAgents()
      .then((res) => setAgents(res.agents))
      .catch(() => {});
  }, []);

  const activeAgent = agents.find((a) => a.id === selectedId) || agents[0];

  const handleRun = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q || !activeAgent || busy) return;
    setBusy(true);
    setError('');
    try {
      const userContext = currentUser
        ? `Name: ${currentUser.name}\nRole: ${currentUser.entrepreneurRole || currentUser.category}\nHeadline: ${currentUser.headline}\nIndustry: ${currentUser.industry}\nSkills: ${currentUser.skills.join(', ')}\nAmbitions: ${currentUser.ambitions}`
        : undefined;
      const out = await runAiAgent({
        agentId: activeAgent.id,
        prompt: q,
        userContext,
        includeMemory: Boolean(currentUser && includeMemory),
        history,
      });
      setResult(out);
      setHistory((prev) => [
        ...prev.slice(-4),
        { role: 'user', text: q },
        { role: 'assistant', text: out.summary },
      ]);
      if (!customPrompt) setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Agent request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToMemory = async () => {
    if (!result || !currentUser) return;
    try {
      await createAiMemory({
        category: 'strategy',
        title: `${result.agentName}: ${result.deliverableLabel}`.slice(0, 95),
        content: `${result.summary}\nNext actions: ${result.nextActions.slice(0, 3).join('; ')}`.slice(0, 1100),
      });
      onToast?.('Saved agent brief to AI Memory.');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not save memory.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-4 surface-sky-card rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between px-1 pb-2 border-b border-sky-100 dark:border-[#233a5e]">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-slate-100 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-500" />
            12 Specialized Agents
          </h3>
          <span className="text-[11px] text-[#4b6584] tabular-nums">{agents.length || 12}</span>
        </div>
        <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
          {agents.map((ag) => (
            <button
              key={ag.id}
              type="button"
              onClick={() => {
                setSelectedId(ag.id);
                setError('');
                setResult(null);
                setHistory([]);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                selectedId === ag.id
                  ? 'bg-sky-50 dark:bg-sky-500/20 border-sky-300 dark:border-sky-500/50 text-[#0f2744] dark:text-white'
                  : 'bg-transparent border-transparent hover:bg-sky-50/60 dark:hover:bg-white/5 text-[#334e68] dark:text-slate-300'
              }`}
            >
              <p className="text-xs font-semibold truncate">{ag.name}</p>
              <p className="text-[11px] text-[#4b6584] dark:text-slate-400 line-clamp-1 mt-0.5">{ag.focus}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 space-y-4">
        <div className="surface-sky-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs text-sky-600 dark:text-sky-400 font-medium">
                {activeAgent?.deliverableLabel || 'Specialized Deliverable'}
              </p>
              <h3 className="font-display font-semibold text-lg text-[#0f2744] dark:text-white">
                {activeAgent?.name || 'Meridian AI Agent'}
              </h3>
              <p className="text-xs text-[#4b6584] mt-0.5">{activeAgent?.focus}</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#334e68] dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMemory}
                onChange={(e) => setIncludeMemory(e.target.checked)}
                disabled={!currentUser}
                className="accent-sky-600 rounded"
              />
              Use approved AI Memory
            </label>
          </div>

          <div className="space-y-2.5">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`Describe your goal or question for ${activeAgent?.name || 'this agent'}…`}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#4b6584]">
                Structured workflow backed by server-side Gemini Interactions API.
              </span>
              <button
                type="button"
                disabled={busy || !prompt.trim()}
                onClick={() => void handleRun()}
                className="btn-sky inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {busy ? 'Analyzing…' : 'Run Agent'}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>

        {result && (
          <div className="surface-sky-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-100 dark:border-[#233a5e] pb-4">
              <div>
                <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                  {result.agentName} · {result.deliverableLabel}
                </p>
                <p className="text-sm text-[#0f2744] dark:text-slate-100 leading-relaxed mt-1.5">
                  {result.summary}
                </p>
              </div>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => void handleSaveToMemory()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-[#233a5e] text-xs font-medium text-[#0f2744] dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-white/5 shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-sky-500" />
                  Save to Memory
                </button>
              )}
            </div>

            <div className="space-y-4">
              {result.sections.map((sec, idx) => (
                <div key={idx} className="pb-3 border-b border-sky-100/70 dark:border-[#233a5e]/70 last:border-b-0">
                  <h4 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
                    {sec.heading}
                  </h4>
                  <p className="text-sm text-[#334e68] dark:text-slate-300 leading-relaxed whitespace-pre-wrap mt-1">
                    {sec.content}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-sky-100 dark:border-[#233a5e]">
              <div className="space-y-2">
                <h5 className="text-xs font-semibold text-sky-700 dark:text-sky-400">Concrete next actions</h5>
                <ul className="space-y-1.5 text-xs text-[#334e68] dark:text-slate-300">
                  {result.nextActions.map((act, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h5 className="text-xs font-semibold text-amber-700 dark:text-amber-400">Risks &amp; caveats</h5>
                <ul className="space-y-1.5 text-xs text-[#334e68] dark:text-slate-300 list-disc pl-4">
                  {result.risksOrCaveats.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            {result.followUpPrompts.length > 0 && (
              <div className="pt-3 border-t border-sky-100 dark:border-[#233a5e] flex flex-wrap gap-2">
                {result.followUpPrompts.map((fp, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => void handleRun(fp)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-[#233a5e] bg-sky-50/70 dark:bg-[#0e1a2c] text-xs text-[#0f2744] dark:text-slate-200 hover:bg-sky-100 dark:hover:bg-sky-500/20 transition-colors text-left"
                  >
                    <ChevronRight className="w-3 h-3 text-sky-500 shrink-0" />
                    <span className="truncate max-w-xs">{fp}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function StartupBuilderPanel({
  currentUser,
  onOpenWorkspaces,
  onOpenProjects,
  onToast,
}: {
  currentUser: UserProfile | null;
  onOpenWorkspaces?: () => void;
  onOpenProjects?: () => void;
  onToast?: (msg: string) => void;
}) {
  const [projects, setProjects] = useState<StartupBuilderProject[]>([]);
  const [draft, setDraft] = useState<Partial<StartupBuilderProject>>({
    title: '',
    ideaDescription: '',
    problem: '',
    targetAudience: '',
    marketResearch: '',
    competitorAnalysis: '',
    businessModel: '',
    productRoadmap: '',
    branding: '',
    websitePlan: '',
    technicalRequirements: '',
    launchStrategy: '',
    marketingPlan: '',
    currentStep: 1,
  });
  const [busyField, setBusyField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState<'workspace' | 'project' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    void fetchStartupBlueprints()
      .then((res) => setProjects(res.projects))
      .catch(() => {});
  }, [currentUser]);

  const handleGenerate = async (focusField?: string) => {
    if (!draft.title?.trim() || !draft.ideaDescription?.trim()) {
      setError('Enter a startup title and idea description first.');
      return;
    }
    setBusyField(focusField || 'all');
    setError('');
    try {
      const currentDraft: Record<string, string> = {};
      for (const s of BUILDER_STEPS) {
        const val = draft[s.key];
        if (typeof val === 'string' && val.trim()) currentDraft[s.key] = val;
      }
      const generated = await generateBlueprintWithAi({
        title: draft.title.trim(),
        ideaDescription: draft.ideaDescription.trim(),
        focusField,
        currentDraft,
      });
      setDraft((prev) => ({ ...prev, ...generated }));
      onToast?.(focusField ? `Generated ${focusField}.` : 'Full startup blueprint drafted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setBusyField(null);
    }
  };

  const handleSave = async () => {
    if (!currentUser) {
      onToast?.('Sign in to save your startup blueprints.');
      return;
    }
    if (!draft.title?.trim()) {
      setError('Startup title is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await saveStartupBlueprint({
        ...draft,
        title: draft.title.trim(),
        ideaDescription: draft.ideaDescription || '',
      });
      setDraft(saved);
      setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      onToast?.(`Blueprint saved (${saved.progressPercent}% complete).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save blueprint.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteStartupBlueprint(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      if (draft.id === id) setDraft({ title: '', ideaDescription: '', currentStep: 1 });
      onToast?.('Blueprint deleted.');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not delete blueprint.');
    }
  };

  const handleCreateWorkspaceFromBlueprint = async () => {
    if (!currentUser) {
      onToast?.('Sign in to create a workspace.');
      return;
    }
    if (!draft.title?.trim()) {
      setError('Enter a startup title first.');
      return;
    }
    setHandoffBusy('workspace');
    setError('');
    try {
      const ws = await createWorkspace({
        name: draft.title.trim(),
        description: (draft.ideaDescription || draft.problem || 'Startup execution workspace').slice(0, 280),
        industry: currentUser.industry || 'Software & AI',
      });
      const starterTasks = [
        { title: 'Validate problem & target customer interviews', desc: draft.problem || draft.targetAudience || '' },
        { title: 'Build initial MVP & technical architecture', desc: draft.technicalRequirements || draft.productRoadmap || '' },
        { title: 'Execute launch strategy & first 10 users', desc: draft.launchStrategy || draft.marketingPlan || '' },
      ];
      for (const t of starterTasks) {
        await addWorkspaceTask(ws.id, {
          title: t.title,
          description: t.desc.slice(0, 350),
          priority: 'high',
        });
      }
      onToast?.(`Workspace "${ws.name}" created with 3 sprint tasks.`);
      onOpenWorkspaces?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace.');
    } finally {
      setHandoffBusy(null);
    }
  };

  const handlePublishProjectFromBlueprint = async () => {
    if (!currentUser) {
      onToast?.('Sign in to publish to Projects.');
      return;
    }
    if (!draft.title?.trim() || !draft.ideaDescription?.trim()) {
      setError('Enter a startup title and idea description first.');
      return;
    }
    setHandoffBusy('project');
    setError('');
    try {
      await createProject(currentUser, {
        title: draft.title.trim(),
        tagline: draft.ideaDescription.trim().slice(0, 120),
        mission: [draft.problem, draft.businessModel, draft.targetAudience].filter(Boolean).join('\n\n') || draft.ideaDescription.trim(),
        progress: draft.productRoadmap || 'Early startup blueprint drafted via Meridian AI Builder.',
        stage: 'Concept',
        industry: currentUser.industry || 'Software & AI',
        neededSkills: currentUser.lookingFor.length > 0 ? currentUser.lookingFor : ['Engineering', 'Product'],
        neededRoles: ['Co-Founder', 'Collaborator'],
        bannerUrl: '',
        introVideoUrl: '',
        city: currentUser.city || 'Global',
        country: currentUser.country || 'Remote',
        visibility: 'public',
      });
      onToast?.(`"${draft.title.trim()}" published to Projects & Startups.`);
      onOpenProjects?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish project.');
    } finally {
      setHandoffBusy(null);
    }
  };

  const completedCount = BUILDER_STEPS.filter((s) => {
    const val = draft[s.key];
    return typeof val === 'string' && val.trim().length > 0;
  }).length;
  const pct = Math.round((completedCount / BUILDER_STEPS.length) * 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-4 surface-sky-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-sky-100 dark:border-[#233a5e] pb-2">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-500" />
            Saved Blueprints
          </h3>
          <button
            type="button"
            onClick={() => setDraft({ title: '', ideaDescription: '', currentStep: 1 })}
            className="text-xs font-medium text-sky-600 hover:underline"
          >
            New
          </button>
        </div>
        {!currentUser ? (
          <p className="text-xs text-[#4b6584] py-4">Sign in to save and resume your startup blueprints.</p>
        ) : projects.length === 0 ? (
          <p className="text-xs text-[#4b6584] py-4">No saved blueprints yet. Draft one on the right and click Save.</p>
        ) : (
          <div className="space-y-2">
            {projects.map((proj) => (
              <div
                key={proj.id}
                className={`p-3 rounded-xl border transition-colors ${
                  draft.id === proj.id
                    ? 'bg-sky-50 dark:bg-sky-500/20 border-sky-300'
                    : 'border-sky-100 dark:border-[#233a5e] hover:bg-sky-50/50 dark:hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(proj)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-xs font-semibold text-[#0f2744] dark:text-white truncate">{proj.title}</p>
                    <p className="text-[11px] text-[#4b6584] tabular-nums mt-0.5">{proj.progressPercent}% complete</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(proj.id)}
                    className="text-[#4b6584] hover:text-rose-600 p-1"
                    aria-label="Delete blueprint"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 surface-sky-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-100 dark:border-[#233a5e] pb-4">
          <div>
            <h3 className="font-display font-semibold text-lg text-[#0f2744] dark:text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-sky-500" />
              AI Startup Builder (12-Stage Canvas)
            </h3>
            <p className="text-xs text-[#4b6584] mt-0.5 tabular-nums">
              Stage {draft.currentStep || 1} of {BUILDER_STEPS.length} · {completedCount} completed ({pct}%)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyField !== null}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 dark:border-[#233a5e] text-xs font-semibold text-[#0f2744] dark:text-slate-100 hover:bg-sky-50 dark:hover:bg-white/5 disabled:opacity-50"
            >
              {busyField === 'all' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-sky-500" />}
              Draft All with AI
            </button>
            <button
              type="button"
              disabled={handoffBusy !== null || !draft.title?.trim()}
              onClick={() => void handleCreateWorkspaceFromBlueprint()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-[#233a5e] text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-white/5 disabled:opacity-50"
            >
              {handoffBusy === 'workspace' ? 'Creating…' : 'Launch Workspace'}
            </button>
            <button
              type="button"
              disabled={handoffBusy !== null || !draft.title?.trim() || !draft.ideaDescription?.trim()}
              onClick={() => void handlePublishProjectFromBlueprint()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-[#233a5e] text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-white/5 disabled:opacity-50"
            >
              {handoffBusy === 'project' ? 'Publishing…' : 'Publish to Projects'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : 'Save Project'}
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full bg-sky-100 dark:bg-[#0e1a2c] rounded-full overflow-hidden">
          <div className="h-full bg-sky-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#334e68] dark:text-slate-300 mb-1">Startup Name / Working Title</label>
          <input
            value={draft.title || ''}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="e.g. GridPulse Cold-Chain Logistics"
            className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
          />
        </div>

        <div className="space-y-4">
          {BUILDER_STEPS.map((step, idx) => {
            const val = typeof draft[step.key] === 'string' ? (draft[step.key] as string) : '';
            const canGenerateSingle = step.key !== 'ideaDescription';
            const stepNum = idx + 1;
            const isCurrent = draft.currentStep === stepNum;
            return (
              <div
                key={step.key}
                className={`space-y-1 rounded-xl p-2.5 -mx-2.5 transition-colors ${
                  isCurrent ? 'bg-sky-50/60 dark:bg-sky-500/10' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, currentStep: stepNum }))}
                    className="text-left text-xs font-semibold text-[#0f2744] dark:text-slate-100 hover:text-sky-600"
                  >
                    {step.label}
                  </button>
                  {canGenerateSingle && (
                    <button
                      type="button"
                      disabled={busyField !== null}
                      onClick={() => void handleGenerate(step.key)}
                      className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-50"
                    >
                      {busyField === step.key ? 'Drafting…' : 'Draft section'}
                    </button>
                  )}
                </div>
                <textarea
                  rows={step.key === 'ideaDescription' ? 3 : 2}
                  value={val}
                  onFocus={() => setDraft((prev) => ({ ...prev, currentStep: stepNum }))}
                  onChange={(e) => setDraft({ ...draft, [step.key]: e.target.value, currentStep: stepNum })}
                  placeholder={step.hint}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AiMemoryPanel({
  currentUser,
  onToast,
}: {
  currentUser: UserProfile | null;
  onToast?: (msg: string) => void;
}) {
  const [items, setItems] = useState<AIMemoryItem[]>([]);
  const [category, setCategory] = useState<AIMemoryItem['category']>('goal');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    void fetchAiMemories()
      .then((res) => setItems(res.items))
      .catch(() => {});
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="surface-sky-card rounded-2xl p-8 text-center space-y-2">
        <Brain className="w-6 h-6 text-sky-500 mx-auto" />
        <p className="text-sm font-semibold text-[#0f2744] dark:text-white">Permission-Based AI Memory</p>
        <p className="text-xs text-[#4b6584] max-w-md mx-auto">
          Sign in to inspect, add, edit, or delete the context facts Meridian AI agents can reference for you.
        </p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateAiMemory(editingId, { category, title, content });
        setItems((prev) => prev.map((m) => (m.id === editingId ? updated : m)));
        setEditingId(null);
        onToast?.('Memory updated.');
      } else {
        const created = await createAiMemory({ category, title, content });
        setItems((prev) => [created, ...prev]);
        onToast?.('Memory added.');
      }
      setTitle('');
      setContent('');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not save memory.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form onSubmit={(e) => void handleSave(e)} className="lg:col-span-5 surface-sky-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white flex items-center gap-2">
          <Brain className="w-4 h-4 text-sky-500" />
          {editingId ? 'Edit Context Memory' : 'Add Context Memory'}
        </h3>
        <p className="text-xs text-[#4b6584]">
          Only memories you store here are shared with Meridian AI agents when &ldquo;Use approved AI Memory&rdquo; is checked.
        </p>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as AIMemoryItem['category'])}
          className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
        >
          <option value="preference">Preference</option>
          <option value="project">Startup Project</option>
          <option value="goal">Business Goal</option>
          <option value="strategy">Saved Strategy</option>
          <option value="decision">Important Decision</option>
          <option value="note">Note</option>
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short title (e.g. Target ICP)"
          className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
        />
        <textarea
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="What should your agents remember?"
          className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
        />
        <div className="flex items-center justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setTitle('');
                setContent('');
              }}
              className="px-3 py-2 text-xs text-[#4b6584]"
            >
              Cancel
            </button>
          )}
          <button type="submit" disabled={saving} className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold">
            {editingId ? 'Update' : 'Save Memory'}
          </button>
        </div>
      </form>

      <div className="lg:col-span-7 surface-sky-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-sky-100 dark:border-[#233a5e] pb-2">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white tabular-nums">
            Stored Memories ({items.length})
          </h3>
          {items.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await clearAiMemories();
                  setItems([]);
                  onToast?.('All AI memories cleared.');
                } catch (err) {
                  onToast?.(err instanceof Error ? err.message : 'Could not clear AI memories.');
                }
              }}
              className="text-xs text-rose-600 hover:underline"
            >
              Clear All
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="text-xs text-[#4b6584] py-6 text-center">No context memories stored yet.</p>
        ) : (
          <div className="divide-y divide-sky-100 dark:divide-[#233a5e]">
            {items.map((m) => (
              <div key={m.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-sky-600 dark:text-sky-400 font-medium capitalize">{m.category}</p>
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">{m.title}</p>
                  <p className="text-xs text-[#334e68] dark:text-slate-300 whitespace-pre-wrap mt-1">{m.content}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Edit memory"
                    onClick={() => {
                      setEditingId(m.id);
                      setCategory(m.category);
                      setTitle(m.title);
                      setContent(m.content);
                    }}
                    className="p-1.5 rounded-lg text-[#4b6584] hover:bg-sky-50 dark:hover:bg-white/5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete memory"
                    onClick={async () => {
                      try {
                        await deleteAiMemory(m.id);
                        setItems((prev) => prev.filter((x) => x.id !== m.id));
                        onToast?.('Memory deleted.');
                      } catch (err) {
                        onToast?.(err instanceof Error ? err.message : 'Could not delete memory.');
                      }
                    }}
                    className="p-1.5 rounded-lg text-[#4b6584] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
