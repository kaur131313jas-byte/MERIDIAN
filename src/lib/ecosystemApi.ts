import { auth } from './firebase';
import type {
  AdminAuditEntry,
  AIAgentId,
  AIMemoryItem,
  AmbitionVideo,
  FeedPreferences,
  InvestorProfileRecord,
  LearningResource,
  MarketplaceOrder,
  MarketplaceService,
  OpportunityListing,
  ProductLaunchRecord,
  SafetyReportRecord,
  SkillEndorsement,
  SocialPost,
  StartupBuilderProject,
  UserProfile,
  WorkspaceDiscussion,
  WorkspaceDoc,
  WorkspaceRecord,
  WorkspaceTask,
} from '../shared/types';

export async function authFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken().catch(() => '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// ---------- Multi-Agent AI ----------
export interface AgentDef {
  id: AIAgentId;
  name: string;
  focus: string;
  deliverableLabel: string;
}

export interface AgentResult {
  agentId: string;
  agentName: string;
  deliverableLabel: string;
  summary: string;
  sections: Array<{ heading: string; content: string }>;
  nextActions: string[];
  risksOrCaveats: string[];
  followUpPrompts: string[];
}

export const fetchAiAgents = () => authFetch<{ agents: AgentDef[] }>('/api/ai/agents');

export const runAiAgent = (payload: {
  agentId: AIAgentId;
  prompt: string;
  userContext?: string;
  includeMemory?: boolean;
  history?: Array<{ role: string; text: string }>;
}) => authFetch<AgentResult>('/api/ai/agent', { method: 'POST', body: JSON.stringify(payload) });

export const generateBlueprintWithAi = (payload: {
  title: string;
  ideaDescription: string;
  focusField?: string;
  currentDraft?: Record<string, string>;
}) => authFetch<Record<string, string>>('/api/ai/startup-builder', { method: 'POST', body: JSON.stringify(payload) });

export const generateWorkspaceTasks = (payload: { workspaceName: string; goal: string }) =>
  authFetch<{ tasks: Array<{ title: string; description: string; priority: 'low' | 'medium' | 'high' }> }>(
    '/api/ai/workspace-tasks',
    { method: 'POST', body: JSON.stringify(payload) }
  );

export const moderateWithAi = (payload: { contentType: string; text: string }) =>
  authFetch<{
    riskLevel: 'low' | 'medium' | 'high';
    flags: string[];
    recommendation: 'approve' | 'review' | 'hold';
    reasoning: string;
  }>('/api/ai/moderate', { method: 'POST', body: JSON.stringify(payload) });

// ---------- AI Memory ----------
export const fetchAiMemories = () => authFetch<{ items: AIMemoryItem[] }>('/api/ai/memory');
export const createAiMemory = (payload: { category: AIMemoryItem['category']; title: string; content: string }) =>
  authFetch<AIMemoryItem>('/api/ai/memory', { method: 'POST', body: JSON.stringify(payload) });
export const updateAiMemory = (id: string, payload: Partial<Pick<AIMemoryItem, 'category' | 'title' | 'content'>>) =>
  authFetch<AIMemoryItem>(`/api/ai/memory/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const deleteAiMemory = (id: string) =>
  authFetch<{ ok: boolean }>(`/api/ai/memory/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const clearAiMemories = () => authFetch<{ ok: boolean }>('/api/ai/memory', { method: 'DELETE' });

// ---------- Saved Startup Builder Projects ----------
export const fetchStartupBlueprints = () =>
  authFetch<{ projects: StartupBuilderProject[] }>('/api/startup-builder/projects');
export const saveStartupBlueprint = (payload: Partial<StartupBuilderProject> & { title: string; ideaDescription: string }) =>
  authFetch<StartupBuilderProject>('/api/startup-builder/projects', { method: 'POST', body: JSON.stringify(payload) });
export const deleteStartupBlueprint = (id: string) =>
  authFetch<{ ok: boolean }>(`/api/startup-builder/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });

// ---------- Workspaces ----------
export const fetchWorkspaces = () => authFetch<{ workspaces: WorkspaceRecord[] }>('/api/workspaces');
export const createWorkspace = (payload: { name: string; description: string; industry: string }) =>
  authFetch<WorkspaceRecord>('/api/workspaces', { method: 'POST', body: JSON.stringify(payload) });
export const deleteWorkspace = (id: string) =>
  authFetch<{ ok: boolean }>(`/api/workspaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const addWorkspaceTask = (wsId: string, payload: Partial<WorkspaceTask> & { title: string }) =>
  authFetch<WorkspaceTask>(`/api/workspaces/${encodeURIComponent(wsId)}/tasks`, { method: 'POST', body: JSON.stringify(payload) });
export const updateWorkspaceTask = (wsId: string, taskId: string, patch: Partial<WorkspaceTask>) =>
  authFetch<WorkspaceTask>(`/api/workspaces/${encodeURIComponent(wsId)}/tasks/${encodeURIComponent(taskId)}`, { method: 'PATCH', body: JSON.stringify(patch) });
export const deleteWorkspaceTask = (wsId: string, taskId: string) =>
  authFetch<{ ok: boolean }>(`/api/workspaces/${encodeURIComponent(wsId)}/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
export const addWorkspaceDoc = (wsId: string, payload: { title: string; content: string }) =>
  authFetch<WorkspaceDoc>(`/api/workspaces/${encodeURIComponent(wsId)}/docs`, { method: 'POST', body: JSON.stringify(payload) });
export const updateWorkspaceDoc = (wsId: string, docId: string, patch: { title?: string; content?: string }) =>
  authFetch<WorkspaceDoc>(`/api/workspaces/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(docId)}`, { method: 'PATCH', body: JSON.stringify(patch) });
export const deleteWorkspaceDoc = (wsId: string, docId: string) =>
  authFetch<{ ok: boolean }>(`/api/workspaces/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(docId)}`, { method: 'DELETE' });
export const addWorkspaceMember = (wsId: string, identifier: string) =>
  authFetch<{ workspace: WorkspaceRecord; addedMember: UserProfile }>(`/api/workspaces/${encodeURIComponent(wsId)}/members`, { method: 'POST', body: JSON.stringify({ identifier }) });
export const removeWorkspaceMember = (wsId: string, memberUid: string) =>
  authFetch<{ workspace: WorkspaceRecord }>(`/api/workspaces/${encodeURIComponent(wsId)}/members/${encodeURIComponent(memberUid)}`, { method: 'DELETE' });
export const addWorkspaceDiscussion = (wsId: string, body: string) =>
  authFetch<WorkspaceDiscussion>(`/api/workspaces/${encodeURIComponent(wsId)}/discussions`, { method: 'POST', body: JSON.stringify({ body }) });

// ---------- Ventures Hub ----------
export const fetchLaunches = () => authFetch<{ launches: ProductLaunchRecord[] }>('/api/launches');
export const createLaunch = (payload: {
  title: string;
  tagline: string;
  description: string;
  category: ProductLaunchRecord['category'];
  demoUrl?: string;
  stage: ProductLaunchRecord['stage'];
}) => authFetch<ProductLaunchRecord>('/api/launches', { method: 'POST', body: JSON.stringify(payload) });
export const upvoteLaunch = (id: string) =>
  authFetch<ProductLaunchRecord>(`/api/launches/${encodeURIComponent(id)}/upvote`, { method: 'POST' });
export const postLaunchFeedback = (id: string, rating: number, comment: string) =>
  authFetch<ProductLaunchRecord>(`/api/launches/${encodeURIComponent(id)}/feedback`, { method: 'POST', body: JSON.stringify({ rating, comment }) });
export const deleteLaunch = (id: string) =>
  authFetch<{ deleted: boolean }>(`/api/launches/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const fetchInvestors = () => authFetch<{ investors: InvestorProfileRecord[] }>('/api/investors');
export const createInvestor = (payload: {
  name: string;
  firm: string;
  role: string;
  stages: string[];
  sectors: string[];
  checkSize: string;
  regions: string[];
  thesis: string;
  portfolio?: string[];
  websiteUrl?: string;
}) => authFetch<InvestorProfileRecord>('/api/investors', { method: 'POST', body: JSON.stringify(payload) });
export const deleteInvestor = (id: string) =>
  authFetch<{ deleted: boolean }>(`/api/investors/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const fetchOpportunities = () => authFetch<{ opportunities: OpportunityListing[] }>('/api/opportunities');
export const createOpportunity = (payload: Omit<OpportunityListing, 'id' | 'ownerId' | 'ownerName' | 'createdAtMs'>) =>
  authFetch<OpportunityListing>('/api/opportunities', { method: 'POST', body: JSON.stringify(payload) });
export const deleteOpportunity = (id: string) =>
  authFetch<{ deleted: boolean }>(`/api/opportunities/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const fetchServices = () => authFetch<{ services: MarketplaceService[] }>('/api/marketplace/services');
export const createService = (payload: {
  title: string;
  category: MarketplaceService['category'];
  description: string;
  priceUsd: number;
  deliveryDays: number;
  portfolioUrl?: string;
}) => authFetch<MarketplaceService>('/api/marketplace/services', { method: 'POST', body: JSON.stringify(payload) });
export const deleteService = (id: string) =>
  authFetch<{ deleted: boolean }>(`/api/marketplace/services/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const reviewService = (id: string, rating: number, comment: string) =>
  authFetch<MarketplaceService>(`/api/marketplace/services/${encodeURIComponent(id)}/reviews`, { method: 'POST', body: JSON.stringify({ rating, comment }) });
export const fetchOrders = () => authFetch<{ orders: MarketplaceOrder[] }>('/api/marketplace/orders');
export const createOrder = (serviceId: string, brief: string) =>
  authFetch<MarketplaceOrder>('/api/marketplace/orders', { method: 'POST', body: JSON.stringify({ serviceId, brief }) });
export const updateOrderStatus = (id: string, status: MarketplaceOrder['status']) =>
  authFetch<MarketplaceOrder>(`/api/marketplace/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });

export const fetchLearning = () => authFetch<{ resources: LearningResource[] }>('/api/learning');
export const createLearning = (payload: {
  title: string;
  category: LearningResource['category'];
  format: LearningResource['format'];
  durationLabel: string;
  summary: string;
  content: string;
  resourceUrl?: string;
}) => authFetch<LearningResource>('/api/learning', { method: 'POST', body: JSON.stringify(payload) });
export const bookmarkLearning = (id: string) =>
  authFetch<LearningResource>(`/api/learning/${encodeURIComponent(id)}/bookmark`, { method: 'POST' });
export const deleteLearning = (id: string) =>
  authFetch<{ deleted: boolean }>(`/api/learning/${encodeURIComponent(id)}`, { method: 'DELETE' });

// ---------- Endorsements & Preferences ----------
export const fetchEndorsements = (targetUid: string) =>
  authFetch<{ endorsements: SkillEndorsement[] }>(`/api/endorsements/${encodeURIComponent(targetUid)}`);
export const toggleEndorsement = (targetUid: string, skill: string) =>
  authFetch<{ endorsed: boolean; count: number }>(`/api/endorsements/${encodeURIComponent(targetUid)}`, {
    method: 'POST',
    body: JSON.stringify({ skill }),
  });

export const fetchFeedPreferences = () => authFetch<FeedPreferences>('/api/preferences/me');
export const saveFeedPreferences = (prefs: FeedPreferences) =>
  authFetch<FeedPreferences>('/api/preferences/me', { method: 'PUT', body: JSON.stringify(prefs) });

// ---------- Global Search ----------
export interface GlobalSearchResult {
  people: UserProfile[];
  posts: Array<{ id: string; caption: string; authorName: string; authorHandle: string }>;
  projects: Array<{ id: string; title: string; tagline: string; stage: string; industry: string }>;
  launches: ProductLaunchRecord[];
  investors: InvestorProfileRecord[];
  opportunities: OpportunityListing[];
  services: MarketplaceService[];
  communities: Array<{ id: string; name: string; topic: string; description: string }>;
  events: Array<{ id: string; title: string; dateIso: string; location: string; format: string }>;
  learning: LearningResource[];
}

export const runGlobalSearch = (q: string) =>
  authFetch<GlobalSearchResult>(`/api/search?q=${encodeURIComponent(q)}`);

// ---------- Admin ----------
export interface AdminOverview {
  stats: Record<string, number>;
  users: UserProfile[];
  investors: InvestorProfileRecord[];
  reports: SafetyReportRecord[];
  posts: SocialPost[];
  videos: AmbitionVideo[];
  launches: ProductLaunchRecord[];
  services: MarketplaceService[];
  auditLogs: AdminAuditEntry[];
}

export const fetchAdminOverview = () => authFetch<AdminOverview>('/api/admin/overview');
export const adminVerifyUser = (uid: string, verified: boolean) =>
  authFetch<UserProfile>(`/api/admin/users/${encodeURIComponent(uid)}/verify`, { method: 'PATCH', body: JSON.stringify({ verified }) });
export const adminVerifyInvestor = (id: string, verified: boolean) =>
  authFetch<InvestorProfileRecord>(`/api/admin/investors/${encodeURIComponent(id)}/verify`, { method: 'PATCH', body: JSON.stringify({ verified }) });
export const adminSetReportStatus = (id: string, status: SafetyReportRecord['status']) =>
  authFetch<SafetyReportRecord>(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const adminRemoveContent = (type: 'post' | 'video' | 'service' | 'launch', id: string) =>
  authFetch<{ ok: boolean }>(`/api/admin/content/${type}/${encodeURIComponent(id)}`, { method: 'DELETE' });
