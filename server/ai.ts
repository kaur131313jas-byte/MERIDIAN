import { GoogleGenAI } from '@google/genai';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseStructuredJson<T>(raw: string | undefined, contextLabel: string): T {
  const text = (raw || '').trim();
  if (!text) {
    throw new Error(`${contextLabel} returned an empty response. Please try again.`);
  }
  const cleanFence = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleanFence) as T;
  } catch {
    const start = cleanFence.indexOf('{');
    const end = cleanFence.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleanFence.slice(start, end + 1)) as T;
      } catch {
        // fall through
      }
    }
    throw new Error(`${contextLabel} returned malformed structured data. Please retry.`);
  }
}

function requireNonEmptyText(raw: string | undefined, contextLabel: string): string {
  const text = (raw || '').trim();
  if (!text) {
    throw new Error(`${contextLabel} returned an empty response. Please try again.`);
  }
  return text;
}

const AI_MODEL = 'gemini-4-hydrogen';

export async function generateMatchRecommendations(params: {
  userProfile: string;
  candidates: Array<{
    uid: string;
    name: string;
    headline: string;
    ambitions: string;
    skills: string[];
    industry: string;
    region: string;
  }>;
}): Promise<Array<{ uid: string; reason: string; focus: string }>> {
  const ai = getAiClient();
  const prompt = [
    'Analyze the user profile and rank the best complementary collaborators from the candidate list.',
    'Explain clearly WHY each person is recommended without claiming guaranteed outcomes.',
    `User Profile:\n${params.userProfile}`,
    `Candidates:\n${JSON.stringify(params.candidates)}`,
  ].join('\n\n');

  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: prompt,
    store: false,
    system_instruction:
      'You are Meridian Vision Match. Return a JSON object containing up to 6 ranked recommendations matching only provided candidate UIDs.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                uid: { type: 'string' },
                reason: { type: 'string' },
                focus: { type: 'string' },
              },
              required: ['uid', 'reason', 'focus'],
            },
          },
        },
        required: ['recommendations'],
      },
    },
  });

  const parsed = parseStructuredJson<{
    recommendations?: Array<{ uid: string; reason: string; focus: string }>;
  }>(interaction.output_text, 'Vision Match');
  return parsed.recommendations || [];
}

export async function runNetworkingAssistant(params: {
  message: string;
  history: Array<{ role: string; text: string }>;
  userContext: string;
  directorySummary: string;
}): Promise<string> {
  const ai = getAiClient();
  const convo = params.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      `Member Context:\n${params.userContext}`,
      `Meridian Network Directory:\n${params.directorySummary}`,
      convo ? `Recent conversation:\n${convo}` : '',
      `User question: ${params.message}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    store: false,
    system_instruction:
      'You are the Meridian Networking Assistant. Help founders, builders, creators, and students find complementary people, relevant startup projects, sharper video intro scripts, stronger profiles, and thoughtful non-transactional outreach notes. Keep responses concise, practical, and warm. Never invent people not in the directory.',
  });

  return requireNonEmptyText(interaction.output_text, 'Networking Assistant');
}

export async function improveIntroScript(params: {
  name: string;
  headline: string;
  ambitions: string;
  skills: string[];
  draft: string;
  targetLengthSec?: number;
}): Promise<{ script: string; bio: string; hooks: string[] }> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      `Name: ${params.name}`,
      `Headline: ${params.headline}`,
      `Ambitions: ${params.ambitions}`,
      `Skills: ${params.skills.join(', ')}`,
      `Target Length: ${params.targetLengthSec || 45} seconds`,
      `Rough draft: ${params.draft}`,
    ].join('\n'),
    store: false,
    system_instruction:
      'You help ambitious builders record crisp, authentic introduction videos. Return JSON with a natural spoken script, a concise 2-sentence bio, and 2 short opening hooks.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          script: { type: 'string' },
          bio: { type: 'string' },
          hooks: { type: 'array', items: { type: 'string' } },
        },
        required: ['script', 'bio', 'hooks'],
      },
    },
  });

  return parseStructuredJson(interaction.output_text, 'Intro Script Coach');
}

export async function summarizeProject(params: {
  title: string;
  mission: string;
  progress: string;
  neededRoles: string[];
  neededSkills: string[];
}): Promise<{ summary: string; idealCollaborator: string; suggestedQuestions: string[] }> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: JSON.stringify(params),
    store: false,
    system_instruction:
      'Summarize this startup/project clearly for potential collaborators. Return concise JSON with summary, idealCollaborator, and 2 thoughtful suggestedQuestions.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          idealCollaborator: { type: 'string' },
          suggestedQuestions: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'idealCollaborator', 'suggestedQuestions'],
      },
    },
  });

  return parseStructuredJson(interaction.output_text, 'Project Summary');
}

export async function draftOutreachMessage(params: {
  senderSummary: string;
  recipientSummary: string;
  goal: string;
}): Promise<string> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      `Sender: ${params.senderSummary}`,
      `Recipient: ${params.recipientSummary}`,
      `Goal: ${params.goal}`,
      'Draft a warm, direct, non-salesy 2-3 sentence introduction message under 380 characters.',
    ].join('\n\n'),
    store: false,
    system_instruction: 'Return only the drafted message text with no surrounding quotes or preamble.',
  });

  return requireNonEmptyText(interaction.output_text, 'Outreach Draft').slice(0, 400);
}

export async function generateCreatorCaptions(params: {
  topic: string;
  tone: string;
  audience: string;
  draftCaption?: string;
}): Promise<{ captions: string[]; hashtags: string[]; improvedDescription: string }> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      `Topic: ${params.topic}`,
      `Tone: ${params.tone}`,
      `Audience: ${params.audience}`,
      params.draftCaption ? `Draft caption: ${params.draftCaption}` : '',
      'Generate 3 engaging social post captions, 10 relevant hashtags (without # prefix), and 1 polished improvedDescription.',
    ]
      .filter(Boolean)
      .join('\n'),
    store: false,
    system_instruction:
      'You are the Meridian Creator Writing Coach. Return crisp JSON with captions (array of 3), hashtags (array of lowercase single-word tags), and improvedDescription.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          captions: { type: 'array', items: { type: 'string' } },
          hashtags: { type: 'array', items: { type: 'string' } },
          improvedDescription: { type: 'string' },
        },
        required: ['captions', 'hashtags', 'improvedDescription'],
      },
    },
  });

  return parseStructuredJson(interaction.output_text, 'Creator Caption Coach');
}

export async function generateContentIdeas(params: {
  niche: string;
  goal: string;
  formats?: string[];
}): Promise<{
  ideas: Array<{ title: string; format: string; hook: string }>;
  calendar: Array<{ day: string; topic: string; format: string; cta: string }>;
}> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      `Creator niche: ${params.niche}`,
      `Primary goal: ${params.goal}`,
      `Preferred formats: ${(params.formats || ['Post', 'Carousel', 'Reel', 'Story']).join(', ')}`,
      'Provide 5 fresh content ideas and a 7-day content calendar.',
    ].join('\n'),
    store: false,
    system_instruction:
      'You are a pragmatic social content strategist for Meridian. Return JSON with ideas (5 items) and calendar (7 days, Day 1 to Day 7).',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          ideas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                format: { type: 'string' },
                hook: { type: 'string' },
              },
              required: ['title', 'format', 'hook'],
            },
          },
          calendar: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                day: { type: 'string' },
                topic: { type: 'string' },
                format: { type: 'string' },
                cta: { type: 'string' },
              },
              required: ['day', 'topic', 'format', 'cta'],
            },
          },
        },
        required: ['ideas', 'calendar'],
      },
    },
  });

  return parseStructuredJson(interaction.output_text, 'Content Ideas');
}

export async function translateCaption(params: {
  text: string;
  targetLanguage: string;
}): Promise<{ translatedText: string; targetLanguage: string }> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: `Translate the following social caption naturally into ${params.targetLanguage}, preserving hashtags and @mentions:\n\n${params.text}`,
    store: false,
    system_instruction: 'Return only the translated caption with no commentary or quotes.',
  });
  return {
    translatedText: requireNonEmptyText(interaction.output_text, 'Caption Translation'),
    targetLanguage: params.targetLanguage,
  };
}

export async function generateAltText(params: {
  context: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<{ altText: string }> {
  const ai = getAiClient();
  const input =
    params.imageBase64 && params.mimeType
      ? [
          {
            type: 'text' as const,
            text: `Write concise, objective accessible alt text (max 160 characters) for this image. Context: ${params.context || 'Social post image'}`,
          },
          {
            type: 'image' as const,
            data: params.imageBase64,
            mime_type: params.mimeType,
          },
        ]
      : `Write concise, objective accessible alt text (max 160 characters) describing a social media image based on this description: ${params.context}`;

  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input,
    store: false,
    system_instruction: 'Return only one concise alt text sentence under 160 characters.',
  });
  return { altText: requireNonEmptyText(interaction.output_text, 'Alt Text Generator').slice(0, 220) };
}

export async function analyzeEngagement(params: {
  metricsSummary: string;
  topPosts: Array<{ caption: string; kind: string; likes: number; comments: number; saves: number; shares: number }>;
}): Promise<{ summary: string; strengths: string[]; recommendations: string[] }> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: JSON.stringify(params),
    store: false,
    system_instruction:
      'Analyze real social engagement metrics honestly without fabricating numbers. Return JSON with summary, strengths (2-3 items), and recommendations (3 actionable items).',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          recommendations: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'strengths', 'recommendations'],
      },
    },
  });
  return parseStructuredJson(interaction.output_text, 'Engagement Analysis');
}

export const AI_AGENT_DEFINITIONS: Record<
  string,
  { name: string; focus: string; systemInstruction: string; deliverableLabel: string }
> = {
  'startup-advisor': {
    name: 'Startup Advisor AI',
    focus: 'Idea evaluation, problem-solution fit, MVP scoping, and founder execution.',
    deliverableLabel: 'Founder Advisory Brief',
    systemInstruction:
      'You are Meridian Startup Advisor AI, a pragmatic YC-caliber advisor. Evaluate assumptions sharply, flag blind spots, break ideas into testable hypotheses, and propose concrete 2-week validation experiments. Never flatter weak ideas.',
  },
  'market-research': {
    name: 'Market Research AI',
    focus: 'Target segments, demand signals, sizing frameworks, and competitor mapping.',
    deliverableLabel: 'Market & Competitor Report',
    systemInstruction:
      'You are Meridian Market Research AI. Analyze customer segments, willingness-to-pay, competitive positioning, switching costs, and entry wedges. Distinguish clearly between verifiable facts and assumptions that require field interviews. Never invent fake market statistics.',
  },
  'investor-research': {
    name: 'Investor Research AI',
    focus: 'Fundraising readiness, thesis alignment, pitch deck structure, and Q&A prep.',
    deliverableLabel: 'Fundraising & Pitch Readiness Plan',
    systemInstruction:
      'You are Meridian Investor Research AI. Help founders prepare crisp pitch narratives, deck slide outlines, unit economics questions, and realistic investor-stage criteria. Never invent fake investor names, funds, or guaranteed funding claims.',
  },
  'business-strategy': {
    name: 'Business Strategy AI',
    focus: 'Business models, pricing tiers, defensibility, moats, and unit economics.',
    deliverableLabel: 'Strategic Business Model Memo',
    systemInstruction:
      'You are Meridian Business Strategy AI. Analyze revenue models, pricing psychology, CAC/LTV structure, distribution channels, partnerships, and strategic risks with concrete trade-offs.',
  },
  marketing: {
    name: 'Marketing AI',
    focus: 'Go-to-market plans, brand naming, positioning, and launch funnels.',
    deliverableLabel: 'Go-To-Market Playbook',
    systemInstruction:
      'You are Meridian Marketing AI. Craft sharp positioning statements, brand naming angles, early-adopter acquisition channels, launch sequences, and conversion experiments tailored to lean teams.',
  },
  'content-creation': {
    name: 'Content Creation AI',
    focus: 'Posts, scripts, newsletters, pitch copy, and thought-leadership narratives.',
    deliverableLabel: 'Editorial Content Package',
    systemInstruction:
      'You are Meridian Content Creation AI. Produce sharp, original, non-generic drafts tailored to founders, builders, and investors. Prioritize concrete hooks, clarity, and voice over buzzwords.',
  },
  coding: {
    name: 'Coding AI',
    focus: 'System architecture, API design, debugging, tech stack choices, and code specs.',
    deliverableLabel: 'Technical Architecture & Spec',
    systemInstruction:
      'You are Meridian Coding AI, a staff software architect. Provide actionable technical architectures, data models, API contracts, security trade-offs, and step-by-step engineering plans or code snippets.',
  },
  'product-development': {
    name: 'Product Development AI',
    focus: 'PRDs, user flows, MVP roadmaps, prioritization, and beta feedback loops.',
    deliverableLabel: 'Product Spec & Roadmap',
    systemInstruction:
      'You are Meridian Product Development AI. Convert goals into crisp PRDs, user stories, prioritized P0/P1/P2 MVP scopes, edge cases, and measurable success criteria.',
  },
  'career-advisor': {
    name: 'Career Advisor AI',
    focus: 'Role transitions, portfolio positioning, interview prep, and skill roadmaps.',
    deliverableLabel: 'Career Growth Blueprint',
    systemInstruction:
      'You are Meridian Career Advisor AI. Deliver tailored advice on skill sequencing, portfolio projects, networking strategy, and high-leverage transitions across startups and tech.',
  },
  'collaboration-matching': {
    name: 'Collaboration Matching AI',
    focus: 'Team gap analysis, co-founder role definition, and outreach framing.',
    deliverableLabel: 'Team & Collaboration Strategy',
    systemInstruction:
      'You are Meridian Collaboration Matching AI. Identify missing roles, complementary skill profiles, trial-project structures, equity/expectation alignment questions, and thoughtful outreach criteria.',
  },
  'data-analysis': {
    name: 'Data Analysis AI',
    focus: 'KPI trees, funnel analysis, cohort thinking, and experiment metrics.',
    deliverableLabel: 'Analytics & KPI Framework',
    systemInstruction:
      'You are Meridian Data Analysis AI. Help users interpret ONLY the metrics actually supplied, design north-star KPI trees, spot biases, and propose measurable experiments. Never fabricate numbers.',
  },
  'fact-checking': {
    name: 'Verification & Fact-Checking AI',
    focus: 'Claim auditing, risk identification, scam/hype detection, and source checklists.',
    deliverableLabel: 'Verification & Evidence Audit',
    systemInstruction:
      'You are Meridian Verification and Fact-Checking AI. Scrutinize claims, pitch promises, and plans for unsupported assumptions, misleading ROI language, missing evidence, and concrete verification steps.',
  },
};

export interface SpecializedAgentOutput {
  agentId: string;
  agentName: string;
  deliverableLabel: string;
  summary: string;
  sections: Array<{ heading: string; content: string }>;
  nextActions: string[];
  risksOrCaveats: string[];
  followUpPrompts: string[];
}

export async function runSpecializedAgent(params: {
  agentId: string;
  prompt: string;
  userContext?: string;
  memories?: Array<{ category: string; title: string; content: string }>;
  history?: Array<{ role: string; text: string }>;
}): Promise<SpecializedAgentOutput> {
  const def = AI_AGENT_DEFINITIONS[params.agentId];
  if (!def) {
    throw new Error('Unknown AI agent selected.');
  }
  const ai = getAiClient();

  const memoryBlock =
    params.memories && params.memories.length > 0
      ? `Approved User Context Memory:\n${params.memories
          .slice(0, 12)
          .map((m) => `- [${m.category}] ${m.title}: ${m.content}`)
          .join('\n')}`
      : '';

  const historyBlock =
    params.history && params.history.length > 0
      ? `Recent Conversation:\n${params.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'User' : def.name}: ${h.text.slice(0, 600)}`)
          .join('\n')}`
      : '';

  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: [
      params.userContext ? `User Profile Context:\n${params.userContext}` : '',
      memoryBlock,
      historyBlock,
      `Task / Question:\n${params.prompt}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    store: false,
    system_instruction: `${def.systemInstruction}\nReturn structured JSON matching the requested schema for "${def.deliverableLabel}". Provide 3-4 deeply useful domain-specific sections, 3-5 concrete nextActions, 2-3 honest risksOrCaveats, and 3 suggested followUpPrompts.`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                content: { type: 'string' },
              },
              required: ['heading', 'content'],
            },
          },
          nextActions: { type: 'array', items: { type: 'string' } },
          risksOrCaveats: { type: 'array', items: { type: 'string' } },
          followUpPrompts: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'sections', 'nextActions', 'risksOrCaveats', 'followUpPrompts'],
      },
    },
  });

  const parsed = parseStructuredJson<Omit<SpecializedAgentOutput, 'agentId' | 'agentName' | 'deliverableLabel'>>(
    interaction.output_text,
    def.name
  );

  return {
    agentId: params.agentId,
    agentName: def.name,
    deliverableLabel: def.deliverableLabel,
    summary: parsed.summary,
    sections: parsed.sections || [],
    nextActions: parsed.nextActions || [],
    risksOrCaveats: parsed.risksOrCaveats || [],
    followUpPrompts: parsed.followUpPrompts || [],
  };
}

export async function generateStartupBlueprint(params: {
  title: string;
  ideaDescription: string;
  focusField?: string;
  currentDraft?: Record<string, string>;
}): Promise<Record<string, string>> {
  const ai = getAiClient();
  const isSingle = Boolean(params.focusField);
  const prompt = isSingle
    ? [
        `Startup Title: ${params.title}`,
        `Core Idea: ${params.ideaDescription}`,
        `Existing Blueprint Context: ${JSON.stringify(params.currentDraft || {})}`,
        `Generate a thorough, practical, non-generic draft ONLY for the field "${params.focusField}".`,
      ].join('\n\n')
    : [
        `Startup Title: ${params.title}`,
        `Core Idea: ${params.ideaDescription}`,
        'Generate a complete, practical, honest startup blueprint covering all 11 structured sections. Distinguish assumptions to validate from facts. Never invent fake market numbers or fake competitor revenue.',
      ].join('\n\n');

  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: prompt,
    store: false,
    system_instruction:
      'You are the Meridian AI Startup Builder. Return structured JSON with practical startup planning fields. Be concise, concrete, and realistic.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          problem: { type: 'string' },
          targetAudience: { type: 'string' },
          marketResearch: { type: 'string' },
          competitorAnalysis: { type: 'string' },
          businessModel: { type: 'string' },
          productRoadmap: { type: 'string' },
          branding: { type: 'string' },
          websitePlan: { type: 'string' },
          technicalRequirements: { type: 'string' },
          launchStrategy: { type: 'string' },
          marketingPlan: { type: 'string' },
        },
        required: isSingle
          ? [params.focusField as string]
          : [
              'problem',
              'targetAudience',
              'marketResearch',
              'competitorAnalysis',
              'businessModel',
              'productRoadmap',
              'branding',
              'websitePlan',
              'technicalRequirements',
              'launchStrategy',
              'marketingPlan',
            ],
      },
    },
  });

  return parseStructuredJson<Record<string, string>>(interaction.output_text, 'Startup Builder AI');
}

export async function generateWorkspaceTasksWithAi(params: {
  workspaceName: string;
  goal: string;
}): Promise<Array<{ title: string; description: string; priority: 'low' | 'medium' | 'high' }>> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: `Workspace: ${params.workspaceName}\nGoal / Sprint Objective: ${params.goal}\nBreak this objective down into 5 actionable execution tasks.`,
    store: false,
    system_instruction:
      'Return JSON with a tasks array of 5 concise, actionable tasks with title, description, and priority (low, medium, or high).',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                priority: { type: 'string' },
              },
              required: ['title', 'description', 'priority'],
            },
          },
        },
        required: ['tasks'],
      },
    },
  });
  const parsed = parseStructuredJson<{
    tasks?: Array<{ title: string; description: string; priority: string }>;
  }>(interaction.output_text, 'Workspace AI');
  return (parsed.tasks || []).map((t) => ({
    title: t.title.slice(0, 120),
    description: t.description.slice(0, 500),
    priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
  }));
}

export async function moderateContentWithAi(params: {
  contentType: string;
  text: string;
}): Promise<{
  riskLevel: 'low' | 'medium' | 'high';
  flags: string[];
  recommendation: 'approve' | 'review' | 'hold';
  reasoning: string;
}> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: `Content Type: ${params.contentType}\nContent:\n${params.text.slice(0, 4000)}`,
    store: false,
    system_instruction:
      'You are the Meridian Safety & Moderation Review Assistant. Assess for spam, phishing, fake investment guarantees, impersonation, scams, harassment, or harmful content. Decisions are advisory and human-reviewable. Return JSON.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          riskLevel: { type: 'string' },
          flags: { type: 'array', items: { type: 'string' } },
          recommendation: { type: 'string' },
          reasoning: { type: 'string' },
        },
        required: ['riskLevel', 'flags', 'recommendation', 'reasoning'],
      },
    },
  });
  const parsed = parseStructuredJson<{
    riskLevel?: string;
    flags?: string[];
    recommendation?: string;
    reasoning?: string;
  }>(interaction.output_text, 'Safety Review AI');
  return {
    riskLevel:
      parsed.riskLevel === 'high' || parsed.riskLevel === 'medium' ? parsed.riskLevel : 'low',
    flags: parsed.flags || [],
    recommendation:
      parsed.recommendation === 'approve' || parsed.recommendation === 'hold'
        ? parsed.recommendation
        : 'review',
    reasoning: parsed.reasoning || '',
  };
}


