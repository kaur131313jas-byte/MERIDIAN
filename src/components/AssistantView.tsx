import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  Brain,
  Calendar,
  Compass,
  Copy,
  Cpu,
  Eye,
  FolderKanban,
  Languages,
  MessageSquare,
  Rocket,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { ProjectShowcase, UserProfile } from '../shared/types';
import { computeSmartMatches } from '../lib/matching';
import { Avatar } from './Media';
import { AiMemoryPanel, MultiAgentBrainPanel, StartupBuilderPanel } from './EcosystemAiBrain';

interface AssistantViewProps {
  currentUser: UserProfile | null;
  profiles: UserProfile[];
  projects: ProjectShowcase[];
  onOpenProfile?: (uid: string) => void;
  onStartChat?: (target: UserProfile) => void;
  onOpenProjects?: () => void;
  onOpenWorkspaces?: () => void;
  onToast?: (msg: string) => void;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'Who in the network complements my skills best for launching a product?',
  'Help me write a sharp 45-second founder introduction script.',
  'Draft a warm, non-transactional outreach message to a technical co-founder.',
  'Which startup projects and communities match my goals right now?',
];

export function AssistantView({
  currentUser,
  profiles,
  projects,
  onOpenProfile,
  onStartChat,
  onOpenProjects,
  onOpenWorkspaces,
  onToast,
}: AssistantViewProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'agents' | 'builder' | 'memory' | 'toolkit'>('agents');
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Tell me what you are building or the kind of partner you want to meet. I can recommend complementary builders from Meridian, surface relevant startup opportunities, sharpen your introduction script, or draft collaboration outreach notes.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Creator AI Toolkit states
  const [tool, setTool] = useState<'captions' | 'ideas' | 'translate' | 'alt' | 'engagement'>('captions');
  const [toolBusy, setToolBusy] = useState(false);
  const [toolError, setToolError] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  const [capTopic, setCapTopic] = useState('');
  const [capTone, setCapTone] = useState('Thoughtful & direct');
  const [capDraft, setCapDraft] = useState('');
  const [capResult, setCapResult] = useState<{ captions: string[]; hashtags: string[]; improvedDescription: string } | null>(null);

  const [ideaNiche, setIdeaNiche] = useState(currentUser?.industry || 'Software & AI');
  const [ideaGoal, setIdeaGoal] = useState('Grow builder audience and attract collaborators');
  const [ideaResult, setIdeaResult] = useState<{
    ideas: Array<{ title: string; format: string; hook: string }>;
    calendar: Array<{ day: string; topic: string; format: string; cta: string }>;
  } | null>(null);

  const [trText, setTrText] = useState('');
  const [trLang, setTrLang] = useState('Spanish');
  const [trResult, setTrResult] = useState('');

  const [altContext, setAltContext] = useState('');
  const [altResult, setAltResult] = useState('');

  const [engSummary, setEngSummary] = useState('');
  const [engResult, setEngResult] = useState<{ summary: string; strengths: string[]; recommendations: string[] } | null>(null);

  const topMatches = useMemo(
    () => computeSmartMatches(currentUser, profiles).slice(0, 3),
    [currentUser, profiles]
  );

  const relevantProjects = useMemo(() => {
    const terms = currentUser
      ? [...currentUser.interests, ...currentUser.skills, currentUser.industry].map((t) => t.toLowerCase())
      : [];
    if (terms.length === 0) return projects.slice(0, 3);
    return [...projects]
      .sort((a, b) => {
        const scoreA = `${a.industry} ${a.neededSkills.join(' ')} ${a.mission}`
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => terms.some((t) => t.includes(w) && w.length > 2)).length;
        const scoreB = `${b.industry} ${b.neededSkills.join(' ')} ${b.mission}`
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => terms.some((t) => t.includes(w) && w.length > 2)).length;
        return scoreB - scoreA;
      })
      .slice(0, 3);
  }, [currentUser, projects]);

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedMsg('Copied!');
    window.setTimeout(() => setCopiedMsg(''), 1500);
  };

  const sendMessage = async (prompt: string) => {
    if (!prompt.trim() || busy) return;
    setError('');
    const nextTurns: ChatTurn[] = [...turns, { role: 'user', text: prompt.trim() }];
    setTurns(nextTurns);
    setInput('');
    setBusy(true);

    try {
      const userContext = currentUser
        ? `${currentUser.name} (${currentUser.headline || 'Builder'}) — Ambitions: ${currentUser.ambitions}. Skills: ${currentUser.skills.join(', ')}. Looking for: ${currentUser.lookingFor.join(', ')}.`
        : '';
      const directorySummary = [
        'People:',
        ...profiles
          .slice(0, 12)
          .map(
            (p) =>
              `- ${p.name} (${p.headline}, ${p.industry}, ${p.city}): ${p.ambitions} | Skills: ${p.skills.join(', ')}`
          ),
        'Projects:',
        ...projects
          .slice(0, 10)
          .map(
            (p) =>
              `- ${p.title} [${p.stage}, ${p.industry}]: seeking ${p.neededRoles.join(', ')}`
          ),
      ].join('\n');

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt.trim(),
          history: turns.slice(-8).map((t) => ({ role: t.role, text: t.text })),
          userContext,
          directorySummary,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'AI Assistant is temporarily unavailable.');
      }
      const data = (await res.json()) as { reply: string };
      setTurns([...nextTurns, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setBusy(false);
    }
  };

  const runTool = async (url: string, body: unknown, onSuccess: (data: any) => void) => {
    setToolBusy(true);
    setToolError('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'AI request failed. Verify GEMINI_API_KEY is configured.');
      }
      onSuccess(await res.json());
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setToolBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-sky-50 via-white to-sky-100/70 border border-[#d6ecfc] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-sky-600 text-xs font-semibold mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-500" />
            Meridian AI · Network &amp; Creator Studio
          </div>
          <h2 className="font-display font-semibold text-2xl text-[#0f2744] tracking-tight">
            AI Assistant &amp; Creator Toolkit
          </h2>
          <p className="text-sm text-[#4b6584] mt-1">
            Match with collaborators, generate captions &amp; hashtags, plan a 7-day calendar, translate posts, and craft accessible alt text.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-white/80 dark:bg-[#14233a] p-1 rounded-xl border border-sky-200 dark:border-[#274169] shrink-0">
          {([
            { id: 'agents', label: '12 AI Agents', icon: Cpu },
            { id: 'builder', label: 'Startup Builder', icon: Rocket },
            { id: 'memory', label: 'AI Memory', icon: Brain },
            { id: 'chat', label: 'Match & Chat', icon: MessageSquare },
            { id: 'toolkit', label: 'Creator Toolkit', icon: Wand2 },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'text-[#334e68] dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-white/5'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'agents' ? (
        <MultiAgentBrainPanel currentUser={currentUser} onToast={onToast} />
      ) : activeTab === 'builder' ? (
        <StartupBuilderPanel
          currentUser={currentUser}
          onOpenWorkspaces={onOpenWorkspaces}
          onOpenProjects={onOpenProjects}
          onToast={onToast}
        />
      ) : activeTab === 'memory' ? (
        <AiMemoryPanel currentUser={currentUser} onToast={onToast} />
      ) : activeTab === 'toolkit' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-3 surface-sky-card rounded-2xl p-2.5 space-y-1">
            {([
              { id: 'captions', label: 'Captions & Hashtags', icon: Sparkles },
              { id: 'ideas', label: 'Ideas & 7-Day Calendar', icon: Calendar },
              { id: 'translate', label: 'Caption Translator', icon: Languages },
              { id: 'alt', label: 'Accessible Alt Text', icon: Eye },
              { id: 'engagement', label: 'Engagement Analyzer', icon: BarChart2 },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTool(item.id);
                  setToolError('');
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                  tool === item.id ? 'bg-sky-600 text-white' : 'text-[#334e68] hover:bg-sky-50'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-9 surface-sky-card rounded-2xl p-6 space-y-4">
            {copiedMsg && (
              <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 w-fit">
                {copiedMsg}
              </p>
            )}
            {toolError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {toolError}
              </p>
            )}

            {tool === 'captions' && (
              <div className="space-y-4">
                <h3 className="font-display font-semibold text-base text-[#0f2744]">Generate Captions &amp; Hashtags</h3>
                <input
                  value={capTopic}
                  onChange={(e) => setCapTopic(e.target.value)}
                  placeholder="What is your post or reel about?"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                />
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    value={capTone}
                    onChange={(e) => setCapTone(e.target.value)}
                    className="px-3.5 py-2 text-xs rounded-xl bg-white border border-sky-200 text-[#0f2744]"
                  >
                    <option>Thoughtful &amp; direct</option>
                    <option>Curious &amp; conversational</option>
                    <option>Story-driven</option>
                    <option>Short &amp; punchy</option>
                  </select>
                  <button
                    type="button"
                    disabled={toolBusy || !capTopic.trim()}
                    onClick={() =>
                      void runTool(
                        '/api/ai/creator-caption',
                        { topic: capTopic, tone: capTone, draftCaption: capDraft || undefined },
                        setCapResult
                      )
                    }
                    className="btn-sky py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                  >
                    {toolBusy ? 'Generating…' : 'Generate Captions'}
                  </button>
                </div>
                <textarea
                  value={capDraft}
                  onChange={(e) => setCapDraft(e.target.value)}
                  rows={2}
                  placeholder="Optional rough draft to polish…"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                />
                {capResult && (
                  <div className="space-y-3 pt-2 border-t border-sky-100">
                    {capResult.captions.map((c, i) => (
                      <div key={i} className="p-3 rounded-xl bg-sky-50/70 border border-sky-100 flex items-start justify-between gap-2 text-xs text-[#0f2744]">
                        <p>{c}</p>
                        <button type="button" onClick={() => copyText(c)} className="text-sky-600 shrink-0">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {capResult.hashtags.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[#4b6584]">Suggested Hashtags</p>
                        <p className="text-xs text-sky-700">
                          {capResult.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}
                        </p>
                      </div>
                    )}
                    {capResult.improvedDescription && (
                      <div className="p-3 rounded-xl bg-white border border-sky-200 text-xs text-[#0f2744] space-y-1">
                        <p className="font-semibold text-sky-700">Polished Description</p>
                        <p>{capResult.improvedDescription}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tool === 'ideas' && (
              <div className="space-y-4">
                <h3 className="font-display font-semibold text-base text-[#0f2744]">Content Ideas &amp; 7-Day Calendar</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    value={ideaNiche}
                    onChange={(e) => setIdeaNiche(e.target.value)}
                    placeholder="Your niche (e.g. Climate Tech)"
                    className="px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                  />
                  <input
                    value={ideaGoal}
                    onChange={(e) => setIdeaGoal(e.target.value)}
                    placeholder="Goal (e.g. Recruit early beta testers)"
                    className="px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                  />
                </div>
                <button
                  type="button"
                  disabled={toolBusy || !ideaNiche.trim()}
                  onClick={() =>
                    void runTool('/api/ai/content-ideas', { niche: ideaNiche, goal: ideaGoal }, setIdeaResult)
                  }
                  className="btn-sky px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {toolBusy ? 'Planning…' : 'Build 7-Day Plan'}
                </button>
                {ideaResult && (
                  <div className="space-y-4 pt-2 border-t border-sky-100">
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {ideaResult.ideas.map((idea, i) => (
                        <div key={i} className="p-3 rounded-xl bg-sky-50/70 border border-sky-100 text-xs space-y-1">
                          <p className="font-semibold text-[#0f2744]">{idea.title}</p>
                          <p className="text-sky-700 font-medium">{idea.format}</p>
                          <p className="text-[#4b6584]">{idea.hook}</p>
                        </div>
                      ))}
                    </div>
                    <div className="divide-y divide-sky-100">
                      {ideaResult.calendar.map((day, i) => (
                        <div key={i} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-sky-700 w-16 shrink-0">{day.day}</span>
                          <span className="flex-1 text-[#0f2744] font-medium">{day.topic}</span>
                          <span className="text-[#4b6584]">{day.format}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tool === 'translate' && (
              <div className="space-y-4">
                <h3 className="font-display font-semibold text-base text-[#0f2744]">Translate Caption</h3>
                <textarea
                  value={trText}
                  onChange={(e) => setTrText(e.target.value)}
                  rows={4}
                  placeholder="Paste caption with #hashtags and @mentions…"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                />
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    value={trLang}
                    onChange={(e) => setTrLang(e.target.value)}
                    className="px-3.5 py-2 text-xs rounded-xl bg-white border border-sky-200 text-[#0f2744]"
                  >
                    {['Spanish', 'French', 'German', 'Hindi', 'Punjabi', 'Japanese', 'Portuguese', 'Arabic'].map((lang) => (
                      <option key={lang}>{lang}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={toolBusy || !trText.trim()}
                    onClick={() =>
                      void runTool(
                        '/api/ai/translate',
                        { text: trText, targetLanguage: trLang },
                        (d: { translatedText: string }) => setTrResult(d.translatedText)
                      )
                    }
                    className="btn-sky px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                  >
                    {toolBusy ? 'Translating…' : 'Translate'}
                  </button>
                </div>
                {trResult && (
                  <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 text-sm text-[#0f2744] flex items-start justify-between gap-2">
                    <p>{trResult}</p>
                    <button type="button" onClick={() => copyText(trResult)} className="text-sky-600 shrink-0">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {tool === 'alt' && (
              <div className="space-y-4">
                <h3 className="font-display font-semibold text-base text-[#0f2744]">Accessible Alt Text</h3>
                <textarea
                  value={altContext}
                  onChange={(e) => setAltContext(e.target.value)}
                  rows={3}
                  placeholder="Describe what is shown in the photo (subject, setting, action)…"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                />
                <button
                  type="button"
                  disabled={toolBusy || !altContext.trim()}
                  onClick={() =>
                    void runTool(
                      '/api/ai/alt-text',
                      { context: altContext },
                      (d: { altText: string }) => setAltResult(d.altText)
                    )
                  }
                  className="btn-sky px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {toolBusy ? 'Drafting…' : 'Generate Alt Text'}
                </button>
                {altResult && (
                  <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 text-sm text-[#0f2744] flex items-start justify-between gap-2">
                    <p>{altResult}</p>
                    <button type="button" onClick={() => copyText(altResult)} className="text-sky-600 shrink-0">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {tool === 'engagement' && (
              <div className="space-y-4">
                <h3 className="font-display font-semibold text-base text-[#0f2744]">Engagement Analyzer</h3>
                <textarea
                  value={engSummary}
                  onChange={(e) => setEngSummary(e.target.value)}
                  rows={3}
                  placeholder="Paste your real post metrics summary (e.g. 4 posts, 18 likes, 6 saves, 2 reels with 45 views)…"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744]"
                />
                <button
                  type="button"
                  disabled={toolBusy || !engSummary.trim()}
                  onClick={() =>
                    void runTool(
                      '/api/ai/engagement-analysis',
                      { metricsSummary: engSummary, topPosts: [] },
                      setEngResult
                    )
                  }
                  className="btn-sky px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {toolBusy ? 'Analyzing…' : 'Analyze Metrics'}
                </button>
                {engResult && (
                  <div className="space-y-3 pt-2 border-t border-sky-100 text-xs text-[#0f2744]">
                    <p className="text-sm font-medium">{engResult.summary}</p>
                    {engResult.strengths.length > 0 && (
                      <div>
                        <p className="font-semibold text-emerald-700 mb-1">Strengths</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[#334e68]">
                          {engResult.strengths.map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                    {engResult.recommendations.length > 0 && (
                      <div>
                        <p className="font-semibold text-sky-700 mb-1">Next Experiments</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[#334e68]">
                          {engResult.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Conversation Column */}
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendMessage(p)}
                  className="text-left p-3.5 rounded-xl surface-sky-card text-xs text-[#334e68] hover:border-sky-400 hover:bg-sky-50/60 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="surface-sky-card rounded-2xl overflow-hidden flex flex-col min-h-[440px]">
              <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[55vh] bg-[#f8fcff]">
                {turns.map((turn, idx) => (
                  <div key={idx} className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <span className="text-[11px] text-[#4b6584] mb-1">
                      {turn.role === 'user' ? 'You' : 'Meridian Assistant'}
                    </span>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        turn.role === 'user'
                          ? 'bg-gradient-to-br from-sky-400 via-sky-500 to-sky-600 text-white shadow-sm'
                          : 'bg-white border border-sky-100 text-[#0f2744] shadow-[0_2px_10px_-6px_rgba(14,116,180,0.14)]'
                      }`}
                    >
                      {turn.text}
                    </div>
                  </div>
                ))}
                {busy && (
                  <p className="text-xs text-[#4b6584] inline-flex items-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-sky-200 border-t-sky-500 rounded-full animate-spin" />
                    Thinking through your network…
                  </p>
                )}
                {error && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="p-4 border-t border-sky-100 bg-white flex items-center gap-2"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about collaborators, project fit, or intro scripts…"
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] placeholder:text-[#4b6584]/70 focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  className="btn-sky px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Ask
                </button>
              </form>
            </div>
          </div>

          {/* Companion Context: Quick Matches & Relevant Projects */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="surface-sky-card rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-500" />
                Complementary builders
              </h3>
              <div className="space-y-3">
                {topMatches.map(({ profile, complementarySkills }) => (
                  <div
                    key={profile.uid}
                    className="p-3 rounded-xl bg-sky-50/55 border border-sky-100 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar src={profile.avatarUrl} name={profile.name} size="sm" tone={profile.accentTone} />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(profile.uid)}
                          className="text-xs font-semibold text-[#0f2744] hover:text-sky-600 hover:underline truncate block"
                        >
                          {profile.name}
                        </button>
                        <p className="text-[11px] text-[#4b6584] truncate">
                          {complementarySkills.slice(0, 2).join(' · ') || profile.industry}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          void sendMessage(`Draft a concise collaboration note to ${profile.name} (${profile.headline}).`)
                        }
                        className="text-sky-600 hover:text-sky-700 hover:underline font-medium"
                      >
                        Draft intro note
                      </button>
                      {onStartChat && (
                        <button
                          type="button"
                          onClick={() => onStartChat(profile)}
                          className="inline-flex items-center gap-1 text-[#334e68] hover:text-sky-600 font-medium"
                        >
                          <MessageSquare className="w-3 h-3 text-sky-500" /> Chat
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-sky-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-sky-500" />
                  Relevant projects
                </h3>
                {onOpenProjects && (
                  <button
                    type="button"
                    onClick={onOpenProjects}
                    className="text-[11px] font-medium text-sky-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    All <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="divide-y divide-sky-100">
                {relevantProjects.map((pr) => (
                  <div key={pr.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <p className="text-xs font-semibold text-[#0f2744]">{pr.title}</p>
                    <p className="text-[11px] text-[#4b6584]">
                      {pr.stage} · {pr.industry}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
