import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  FileText,
  FolderKanban,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile, WorkspaceDoc, WorkspaceRecord, WorkspaceTask } from '../shared/types';
import {
  addWorkspaceDiscussion,
  addWorkspaceDoc,
  addWorkspaceMember,
  addWorkspaceTask,
  createWorkspace,
  deleteWorkspace,
  deleteWorkspaceDoc,
  deleteWorkspaceTask,
  fetchWorkspaces,
  generateWorkspaceTasks,
  removeWorkspaceMember,
  updateWorkspaceDoc,
  updateWorkspaceTask,
} from '../lib/ecosystemApi';

interface WorkspacesViewProps {
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

const COLUMNS: Array<{ id: WorkspaceTask['status']; label: string }> = [
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

export function WorkspacesView({ currentUser, onRequireAuth, onToast }: WorkspacesViewProps) {
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [tab, setTab] = useState<'board' | 'docs' | 'discussions' | 'members'>('board');
  const [loading, setLoading] = useState(false);

  // Create workspace & confirm delete
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newInd, setNewInd] = useState('Software & AI');
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDeleteWsId, setConfirmDeleteWsId] = useState<string | null>(null);

  // Create task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<WorkspaceTask['priority']>('medium');
  const [taskDue, setTaskDue] = useState('');
  const [aiGoal, setAiGoal] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Create / edit doc & discussion
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editDocTitle, setEditDocTitle] = useState('');
  const [editDocContent, setEditDocContent] = useState('');
  const [discText, setDiscText] = useState('');

  // Member invite
  const [memberInput, setMemberInput] = useState('');
  const [invitingMember, setInvitingMember] = useState(false);
  const [addedMemberProfiles, setAddedMemberProfiles] = useState<Record<string, UserProfile>>({});

  useEffect(() => {
    if (!currentUser) {
      setWorkspaces([]);
      setActiveId('');
      return;
    }
    setLoading(true);
    void fetchWorkspaces()
      .then((res) => {
        setWorkspaces(res.workspaces);
        if (res.workspaces.length > 0 && !activeId) setActiveId(res.workspaces[0].id);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="surface-sky-card rounded-2xl p-10 text-center space-y-4">
          <FolderKanban className="w-8 h-8 text-sky-500 mx-auto" />
          <h2 className="font-display font-semibold text-xl text-[#0f2744] dark:text-white">
            Meridian Workspaces
          </h2>
          <p className="text-sm text-[#4b6584] max-w-md mx-auto">
            Organize startup execution with Kanban task boards, shared documents, team discussions, and AI sprint planning.
          </p>
          <button type="button" onClick={onRequireAuth} className="btn-sky px-5 py-2.5 rounded-xl text-xs font-semibold">
            Sign in to Open Workspaces
          </button>
        </div>
      </div>
    );
  }

  const active = workspaces.find((w) => w.id === activeId) || workspaces[0] || null;

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const ws = await createWorkspace({ name: newName, description: newDesc, industry: newInd });
      setWorkspaces((prev) => [ws, ...prev]);
      setActiveId(ws.id);
      setNewName('');
      setNewDesc('');
      setShowCreate(false);
      onToast('Workspace created.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create workspace.');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !taskTitle.trim()) return;
    try {
      const task = await addWorkspaceTask(active.id, {
        title: taskTitle,
        priority: taskPriority,
        dueDate: taskDue || undefined,
      });
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === active.id ? { ...w, tasks: [task, ...w.tasks] } : w))
      );
      setTaskTitle('');
      setTaskDue('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add task.');
    }
  };

  const handleAiBreakdown = async () => {
    if (!active || !aiGoal.trim()) return;
    setAiBusy(true);
    try {
      const { tasks } = await generateWorkspaceTasks({ workspaceName: active.name, goal: aiGoal });
      const created: WorkspaceTask[] = [];
      for (const t of tasks) {
        const saved = await addWorkspaceTask(active.id, {
          title: t.title,
          description: t.description,
          priority: t.priority,
        });
        created.push(saved);
      }
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === active.id ? { ...w, tasks: [...created, ...w.tasks] } : w))
      );
      setAiGoal('');
      onToast(`Added ${created.length} AI-generated tasks.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI task breakdown unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const moveTask = async (task: WorkspaceTask, status: WorkspaceTask['status']) => {
    if (!active) return;
    try {
      const updated = await updateWorkspaceTask(active.id, task.id, { status });
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === active.id
            ? { ...w, tasks: w.tasks.map((t) => (t.id === task.id ? updated : t)) }
            : w
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update task.');
    }
  };

  const removeTask = async (taskId: string) => {
    if (!active) return;
    try {
      await deleteWorkspaceTask(active.id, taskId);
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === active.id ? { ...w, tasks: w.tasks.filter((t) => t.id !== taskId) } : w
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not remove task.');
    }
  };

  const updateTaskPriority = async (task: WorkspaceTask, priority: WorkspaceTask['priority']) => {
    if (!active) return;
    try {
      const updated = await updateWorkspaceTask(active.id, task.id, { priority });
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === active.id
            ? { ...w, tasks: w.tasks.map((t) => (t.id === task.id ? updated : t)) }
            : w
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update priority.');
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !docTitle.trim() || !docContent.trim()) return;
    try {
      const doc = await addWorkspaceDoc(active.id, { title: docTitle, content: docContent });
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === active.id ? { ...w, docs: [doc, ...w.docs] } : w))
      );
      setDocTitle('');
      setDocContent('');
      onToast('Document saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save document.');
    }
  };

  const handleSaveEditedDoc = async (doc: WorkspaceDoc) => {
    if (!active || !editDocTitle.trim() || !editDocContent.trim()) return;
    try {
      const updated = await updateWorkspaceDoc(active.id, doc.id, {
        title: editDocTitle.trim(),
        content: editDocContent.trim(),
      });
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === active.id
            ? { ...w, docs: w.docs.map((d) => (d.id === doc.id ? updated : d)) }
            : w
        )
      );
      setEditingDocId(null);
      onToast('Document updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update document.');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!active) return;
    try {
      await deleteWorkspaceDoc(active.id, docId);
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === active.id ? { ...w, docs: w.docs.filter((d) => d.id !== docId) } : w
        )
      );
      onToast('Document deleted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete document.');
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !memberInput.trim()) return;
    setInvitingMember(true);
    try {
      const { workspace, addedMember } = await addWorkspaceMember(active.id, memberInput.trim());
      setWorkspaces((prev) => prev.map((w) => (w.id === workspace.id ? workspace : w)));
      setAddedMemberProfiles((prev) => ({ ...prev, [addedMember.uid]: addedMember }));
      setMemberInput('');
      onToast(`Added ${addedMember.name} (@${addedMember.handle}) to workspace.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add member.');
    } finally {
      setInvitingMember(false);
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!active) return;
    try {
      const { workspace } = await removeWorkspaceMember(active.id, memberUid);
      setWorkspaces((prev) => prev.map((w) => (w.id === workspace.id ? workspace : w)));
      onToast('Member removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  const handleAddDisc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !discText.trim()) return;
    try {
      const d = await addWorkspaceDiscussion(active.id, discText);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === active.id ? { ...w, discussions: [...w.discussions, d] } : w))
      );
      setDiscText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post update.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-2xl text-[#0f2744] dark:text-white">
            Workspaces
          </h2>
          <p className="text-xs text-[#4b6584] mt-0.5">
            Project boards, shared specs, and team execution beyond the feed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          New Workspace
        </button>
      </div>

      {showCreate && (
        <form onSubmit={(e) => void handleCreateWorkspace(e)} className="surface-sky-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Workspace name"
            className="px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
          />
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Mission or sprint focus"
            className="px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
          />
          <div className="flex gap-2">
            <select
              value={newInd}
              onChange={(e) => setNewInd(e.target.value)}
              className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
            >
              <option>Software &amp; AI</option>
              <option>Climate &amp; Energy</option>
              <option>Fintech &amp; Commerce</option>
              <option>Biotech &amp; Health</option>
              <option>Education &amp; Design</option>
            </select>
            <button type="submit" className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold">
              Create
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="surface-sky-card rounded-2xl p-8 text-center text-xs text-[#4b6584]">
          Loading workspaces…
        </div>
      ) : !active ? (
        <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#0f2744] dark:text-white">No workspaces yet</p>
          <p className="text-xs text-[#4b6584]">Create your first startup or project workspace above to track tasks and specs.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 dark:border-[#233a5e] pb-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {workspaces.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setActiveId(w.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    w.id === active.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white dark:bg-[#122036] border-sky-200 dark:border-[#233a5e] text-[#334e68] dark:text-slate-300'
                  }`}
                >
                  {w.name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-sky-100/70 dark:bg-[#0e1a2c] rounded-xl">
                {([
                  { id: 'board', label: 'Board', icon: CheckSquare },
                  { id: 'docs', label: 'Docs', icon: FileText },
                  { id: 'discussions', label: 'Updates', icon: MessageSquare },
                  { id: 'members', label: `Team (${active.memberIds.length})`, icon: Users },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                      tab === t.id
                        ? 'bg-white dark:bg-[#122036] text-sky-700 dark:text-sky-300 shadow-sm'
                        : 'text-[#4b6584]'
                    }`}
                  >
                    <t.icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                ))}
              </div>
              {active.ownerId === currentUser.uid && (
                confirmDeleteWsId === active.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteWorkspace(active.id);
                          const next = workspaces.filter((w) => w.id !== active.id);
                          setWorkspaces(next);
                          setActiveId(next[0]?.id || '');
                          setConfirmDeleteWsId(null);
                          onToast('Workspace deleted.');
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : 'Could not delete workspace.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteWsId(null)}
                      className="px-2 py-1.5 rounded-lg border border-sky-200 text-[11px] text-[#4b6584]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="Delete workspace"
                    onClick={() => setConfirmDeleteWsId(active.id)}
                    className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
          </div>

          {tab === 'board' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <form onSubmit={(e) => void handleAddTask(e)} className="surface-sky-card rounded-2xl p-4 flex flex-wrap gap-2">
                  <input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Add task title…"
                    className="flex-1 min-w-[160px] px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                  />
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as WorkspaceTask['priority'])}
                    className="px-2.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="px-2.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                  />
                  <button type="submit" className="btn-sky px-3.5 py-2 rounded-xl text-xs font-semibold">
                    Add Task
                  </button>
                </form>

                <div className="surface-sky-card rounded-2xl p-4 flex flex-wrap gap-2">
                  <input
                    value={aiGoal}
                    onChange={(e) => setAiGoal(e.target.value)}
                    placeholder="AI sprint breakdown goal (e.g. Launch MVP beta)…"
                    className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={aiBusy || !aiGoal.trim()}
                    onClick={() => void handleAiBreakdown()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-xs font-semibold disabled:opacity-50"
                  >
                    {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Plan with AI
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {COLUMNS.map((col) => {
                  const colTasks = active.tasks.filter((t) => t.status === col.id);
                  return (
                    <div key={col.id} className="surface-sky-card rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-sky-100 dark:border-[#233a5e] pb-2">
                        <h4 className="text-xs font-semibold text-[#0f2744] dark:text-white">{col.label}</h4>
                        <span className="text-xs text-[#4b6584] tabular-nums">{colTasks.length}</span>
                      </div>
                      {colTasks.length === 0 ? (
                        <p className="text-[11px] text-[#4b6584] py-4 text-center">No tasks</p>
                      ) : (
                        <div className="space-y-2">
                          {colTasks.map((task) => (
                            <div
                              key={task.id}
                              className="p-3 rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-[#0f2744] dark:text-white leading-snug">
                                  {task.title}
                                </p>
                                <button
                                  type="button"
                                  aria-label="Delete task"
                                  onClick={() => void removeTask(task.id)}
                                  className="text-[#4b6584] hover:text-rose-600 shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              {task.description && (
                                <p className="text-[11px] text-[#4b6584] dark:text-slate-400 line-clamp-2">
                                  {task.description}
                                </p>
                              )}
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#4b6584]">
                                <span className="capitalize">
                                  {task.priority} priority
                                  {task.dueDate ? ` · ${task.dueDate}` : ''}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <select
                                  aria-label="Task status"
                                  value={task.status}
                                  onChange={(e) => void moveTask(task, e.target.value as WorkspaceTask['status'])}
                                  className="w-full px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-200"
                                >
                                  {COLUMNS.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label="Task priority"
                                  value={task.priority}
                                  onChange={(e) => void updateTaskPriority(task, e.target.value as WorkspaceTask['priority'])}
                                  className="w-full px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-200"
                                >
                                  <option value="low">Low</option>
                                  <option value="medium">Medium</option>
                                  <option value="high">High</option>
                                </select>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'docs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form onSubmit={(e) => void handleAddDoc(e)} className="lg:col-span-5 surface-sky-card rounded-2xl p-5 space-y-3">
                <h4 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
                  Add Shared Document
                </h4>
                <input
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document title (e.g. Q1 Roadmap)"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                />
                <textarea
                  rows={6}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="Write notes, PRDs, meeting takeaways, or launch specs…"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                />
                <button type="submit" className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold">
                  Save Document
                </button>
              </form>
              <div className="lg:col-span-7 surface-sky-card rounded-2xl p-5 divide-y divide-sky-100 dark:divide-[#233a5e]">
                {active.docs.length === 0 ? (
                  <p className="text-xs text-[#4b6584] py-6 text-center">No shared documents yet.</p>
                ) : (
                  active.docs.map((doc) => {
                    const isEditingThis = editingDocId === doc.id;
                    const canManage = doc.authorId === currentUser.uid || active.ownerId === currentUser.uid;
                    return (
                      <div key={doc.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                        {isEditingThis ? (
                          <div className="space-y-2">
                            <input
                              value={editDocTitle}
                              onChange={(e) => setEditDocTitle(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e]"
                            />
                            <textarea
                              rows={4}
                              value={editDocContent}
                              onChange={(e) => setEditDocContent(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e]"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingDocId(null)}
                                className="px-3 py-1 rounded-lg text-xs text-[#4b6584]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEditedDoc(doc)}
                                className="btn-sky px-3 py-1 rounded-lg text-xs font-semibold"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h5 className="text-sm font-semibold text-[#0f2744] dark:text-white">{doc.title}</h5>
                                <p className="text-[11px] text-[#4b6584]">
                                  {doc.authorName} · {new Date(doc.updatedAtMs).toLocaleDateString()}
                                </p>
                              </div>
                              {canManage && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    aria-label="Edit document"
                                    onClick={() => {
                                      setEditingDocId(doc.id);
                                      setEditDocTitle(doc.title);
                                      setEditDocContent(doc.content);
                                    }}
                                    className="p-1.5 rounded-lg text-[#4b6584] hover:bg-sky-50 dark:hover:bg-white/5"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete document"
                                    onClick={() => void handleDeleteDoc(doc.id)}
                                    className="p-1.5 rounded-lg text-[#4b6584] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                            <p className="text-xs text-[#334e68] dark:text-slate-300 whitespace-pre-wrap pt-1">{doc.content}</p>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'discussions' && (
            <div className="surface-sky-card rounded-2xl p-5 space-y-4">
              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {active.discussions.length === 0 ? (
                  <p className="text-xs text-[#4b6584] py-6 text-center">Share your first project update with the team.</p>
                ) : (
                  active.discussions.map((d) => (
                    <div key={d.id} className="pb-3 border-b border-sky-100 dark:border-[#233a5e] last:border-b-0">
                      <p className="text-xs font-semibold text-[#0f2744] dark:text-white">
                        {d.authorName}{' '}
                        <span className="font-normal text-[#4b6584]">
                          · {new Date(d.createdAtMs).toLocaleString()}
                        </span>
                      </p>
                      <p className="text-sm text-[#334e68] dark:text-slate-300 mt-1 whitespace-pre-wrap">{d.body}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={(e) => void handleAddDisc(e)} className="flex gap-2 pt-2 border-t border-sky-100 dark:border-[#233a5e]">
                <input
                  value={discText}
                  onChange={(e) => setDiscText(e.target.value)}
                  placeholder="Post a progress update or decision…"
                  className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                />
                <button type="submit" className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold">
                  <Send className="w-3.5 h-3.5" />
                  Post
                </button>
              </form>
            </div>
          )}

          {tab === 'members' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {active.ownerId === currentUser.uid && (
                <form onSubmit={(e) => void handleInviteMember(e)} className="lg:col-span-5 surface-sky-card rounded-2xl p-5 space-y-3">
                  <h4 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white inline-flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-sky-500" />
                    Invite Collaborator
                  </h4>
                  <p className="text-xs text-[#4b6584]">
                    Enter a teammate&apos;s @handle or Meridian UID to share this Kanban board, docs, and sprint updates.
                  </p>
                  <input
                    value={memberInput}
                    onChange={(e) => setMemberInput(e.target.value)}
                    placeholder="@handle or member UID"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#233a5e] text-[#0f2744] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={invitingMember || !memberInput.trim()}
                    className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                  >
                    {invitingMember ? 'Adding…' : 'Add to Workspace'}
                  </button>
                </form>
              )}

              <div className={`${active.ownerId === currentUser.uid ? 'lg:col-span-7' : 'lg:col-span-12'} surface-sky-card rounded-2xl p-5 space-y-3`}>
                <h4 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white">
                  Workspace Members ({active.memberIds.length})
                </h4>
                <div className="divide-y divide-sky-100 dark:divide-[#233a5e]">
                  {active.memberIds.map((uid) => {
                    const isOwner = uid === active.ownerId;
                    const known = uid === currentUser.uid ? currentUser : addedMemberProfiles[uid];
                    return (
                      <div key={uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0f2744] dark:text-white truncate">
                            {isOwner ? active.ownerName : known ? known.name : uid}
                          </p>
                          <p className="text-[11px] text-[#4b6584] truncate">
                            {isOwner ? 'Workspace Owner' : known ? `@${known.handle}` : 'Collaborator'}
                          </p>
                        </div>
                        {!isOwner && active.ownerId === currentUser.uid && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(uid)}
                            className="p-1.5 rounded-lg text-[#4b6584] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            aria-label="Remove member"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
