import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cpu,
  HeartPulse,
  Leaf,
  MessageSquare,
  Palette,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Upload,
  Users,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ProjectInterestRecord,
  ProjectShowcase,
  ProjectStage,
  ProjectUpdateRecord,
  UserProfile,
} from '../shared/types';
import {
  createProject,
  expressProjectInterest,
  loadProjectInterests,
  loadProjectUpdates,
  postProjectUpdate,
  updateProjectInterestStatus,
  uploadVideoBinary,
} from '../lib/dataService';
import { Avatar, CoverBanner } from './Media';

interface ProjectsViewProps {
  projects: ProjectShowcase[];
  profiles: UserProfile[];
  currentUser: UserProfile | null;
  searchQuery: string;
  onProjectCreated: (project: ProjectShowcase) => void;
  onOpenProfile: (uid: string) => void;
  onStartChatWithUser: (target: UserProfile) => void;
  onShareProjectToChat: (project: ProjectShowcase) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

const STAGES: Array<'All' | ProjectStage> = ['All', 'Concept', 'Prototype', 'Beta', 'Launched', 'Scaling'];

function getIndustryIcon(industry: string) {
  const k = industry.toLowerCase();
  if (k.includes('climate') || k.includes('energy')) return Leaf;
  if (k.includes('ai') || k.includes('software') || k.includes('tech')) return Cpu;
  if (k.includes('commerce') || k.includes('fintech') || k.includes('retail')) return ShoppingBag;
  if (k.includes('bio') || k.includes('health')) return HeartPulse;
  if (k.includes('robot') || k.includes('hardware')) return Wrench;
  return Palette;
}

export function ProjectsView({
  projects,
  profiles,
  currentUser,
  searchQuery,
  onProjectCreated,
  onOpenProfile,
  onStartChatWithUser,
  onShareProjectToChat,
  onRequireAuth,
  onToast,
}: ProjectsViewProps) {
  const [stageFilter, setStageFilter] = useState<'All' | ProjectStage>('All');
  const [showCreate, setShowCreate] = useState(false);

  const [activeProject, setActiveProject] = useState<ProjectShowcase | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'updates' | 'team'>('overview');
  const [updates, setUpdates] = useState<ProjectUpdateRecord[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateMilestone, setUpdateMilestone] = useState('');
  const [updateBody, setUpdateBody] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);

  const [interests, setInterests] = useState<ProjectInterestRecord[]>([]);
  const [interestsLoading, setInterestsLoading] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [sendingJoin, setSendingJoin] = useState(false);

  const [aiSummary, setAiSummary] = useState<{
    projectId: string;
    summary: string;
    idealCollaborator: string;
    suggestedQuestions: string[];
  } | null>(null);
  const [aiBusyId, setAiBusyId] = useState('');

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [mission, setMission] = useState('');
  const [progress, setProgress] = useState('');
  const [stage, setStage] = useState<ProjectStage>('Concept');
  const [industry, setIndustry] = useState('Software & AI');
  const [neededRoles, setNeededRoles] = useState('');
  const [neededSkills, setNeededSkills] = useState('');
  const [introVideoUrl, setIntroVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    let list = projects;
    if (stageFilter !== 'All') {
      list = list.filter((p) => p.stage === stageFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((p) =>
        `${p.title} ${p.tagline} ${p.mission} ${p.industry} ${p.neededRoles.join(' ')} ${p.neededSkills.join(' ')}`
          .toLowerCase()
          .includes(q)
      );
    }
    return list;
  }, [projects, stageFilter, searchQuery]);

  const isActiveOwner = Boolean(activeProject && currentUser && activeProject.ownerId === currentUser.uid);

  useEffect(() => {
    if (!activeProject) return;
    if (activeProject.isCatalog) {
      setUpdates([
        {
          id: 'cat-u1',
          projectId: activeProject.id,
          authorId: activeProject.ownerId,
          authorName: activeProject.ownerName,
          title: `${activeProject.stage} milestone reached`,
          body: activeProject.progress || 'Completed initial customer discovery interviews and architecture blueprint.',
          createdAtMs: activeProject.createdAtMs,
        },
      ]);
      setInterests([]);
      return;
    }

    setUpdatesLoading(true);
    loadProjectUpdates(activeProject.id)
      .then(setUpdates)
      .catch(() => setUpdates([]))
      .finally(() => setUpdatesLoading(false));

    if (currentUser && activeProject.ownerId === currentUser.uid) {
      setInterestsLoading(true);
      loadProjectInterests(activeProject.id)
        .then(setInterests)
        .catch(() => setInterests([]))
        .finally(() => setInterestsLoading(false));
    } else {
      setInterests([]);
    }
  }, [activeProject, currentUser]);

  const skillMatchedBuilders = useMemo(() => {
    if (!activeProject) return [];
    const needed = [...activeProject.neededSkills, ...activeProject.neededRoles].map((s) =>
      s.toLowerCase()
    );
    return profiles
      .filter((p) => p.uid !== activeProject.ownerId && p.uid !== currentUser?.uid)
      .map((p) => {
        const overlap = p.skills.filter((sk) =>
          needed.some((n) => n.includes(sk.toLowerCase()) || sk.toLowerCase().includes(n))
        );
        const indBonus = p.industry === activeProject.industry ? 1 : 0;
        return { profile: p, overlap, score: overlap.length * 2 + indBonus };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  }, [activeProject, profiles, currentUser]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      let resolvedVideoUrl = introVideoUrl.trim();
      if (videoFile) {
        setUploadingVideo(true);
        resolvedVideoUrl = await uploadVideoBinary(videoFile, videoFile.type || 'video/mp4');
        setUploadingVideo(false);
      }

      const created = await createProject(currentUser, {
        title: title.trim(),
        tagline: tagline.trim(),
        mission: mission.trim(),
        progress: progress.trim(),
        stage,
        industry,
        neededRoles: neededRoles.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        neededSkills: neededSkills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
        bannerUrl: '',
        introVideoUrl: resolvedVideoUrl,
        city: currentUser.city,
        country: currentUser.country,
        visibility: 'public',
      });
      onProjectCreated(created);
      setShowCreate(false);
      setTitle('');
      setTagline('');
      setMission('');
      setProgress('');
      setNeededRoles('');
      setNeededSkills('');
      setIntroVideoUrl('');
      setVideoFile(null);
      onToast('Project page published.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setUploadingVideo(false);
      setSaving(false);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !currentUser || !updateTitle.trim() || !updateBody.trim()) return;
    if (activeProject.isCatalog) {
      onToast('Publish your own project to post live timeline updates.');
      return;
    }
    setPostingUpdate(true);
    try {
      const formattedTitle = updateMilestone.trim()
        ? `${updateMilestone.trim()} · ${updateTitle.trim()}`
        : updateTitle.trim();
      const created = await postProjectUpdate(
        activeProject.id,
        currentUser,
        formattedTitle,
        updateBody.trim()
      );
      setUpdates((prev) => [created, ...prev]);
      setUpdateTitle('');
      setUpdateMilestone('');
      setUpdateBody('');
      onToast('Project update published.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not publish update.');
    } finally {
      setPostingUpdate(false);
    }
  };

  const handleDecision = async (userId: string, status: 'accepted' | 'declined') => {
    if (!activeProject || activeProject.isCatalog) return;
    try {
      await updateProjectInterestStatus(activeProject.id, userId, status);
      setInterests((prev) => prev.map((i) => (i.userId === userId ? { ...i, status } : i)));
      onToast(status === 'accepted' ? 'Collaborator accepted.' : 'Request declined.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update request.');
    }
  };

  const handleSummarize = async (project: ProjectShowcase) => {
    setAiBusyId(project.id);
    try {
      const res = await fetch('/api/ai/summarize-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: project.title,
          mission: project.mission,
          progress: project.progress || `${project.stage} stage`,
          neededRoles: project.neededRoles,
          neededSkills: project.neededSkills,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'AI brief unavailable right now.');
      }
      const data = (await res.json()) as {
        summary: string;
        idealCollaborator: string;
        suggestedQuestions: string[];
      };
      setAiSummary({
        projectId: project.id,
        summary: data.summary,
        idealCollaborator: data.idealCollaborator,
        suggestedQuestions: data.suggestedQuestions || [],
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Summary unavailable.');
    } finally {
      setAiBusyId('');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !joinMessage.trim()) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSendingJoin(true);
    try {
      if (!activeProject.isCatalog) {
        await expressProjectInterest(activeProject.id, currentUser, joinMessage.trim());
      }
      onToast(`Request to join ${activeProject.title} sent to ${activeProject.ownerName}.`);
      setJoinMessage('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setSendingJoin(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Editorial Projects Hero Banner */}
      <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-4 bg-gradient-to-br from-white via-white to-sky-50">
          <div className="space-y-2">
            <h2 className="font-display font-semibold text-2xl lg:text-3xl text-[#0f2744] tracking-tight">
              Projects &amp; startup ecosystem
            </h2>
            <p className="text-sm text-[#4b6584] max-w-xl leading-relaxed">
              Launch venture pages with intro videos, showcase AI, climate, e-commerce, and creative businesses, and build your founding team.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setShowCreate(true);
              }}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 w-fit"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
            <span className="text-xs text-[#4b6584] tabular-nums">
              {projects.length} active ventures across startups, AI, commerce &amp; design
            </span>
          </div>
        </div>
        <div className="lg:col-span-5 relative min-h-[180px]">
          <img
            src="/src/assets/images/networking_workspace_banner_1798276807088.jpg"
            alt="Global startup founders networking in a sunlit glass atrium"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/40 via-transparent to-transparent hidden lg:block" />
        </div>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-xl w-fit overflow-x-auto max-w-full">
        {STAGES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              stageFilter === st
                ? 'bg-white text-sky-700 shadow-sm'
                : 'text-[#4b6584] hover:text-[#0f2744]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Project Cards */}
      {filtered.length === 0 ? (
        <div className="surface-sky-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0f2744]">No projects match this stage yet</p>
          <p className="text-xs text-[#4b6584]">Switch stage filters or launch a new startup showcase.</p>
          <button
            type="button"
            onClick={() => setStageFilter('All')}
            className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
          >
            View All Projects
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((project) => {
            const owner = profiles.find((p) => p.uid === project.ownerId);
            const IndustryIcon = getIndustryIcon(project.industry);
            return (
              <article
                key={project.id}
                className="group surface-sky-card hover:border-sky-300 transition-all rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative">
                  <CoverBanner
                    src={project.bannerUrl}
                    title={project.title}
                    subtitle={`${project.stage} · ${project.industry}`}
                    tone={project.accentTone}
                    className="h-56"
                  />
                  {project.introVideoUrl && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 text-[#0f2744] text-[11px] font-medium shadow-sm">
                      <Video className="w-3 h-3 text-sky-500" /> Video Pitch
                    </span>
                  )}
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs text-sky-600 font-medium inline-flex items-center gap-1.5">
                        <IndustryIcon className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span>
                          {project.stage} · {project.industry} · {project.city || 'Global'}
                        </span>
                      </p>
                      <button
                        type="button"
                        disabled={aiBusyId === project.id}
                        onClick={() => void handleSummarize(project)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {aiBusyId === project.id ? 'Summarizing…' : 'AI Brief'}
                      </button>
                    </div>

                    <div>
                      <h3 className="font-display font-semibold text-lg text-[#0f2744]">
                        {project.title}
                      </h3>
                      <p className="text-sm text-[#4b6584] mt-0.5">{project.tagline}</p>
                    </div>

                    <div className="space-y-2 text-sm text-[#334e68] leading-relaxed">
                      <p className="line-clamp-3">{project.mission}</p>
                      {project.progress && (
                        <p className="text-xs text-[#4b6584]">
                          Current progress: {project.progress}
                        </p>
                      )}
                    </div>

                    {aiSummary?.projectId === project.id && (
                      <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-2 text-xs">
                        <p className="font-semibold text-sky-800">Executive summary</p>
                        <p className="text-[#334e68] leading-relaxed">{aiSummary.summary}</p>
                        <p className="text-[#4b6584]">Best fit: {aiSummary.idealCollaborator}</p>
                        {aiSummary.suggestedQuestions.length > 0 && (
                          <ul className="list-disc pl-4 text-[#4b6584] space-y-1">
                            {aiSummary.suggestedQuestions.map((q) => (
                              <li key={q}>{q}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div className="pt-2 space-y-1 text-xs">
                      <p className="text-[#4b6584]">
                        Seeking roles:{' '}
                        <span className="text-[#0f2744] font-medium">
                          {project.neededRoles.join(' · ') || 'Open'}
                        </span>
                      </p>
                      <p className="text-[#4b6584]">
                        Skills:{' '}
                        <span className="text-[#0f2744]">
                          {project.neededSkills.join(' · ') || 'Flexible'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-sky-100">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(project.ownerId)}
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#334e68] hover:text-sky-700 hover:underline"
                    >
                      <Avatar src={owner?.avatarUrl} name={project.ownerName} size="sm" tone={project.accentTone} />
                      <span>Led by {project.ownerName}</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onShareProjectToChat(project)}
                        className="px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50"
                      >
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProject(project);
                          setDetailTab('overview');
                        }}
                        className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
                      >
                        Open Workspace
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-lg my-auto overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-sky-100">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Create startup / project profile
              </h3>
              <button
                type="button"
                aria-label="Close create project modal"
                onClick={() => setShowCreate(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Project Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">One-line Tagline</label>
                <input
                  required
                  maxLength={200}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Business Idea, Mission & Vision</label>
                <textarea
                  required
                  rows={3}
                  maxLength={1000}
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0f2744] mb-1">Current Progress</label>
                <input
                  maxLength={600}
                  value={progress}
                  onChange={(e) => setProgress(e.target.value)}
                  placeholder="Pilot built, validating with 12 early customers"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Stage</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as ProjectStage)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  >
                    {STAGES.filter((s) => s !== 'All').map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Industry</label>
                  <input
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Roles needed</label>
                  <input
                    value={neededRoles}
                    onChange={(e) => setNeededRoles(e.target.value)}
                    placeholder="Technical Co-Founder, Designer"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0f2744] mb-1">Skills needed</label>
                  <input
                    value={neededSkills}
                    onChange={(e) => setNeededSkills(e.target.value)}
                    placeholder="TypeScript, Hardware, GTM"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-sky-50/50 border border-sky-200"
                  />
                </div>
              </div>
              <div className="space-y-2 p-3.5 rounded-xl bg-sky-50/70 border border-sky-200">
                <label className="block text-xs font-medium text-[#0f2744]">
                  Project Introduction Video (upload or URL)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-500" />
                    {videoFile ? videoFile.name : 'Upload video file'}
                  </button>
                  {videoFile && (
                    <button
                      type="button"
                      onClick={() => setVideoFile(null)}
                      className="text-xs text-rose-500 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  value={introVideoUrl}
                  onChange={(e) => setIntroVideoUrl(e.target.value)}
                  placeholder="Or paste an https:// video link"
                  disabled={Boolean(videoFile)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200 disabled:opacity-50"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4b6584]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingVideo}
                  className="btn-sky px-5 py-2 rounded-xl text-xs font-medium disabled:opacity-60"
                >
                  {uploadingVideo ? 'Uploading video…' : saving ? 'Publishing…' : 'Publish Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Project Detail Workspace Modal */}
      {activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-sky-100 flex items-start justify-between gap-3 bg-gradient-to-r from-white to-sky-50/70">
              <div className="min-w-0">
                <p className="text-xs font-medium text-sky-600">
                  {activeProject.stage} · {activeProject.industry}
                </p>
                <h3 className="font-display font-semibold text-lg text-[#0f2744] truncate">
                  {activeProject.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close project workspace"
                onClick={() => setActiveProject(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-100 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-sky-100 flex items-center gap-4 text-xs font-medium">
              {([
                ['overview', 'Overview & Video'],
                ['updates', `Updates (${updates.length})`],
                ['team', 'Team & Requests'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDetailTab(key)}
                  className={`pb-3 border-b-2 transition-colors whitespace-nowrap ${
                    detailTab === key
                      ? 'border-sky-500 text-sky-700'
                      : 'border-transparent text-[#4b6584] hover:text-[#0f2744]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {detailTab === 'overview' && (
                <div className="space-y-5">
                  {activeProject.introVideoUrl ? (
                    <div className="rounded-xl overflow-hidden bg-sky-50 aspect-video border border-sky-200">
                      <video
                        src={activeProject.introVideoUrl}
                        controls
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : activeProject.bannerUrl ? (
                    <img
                      src={activeProject.bannerUrl}
                      alt={activeProject.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-56 object-cover rounded-xl border border-sky-100"
                    />
                  ) : null}

                  <div className="space-y-2">
                    <h4 className="text-xs font-medium text-sky-700">Mission & idea</h4>
                    <p className="text-sm text-[#334e68] leading-relaxed">{activeProject.mission}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100">
                      <p className="text-[#4b6584] mb-1">Roles needed</p>
                      <p className="font-medium text-[#0f2744]">
                        {activeProject.neededRoles.join(' · ') || 'Open'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100">
                      <p className="text-[#4b6584] mb-1">Skills sought</p>
                      <p className="font-medium text-[#0f2744]">
                        {activeProject.neededSkills.join(' · ') || 'Flexible'}
                      </p>
                    </div>
                  </div>

                  {!isActiveOwner && (
                    <form
                      onSubmit={(e) => void handleJoin(e)}
                      className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3"
                    >
                      <h4 className="text-xs font-semibold text-[#0f2744]">
                        Request to join {activeProject.ownerName}&apos;s team
                      </h4>
                      <textarea
                        required
                        rows={3}
                        maxLength={600}
                        value={joinMessage}
                        onChange={(e) => setJoinMessage(e.target.value)}
                        placeholder="Share what excites you about this mission and how your skills can help."
                        className="w-full px-3 py-2 text-sm rounded-xl bg-white border border-sky-200"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={sendingJoin}
                          className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {sendingJoin ? 'Sending…' : 'Send Join Request'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {detailTab === 'updates' && (
                <div className="space-y-5">
                  {isActiveOwner && (
                    <form
                      onSubmit={(e) => void handlePostUpdate(e)}
                      className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3"
                    >
                      <h4 className="text-xs font-semibold text-[#0f2744]">Publish a project update</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          required
                          minLength={2}
                          maxLength={120}
                          value={updateTitle}
                          onChange={(e) => setUpdateTitle(e.target.value)}
                          placeholder="Update headline"
                          className="sm:col-span-2 px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
                        />
                        <input
                          maxLength={60}
                          value={updateMilestone}
                          onChange={(e) => setUpdateMilestone(e.target.value)}
                          placeholder="Milestone (e.g. Beta v1)"
                          className="px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
                        />
                      </div>
                      <textarea
                        required
                        minLength={2}
                        maxLength={1200}
                        rows={2}
                        value={updateBody}
                        onChange={(e) => setUpdateBody(e.target.value)}
                        placeholder="Share traction, learnings, or what you need help with next."
                        className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-sky-200"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={postingUpdate}
                          className="btn-sky px-4 py-1.5 rounded-xl text-xs font-medium"
                        >
                          {postingUpdate ? 'Posting…' : 'Post Update'}
                        </button>
                      </div>
                    </form>
                  )}

                  {updatesLoading ? (
                    <p className="text-xs text-[#4b6584]">Loading timeline…</p>
                  ) : updates.length === 0 ? (
                    <p className="text-xs text-[#4b6584]">No updates published yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {updates.map((u) => (
                        <div key={u.id} className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1.5">
                          <p className="text-sm font-semibold text-[#0f2744]">{u.title}</p>
                          <p className="text-xs text-[#334e68] leading-relaxed">{u.body}</p>
                          <p className="text-[11px] text-[#4b6584]">
                            {u.authorName} · {new Date(u.createdAtMs).toLocaleDateString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'team' && (
                <div className="space-y-6">
                  {isActiveOwner && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold text-[#0f2744]">Incoming collaboration requests</h4>
                      {interestsLoading ? (
                        <p className="text-xs text-[#4b6584]">Loading requests…</p>
                      ) : interests.length === 0 ? (
                        <p className="text-xs text-[#4b6584]">No collaboration requests yet.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {interests.map((req) => (
                            <div
                              key={req.userId}
                              className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1 min-w-0">
                                <p className="text-sm font-semibold text-[#0f2744]">
                                  {req.userName} · <span className="text-xs font-normal text-[#4b6584]">{req.status}</span>
                                </p>
                                <p className="text-xs text-[#334e68]">{req.message}</p>
                              </div>
                              {req.status === 'pending' && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleDecision(req.userId, 'declined')}
                                    className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-xs font-medium text-[#4b6584]"
                                  >
                                    Decline
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDecision(req.userId, 'accepted')}
                                    className="btn-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium"
                                  >
                                    <Check className="w-3.5 h-3.5" /> Accept
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-[#0f2744] inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-500" />
                      Skill-matched builders to invite
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {skillMatchedBuilders.map(({ profile, overlap }) => (
                        <div
                          key={profile.uid}
                          className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProject(null);
                              onOpenProfile(profile.uid);
                            }}
                            className="flex items-center gap-2.5 text-left min-w-0"
                          >
                            <Avatar src={profile.avatarUrl} name={profile.name} size="sm" tone={profile.accentTone} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#0f2744] truncate">{profile.name}</p>
                              <p className="text-[11px] text-[#4b6584] truncate">
                                {overlap.length > 0 ? overlap.join(' · ') : profile.skills.slice(0, 2).join(' · ')}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProject(null);
                              onStartChatWithUser(profile);
                            }}
                            className="btn-sky inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium shrink-0"
                          >
                            <MessageSquare className="w-3 h-3" /> Invite
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
