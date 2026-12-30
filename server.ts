import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { verifyFirebaseIdToken } from './server/auth.ts';
import {
  AI_AGENT_DEFINITIONS,
  analyzeEngagement,
  draftOutreachMessage,
  generateAltText,
  generateContentIdeas,
  generateCreatorCaptions,
  generateMatchRecommendations,
  generateStartupBlueprint,
  generateWorkspaceTasksWithAi,
  improveIntroScript,
  moderateContentWithAi,
  runNetworkingAssistant,
  runSpecializedAgent,
  summarizeProject,
  translateCaption,
} from './server/ai.ts';
import { store } from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Simple in-memory rate limiter (IP / user keyed)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

const ALLOWED_VIDEO_TYPES: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const ALLOWED_MEDIA_TYPES: Record<string, { ext: string; mediaType: 'image' | 'video' | 'audio' }> = {
  'image/jpeg': { ext: '.jpg', mediaType: 'image' },
  'image/png': { ext: '.png', mediaType: 'image' },
  'image/webp': { ext: '.webp', mediaType: 'image' },
  'video/mp4': { ext: '.mp4', mediaType: 'video' },
  'video/webm': { ext: '.webm', mediaType: 'video' },
  'video/quicktime': { ext: '.mov', mediaType: 'video' },
  'audio/webm': { ext: '.weba', mediaType: 'audio' },
  'audio/ogg': { ext: '.ogg', mediaType: 'audio' },
  'audio/mp4': { ext: '.m4a', mediaType: 'audio' },
  'audio/mpeg': { ext: '.mp3', mediaType: 'audio' },
  'audio/wav': { ext: '.wav', mediaType: 'audio' },
  'audio/x-wav': { ext: '.wav', mediaType: 'audio' },
};

const CONTENT_TYPES_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.weba': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function safeResolveUpload(filename: string): string | null {
  if (!/^[a-zA-Z0-9_\-]+\.(mp4|webm|mov|jpg|png|webp|weba|ogg|m4a|mp3|wav)$/.test(filename)) return null;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = await verifyFirebaseIdToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as Request & { authUser?: typeof verified }).authUser = verified;
  next();
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'kaur131313jas@gmail.com').toLowerCase();

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = await verifyFirebaseIdToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const email = (verified.email || '').toLowerCase();
  if (!verified.emailVerified || email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  (req as Request & { authUser?: typeof verified }).authUser = verified;
  next();
}

function streamFileWithRange(req: Request, res: Response, filePath: string): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = CONTENT_TYPES_BY_EXT[ext] || 'application/octet-stream';
  const range = req.headers.range;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start >= stat.size || end >= stat.size || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(stat.size));
  fs.createReadStream(filePath).pipe(res);
}

async function optionalAuth(req: Request): Promise<{ uid: string; email?: string; name?: string } | null> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  return verifyFirebaseIdToken(token);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    next();
  });

  // Periodic sweep for scheduled posts (runs every 60s)
  const scheduleSweep = setInterval(() => {
    store.publishDueScheduledPosts();
  }, 60_000);
  scheduleSweep.unref?.();

  // Health & Public Discovery Catalog
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'meridian', storage: 'persistent-json-store', timestamp: Date.now() });
  });

  app.get('/api/discovery/catalog', (_req, res) => {
    const boot = store.getBootstrapPayload();
    res.json({
      profiles: boot.profiles,
      videos: boot.videos,
      projects: boot.projects,
      opportunities: boot.opportunities,
      communities: boot.communities,
      events: boot.events,
      posts: boot.posts,
      stories: boot.stories,
      highlights: boot.highlights,
      notes: boot.notes,
    });
  });

  // Hydrated Bootstrap (public + authenticated user state)
  app.get('/api/bootstrap', async (req, res) => {
    const user = await optionalAuth(req);
    res.json(store.getBootstrapPayload(user?.uid));
  });

  const apiJson = express.json({ limit: '1mb' });

  // ---------- Profiles ----------
  app.put('/api/profiles/me', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    if (!checkRateLimit(`prof:${uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many profile updates.' });
      return;
    }
    const schema = z.object({
      name: z.string().min(1).max(80).optional(),
      handle: z.string().min(2).max(32).optional(),
      headline: z.string().max(160).optional(),
      avatarUrl: z.string().max(600).optional(),
      coverUrl: z.string().max(600).optional(),
      bio: z.string().max(600).optional(),
      ambitions: z.string().max(800).optional(),
      vision: z.string().max(800).optional(),
      skills: z.array(z.string().max(50)).max(25).optional(),
      interests: z.array(z.string().max(50)).max(25).optional(),
      lookingFor: z.array(z.string().max(50)).max(15).optional(),
      education: z.string().max(240).optional(),
      experience: z.string().max(400).optional(),
      currentProject: z.string().max(240).optional(),
      industry: z.string().max(80).optional(),
      category: z.string().max(80).optional(),
      city: z.string().max(80).optional(),
      country: z.string().max(80).optional(),
      region: z.string().max(80).optional(),
      socialLinkedin: z.string().max(240).optional(),
      socialGithub: z.string().max(240).optional(),
      socialWebsite: z.string().max(240).optional(),
      isPrivate: z.boolean().optional(),
      showOnlineStatus: z.boolean().optional(),
      socialVisibility: z.enum(['everyone', 'connections', 'nobody']).optional(),
      messagePrivacy: z.enum(['everyone', 'connections', 'nobody']).optional(),
      entrepreneurRole: z
        .enum([
          'Founder',
          'Entrepreneur',
          'Investor',
          'Business Owner',
          'Developer',
          'Designer',
          'Creator',
          'Researcher',
          'Freelancer',
          'Mentor',
          'Student',
          'Professional',
        ])
        .optional(),
      collaborationPrefs: z.string().max(300).optional(),
      businessInterests: z.array(z.string().max(60)).max(20).optional(),
      achievements: z.array(z.string().max(240)).max(15).optional(),
      preferredLanguage: z.enum(['en', 'es', 'fr', 'hi']).optional(),
      timeZone: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload.' });
      return;
    }
    res.json(store.updateProfile(uid, parsed.data));
  });

  app.get('/api/profiles/me/contact', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json(store.getPrivateContact(uid));
  });

  app.put('/api/profiles/me/contact', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      email: z.string().max(160).default(''),
      phone: z.string().max(40).default(''),
      address: z.string().max(240).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid contact payload.' });
      return;
    }
    res.json(store.savePrivateContact(uid, parsed.data));
  });

  app.post('/api/profiles/:uid/view', apiJson, (req, res) => {
    const views = store.incrementProfileView(String(req.params.uid).slice(0, 128));
    res.json({ profileViews: views });
  });

  // ---------- Posts ----------
  app.post('/api/posts', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    if (!checkRateLimit(`post:${uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const schema = z.object({
      caption: z.string().max(2200).default(''),
      media: z
        .array(
          z.object({
            url: z.string().max(2_200_000),
            type: z.enum(['image', 'video']),
            alt: z.string().max(300).optional(),
          })
        )
        .max(10)
        .default([]),
      postKind: z.enum(['image', 'video', 'carousel']).default('image'),
      hashtags: z.array(z.string().max(40)).max(20).optional(),
      mentions: z.array(z.string().max(40)).max(15).optional(),
      taggedUids: z.array(z.string().max(128)).max(15).optional(),
      coAuthorHandle: z.string().max(40).optional(),
      location: z.string().max(100).optional(),
      musicTitle: z.string().max(80).optional(),
      filterPreset: z.enum(['normal', 'clarendon', 'juno', 'lark', 'moon', 'valencia', 'skyline']).optional(),
      aspectRatio: z.enum(['square', 'portrait', 'landscape']).optional(),
      hideLikeCount: z.boolean().optional(),
      commentsDisabled: z.boolean().optional(),
      visibility: z.enum(['public', 'connections', 'private']).optional(),
      status: z.enum(['published', 'draft', 'scheduled']).optional(),
      scheduledForMs: z.number().optional(),
      pollQuestion: z.string().max(160).optional(),
      pollOptions: z.array(z.string().max(80)).max(4).optional(),
      isQa: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid post payload.' });
      return;
    }
    const post = store.createPost(uid, parsed.data);
    res.status(201).json(post);
  });

  app.patch('/api/posts/:id', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      caption: z.string().max(2200).optional(),
      location: z.string().max(100).optional(),
      hashtags: z.array(z.string().max(40)).max(20).optional(),
      hideLikeCount: z.boolean().optional(),
      commentsDisabled: z.boolean().optional(),
      visibility: z.enum(['public', 'connections', 'private']).optional(),
      status: z.enum(['published', 'draft', 'scheduled']).optional(),
      scheduledForMs: z.number().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid post update.' });
      return;
    }
    const result = store.updatePost(String(req.params.id), uid, parsed.data);
    if (result.error) {
      res.status(result.code || 400).json({ error: result.error });
      return;
    }
    res.json(result.post);
  });

  app.delete('/api/posts/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const result = store.deletePost(String(req.params.id), uid);
    if (!result.ok) {
      res.status(result.code || 400).json({ error: result.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/posts/:id/like', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.togglePostLike(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/posts/:id/save', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.togglePostSave(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/posts/:id/repost', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.togglePostRepost(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/posts/:id/pin', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.togglePostPin(String(req.params.id), uid);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ pinned: Boolean(out.pinned) });
  });

  app.post('/api/posts/:id/share', (_req, res) => {
    const shares = store.incrementPostMetric(String(_req.params.id), 'sharesCount');
    res.json({ sharesCount: shares ?? 0 });
  });

  app.post('/api/posts/:id/view', (_req, res) => {
    const views = store.incrementPostMetric(String(_req.params.id), 'viewsCount');
    res.json({ viewsCount: views ?? 0 });
  });

  app.post('/api/posts/:id/hide', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ hiddenPostIds: store.hidePost(uid, String(req.params.id)) });
  });

  app.post('/api/posts/:id/vote', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const optionId = String(req.body?.optionId || '');
    const post = store.voteOnPostPoll(String(req.params.id), uid, optionId);
    if (!post) {
      res.status(404).json({ error: 'Poll not found.' });
      return;
    }
    res.json(post);
  });

  app.get('/api/posts/:id/comments', (req, res) => {
    res.json({ comments: store.getPostComments(String(req.params.id)) });
  });

  app.post('/api/posts/:id/comments', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      text: z.string().min(1).max(800),
      parentCommentId: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid comment.' });
      return;
    }
    const cmt = store.addPostComment(String(req.params.id), uid, parsed.data.text, parsed.data.parentCommentId);
    if (!cmt) {
      res.status(404).json({ error: 'Post not found or comments disabled.' });
      return;
    }
    res.status(201).json(cmt);
  });

  // ---------- Stories & Highlights ----------
  app.post('/api/stories', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      mediaType: z.enum(['image', 'video', 'text']).default('text'),
      mediaUrl: z.string().max(2_200_000).optional(),
      bgGradient: z.string().max(160).optional(),
      caption: z.string().max(300).optional(),
      audience: z.enum(['everyone', 'close_friends']).optional(),
      pollQuestion: z.string().max(140).optional(),
      pollOptionA: z.string().max(60).optional(),
      pollOptionB: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid story payload.' });
      return;
    }
    res.status(201).json(store.createStory(uid, parsed.data));
  });

  app.delete('/api/stories/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const result = store.deleteStory(String(req.params.id), uid);
    if (!result.ok) {
      res.status(result.code || 400).json({ error: result.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/stories/:id/view', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    store.recordStoryView(String(req.params.id), uid);
    res.json({ ok: true });
  });

  app.get('/api/stories/:id/views', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.getStoryViews(String(req.params.id), uid);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ views: out.views || [] });
  });

  app.post('/api/stories/:id/vote', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const choice = req.body?.choice === 'B' ? 'B' : 'A';
    const story = store.voteOnStoryPoll(String(req.params.id), uid, choice);
    if (!story) {
      res.status(404).json({ error: 'Story not found.' });
      return;
    }
    res.json(story);
  });

  app.post('/api/stories/:id/react', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const emoji = String(req.body?.emoji || '🔥').slice(0, 8);
    const rxn = store.reactToStory(String(req.params.id), uid, emoji);
    if (!rxn) {
      res.status(404).json({ error: 'Story not found.' });
      return;
    }
    res.status(201).json(rxn);
  });

  app.post('/api/highlights', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(48),
      coverUrl: z.string().max(600).default(''),
      storyIds: z.array(z.string().max(128)).max(30).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid highlight payload.' });
      return;
    }
    res.status(201).json(store.createHighlight(uid, parsed.data.title, parsed.data.coverUrl, parsed.data.storyIds));
  });

  app.delete('/api/highlights/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteHighlight(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  // ---------- Videos / Reels ----------
  app.post('/api/videos', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(140),
      summary: z.string().max(1000).default(''),
      videoUrl: z.string().max(1000),
      posterUrl: z.string().max(1000).default(''),
      durationSec: z.number().min(1).max(300).default(15),
      category: z.string().max(80).default('Founder Intro'),
      industry: z.string().max(80).default('Software & AI'),
      tags: z.array(z.string().max(40)).max(15).default([]),
      visibility: z.enum(['public', 'connections', 'private']).default('public'),
      captionText: z.string().max(1000).optional(),
      musicTrackId: z.enum(['none', 'midnight-pulse', 'skyline-lofi', 'horizon-drift', 'solar-warmth', 'focus-beats']).optional(),
      musicTitle: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reel payload.' });
      return;
    }
    res.status(201).json(store.createVideo(uid, parsed.data));
  });

  app.delete('/api/videos/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteVideo(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/videos/:id/like', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.toggleVideoLike(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/videos/:id/save', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.toggleVideoSave(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/videos/:id/view', (_req, res) => {
    res.json({ viewsCount: store.incrementVideoView(String(_req.params.id)) ?? 0 });
  });

  app.get('/api/videos/:id/comments', (req, res) => {
    res.json({ comments: store.getVideoComments(String(req.params.id)) });
  });

  app.post('/api/videos/:id/comments', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Comment text required.' });
      return;
    }
    const cmt = store.addVideoComment(String(req.params.id), uid, text);
    if (!cmt) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    res.status(201).json(cmt);
  });

  // ---------- 24h DM Notes, Collections, Close Friends, Safety & Notifications ----------
  app.post('/api/notes', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      text: z.string().min(1).max(100),
      musicTitle: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid note payload.' });
      return;
    }
    res.status(201).json(store.createDmNote(uid, parsed.data.text, parsed.data.musicTitle));
  });

  app.delete('/api/notes/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const ok = store.deleteDmNote(String(req.params.id), uid);
    if (!ok) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/collections', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ collections: store.getSavedCollections(uid) });
  });

  app.post('/api/collections/save', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      collectionId: z.string().max(128).nullable().optional(),
      collectionName: z.string().min(1).max(60),
      postId: z.string().min(1).max(128),
      coverUrl: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid collection payload.' });
      return;
    }
    res.status(201).json(
      store.savePostToCollection(
        uid,
        parsed.data.collectionId ?? null,
        parsed.data.collectionName,
        parsed.data.postId,
        parsed.data.coverUrl
      )
    );
  });

  app.post('/api/close-friends/:targetUid', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const currentlyClose = typeof req.body?.currentlyClose === 'boolean' ? req.body.currentlyClose : undefined;
    res.json({ closeFriendIds: store.toggleCloseFriend(uid, String(req.params.targetUid).slice(0, 128), currentlyClose) });
  });

  app.post('/api/safety/block/:targetUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ blockedIds: store.blockUser(uid, String(req.params.targetUid).slice(0, 128)) });
  });

  app.delete('/api/safety/block/:targetUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ blockedIds: store.unblockUser(uid, String(req.params.targetUid).slice(0, 128)) });
  });

  app.post('/api/safety/restrict/:targetUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ restrictedIds: store.restrictUser(uid, String(req.params.targetUid).slice(0, 128)) });
  });

  app.delete('/api/safety/restrict/:targetUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ restrictedIds: store.unrestrictUser(uid, String(req.params.targetUid).slice(0, 128)) });
  });

  app.put('/api/notifications/settings', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      likes: z.boolean(),
      comments: z.boolean(),
      follows: z.boolean(),
      mentions: z.boolean(),
      messages: z.boolean(),
      storyReplies: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification settings.' });
      return;
    }
    res.json(store.saveNotificationSettings(uid, parsed.data));
  });

  app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ ok: store.markNotificationRead(uid, String(req.params.id)) });
  });

  app.post('/api/notifications/read-all', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    store.markAllNotificationsRead(uid);
    res.json({ ok: true });
  });

  app.post('/api/verifications', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      fullName: z.string().min(2).max(100),
      affiliation: z.string().min(2).max(160),
      proofUrl: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification request.' });
      return;
    }
    res.status(201).json(store.submitVerification(uid, parsed.data));
  });

  // ---------- Follow & Hashtags ----------
  app.post('/api/follow/:targetUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json(store.followOrRequest(uid, String(req.params.targetUid).slice(0, 128)));
  });

  app.post('/api/follow-requests/:id/respond', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const decision = req.body?.decision === 'accepted' ? 'accepted' : 'declined';
    const out = store.respondToFollowRequest(String(req.params.id), uid, decision);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ ok: true, decision });
  });

  app.post('/api/hashtags/follow', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const tag = String(req.body?.tag || '');
    res.json({ followedHashtags: store.toggleFollowHashtag(uid, tag) });
  });

  // ---------- Messaging (Strict Participant Authorization) ----------
  app.get('/api/conversations', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ conversations: store.listConversations(uid) });
  });

  app.post('/api/conversations', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      type: z.enum(['direct', 'group']).default('direct'),
      title: z.string().max(100).default('Conversation'),
      memberUids: z.array(z.string().max(128)).min(1).max(30),
      memberNames: z.record(z.string(), z.string().max(80)).optional(),
      requestStatus: z.enum(['accepted', 'pending', 'declined']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid conversation payload.' });
      return;
    }
    res.status(201).json(store.createConversation(uid, parsed.data));
  });

  app.patch('/api/conversations/:id/status', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const status = req.body?.status === 'declined' ? 'declined' : 'accepted';
    const out = store.updateConversationRequestStatus(String(req.params.id), uid, status);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json(out.conversation);
  });

  app.get('/api/conversations/:id/receipts', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.getReadReceipts(String(req.params.id), uid);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ receipts: out.receipts || [] });
  });

  app.get('/api/conversations/:id/messages', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.getMessages(String(req.params.id), uid);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ messages: out.messages || [] });
  });

  app.post('/api/conversations/:id/messages', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      kind: z.enum(['text', 'project', 'invite', 'media', 'voice', 'story_reply', 'post_share']).default('text'),
      text: z.string().max(2000).default(''),
      attachmentTitle: z.string().max(120).optional(),
      attachmentRefId: z.string().max(128).optional(),
      mediaUrl: z.string().max(1000).optional(),
      mediaType: z.enum(['image', 'video', 'audio']).optional(),
      audioDurationSec: z.number().optional(),
      storyRefId: z.string().max(128).optional(),
      replyToId: z.string().max(128).optional(),
      replyToText: z.string().max(160).optional(),
      replyToSender: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid message payload.' });
      return;
    }
    const out = store.sendMessage(String(req.params.id), uid, parsed.data);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.status(201).json(out.message);
  });

  app.delete('/api/conversations/:id/messages/:msgId', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteMessage(String(req.params.id), String(req.params.msgId), uid);
    if (!out.ok) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/conversations/:id/messages/:msgId/react', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const reactions = store.reactToMessage(String(req.params.id), String(req.params.msgId), uid, String(req.body?.emoji || '👍'));
    if (!reactions) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    res.json({ reactions });
  });

  app.post('/api/conversations/:id/read', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    store.markConversationRead(String(req.params.id), uid);
    res.json({ ok: true });
  });

  // ---------- Connections, Mentorships, Projects, Collab Opportunities, Communities, Events ----------
  app.get('/api/connections', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ connections: store.listConnections(uid) });
  });

  app.post('/api/connections', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      recipientId: z.string().min(1).max(128),
      recipientName: z.string().max(80).default('Member'),
      note: z.string().max(500).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid connection request.' });
      return;
    }
    res.status(201).json(store.sendConnectionRequest(uid, parsed.data.recipientId, parsed.data.recipientName, parsed.data.note));
  });

  app.patch('/api/connections/:id', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const status = req.body?.status === 'accepted' ? 'accepted' : 'declined';
    const out = store.updateConnectionStatus(String(req.params.id), uid, status);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json(out.connection);
  });

  app.delete('/api/connections/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteConnection(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/mentorships', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ mentorships: store.listMentorships(uid) });
  });

  app.post('/api/mentorships', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      mentorId: z.string().min(1).max(128),
      mentorName: z.string().max(80).default('Mentor'),
      focus: z.string().min(2).max(140),
      note: z.string().max(600).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mentorship request.' });
      return;
    }
    res.status(201).json(store.requestMentorship(uid, parsed.data.mentorId, parsed.data.mentorName, parsed.data.focus, parsed.data.note));
  });

  app.patch('/api/mentorships/:id', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const status = req.body?.status === 'accepted' ? 'accepted' : 'declined';
    const out = store.updateMentorshipStatus(String(req.params.id), uid, status);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json(out.mentorship);
  });

  app.post('/api/projects', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(120),
      tagline: z.string().max(220).default(''),
      mission: z.string().min(3).max(1800),
      progress: z.string().max(1200).default(''),
      stage: z.enum(['Concept', 'Prototype', 'Beta', 'Launched', 'Scaling']).default('Concept'),
      industry: z.string().max(80).default('Software & AI'),
      neededSkills: z.array(z.string().max(50)).max(20).default([]),
      neededRoles: z.array(z.string().max(60)).max(15).default([]),
      bannerUrl: z.string().max(600).optional(),
      introVideoUrl: z.string().max(600).optional(),
      city: z.string().max(80).optional(),
      country: z.string().max(80).optional(),
      visibility: z.enum(['public', 'private']).default('public'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid project payload.' });
      return;
    }
    res.status(201).json(store.createProject(uid, parsed.data));
  });

  app.get('/api/projects/:id/updates', (req, res) => {
    res.json({ updates: store.getProjectUpdates(String(req.params.id)) });
  });

  app.post('/api/projects/:id/updates', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ title: z.string().min(1).max(140), body: z.string().min(1).max(2000) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload.' });
      return;
    }
    const out = store.postProjectUpdate(String(req.params.id), uid, parsed.data.title, parsed.data.body);
    if (out.error) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.status(201).json(out.update);
  });

  app.get('/api/projects/:id/interests', requireAuth, (req, res) => {
    res.json({ interests: store.getProjectInterests(String(req.params.id)) });
  });

  app.post('/api/projects/:id/interests', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Application message required.' });
      return;
    }
    const rec = store.expressProjectInterest(String(req.params.id), uid, message);
    if (!rec) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.status(201).json(rec);
  });

  app.patch('/api/projects/:id/interests/:applicantUid', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const status = req.body?.status === 'accepted' ? 'accepted' : 'declined';
    const out = store.updateProjectInterestStatus(String(req.params.id), uid, String(req.params.applicantUid), status);
    if (!out.ok) {
      res.status(out.code || 403).json({ error: out.error });
      return;
    }
    res.json({ ok: true, status });
  });

  app.post('/api/collab-opportunities', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      category: z
        .enum([
          'Co-Founder',
          'Business Partner',
          'Startup Teammate',
          'Investor & Mentor',
          'Collaborator',
          'Ambitious Friends',
          'Similar Goals',
        ])
        .default('Collaborator'),
      title: z.string().min(2).max(140),
      description: z.string().min(3).max(1400),
      skillsNeeded: z.array(z.string().max(50)).max(15).default([]),
      region: z.string().max(80).default('Global'),
      industry: z.string().max(80).default('Software & AI'),
      commitment: z.string().max(80).default('Flexible'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid opportunity payload.' });
      return;
    }
    res.status(201).json(store.createCollabOpportunity(uid, parsed.data));
  });

  app.post('/api/collab-opportunities/:id/respond', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const pitch = String(req.body?.pitch || '').trim();
    if (!pitch) {
      res.status(400).json({ error: 'Pitch message required.' });
      return;
    }
    const ok = store.respondToCollabOpportunity(String(req.params.id), uid, pitch);
    if (!ok) {
      res.status(404).json({ error: 'Opportunity not found.' });
      return;
    }
    res.status(201).json({ ok: true });
  });

  app.post('/api/communities', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      name: z.string().min(2).max(100),
      topic: z.string().max(80).default('General'),
      kind: z.enum(['Community', 'Discussion Room', 'Ambition Group']).default('Community'),
      description: z.string().min(3).max(800),
      visibility: z.enum(['public', 'private']).default('public'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid community payload.' });
      return;
    }
    res.status(201).json(store.createCommunity(uid, parsed.data));
  });

  app.post('/api/communities/:id/join', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.toggleCommunityMembership(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Community not found.' });
      return;
    }
    res.json(out);
  });

  app.get('/api/communities/:id/posts', (req, res) => {
    res.json({ posts: store.getCommunityPosts(String(req.params.id)) });
  });

  app.post('/api/communities/:id/posts', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const post = store.postCommunityMessage(String(req.params.id), uid, body);
    if (!post) {
      res.status(404).json({ error: 'Community not found.' });
      return;
    }
    res.status(201).json(post);
  });

  app.post('/api/events', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(2).max(140),
      description: z.string().min(3).max(1400),
      category: z.string().max(60).default('Meetup'),
      format: z.enum(['Online', 'In-Person', 'Hybrid']).default('Online'),
      location: z.string().max(120).default('Online Room'),
      dateIso: z.string().max(64),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event payload.' });
      return;
    }
    res.status(201).json(store.createEvent(uid, parsed.data));
  });

  app.post('/api/events/:id/rsvp', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.toggleEventRsvp(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json(out);
  });

  // ---------- Reports, Analytics, Searches, Account Export & Deletion ----------
  app.post('/api/reports', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      targetType: z.enum(['user', 'video', 'project', 'opportunity', 'message', 'community', 'post', 'story']),
      targetId: z.string().min(1).max(128),
      reason: z.string().min(2).max(120),
      details: z.string().max(1000).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report payload.' });
      return;
    }
    res.status(201).json(store.submitReport(uid, parsed.data));
  });

  app.get('/api/analytics/me', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json(store.getAnalytics(uid));
  });

  app.post('/api/searches/recent', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ recentSearches: store.addRecentSearch(uid, String(req.body?.query || '')) });
  });

  app.delete('/api/searches/recent', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    store.clearRecentSearches(uid);
    res.json({ recentSearches: [] });
  });

  app.get('/api/account/export', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.setHeader('Content-Disposition', 'attachment; filename="meridian-my-data.json"');
    res.json(store.exportUserData(uid));
  });

  app.delete('/api/account', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ deleted: true, ...store.deleteUserAccount(uid) });
  });

  // Server-side content moderation & spam detection
  app.post('/api/moderation/check', express.json({ limit: '64kb' }), (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`mod:${ip}`, 60, 60_000)) {
      res.status(429).json({ error: 'Too many moderation checks.' });
      return;
    }
    const schema = z.object({
      text: z.string().max(4000),
      context: z.enum(['post', 'comment', 'story', 'message', 'profile']).default('post'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid moderation payload.' });
      return;
    }
    const raw = parsed.data.text || '';
    const lower = raw.toLowerCase();
    const reasons: string[] = [];
    let score = 0;

    // Excessive links / phishing spam
    const urlMatches = raw.match(/https?:\/\/\S+/gi) || [];
    if (urlMatches.length >= 3) {
      reasons.push('Contains too many external links.');
      score += 45;
    }
    // Classic scam / spam phrases
    const spamPatterns: Array<[RegExp, string, number]> = [
      [/\b(free crypto|double your money|guaranteed profit|telegram @|whatsapp me now|dm for quick cash|wire transfer urgently|click here to claim prize)\b/i, 'Matches known scam or unsolicited spam phrasing.', 65],
      [/\b(seed phrase|private key|wallet drain|free airdrop claim)\b/i, 'Appears to request sensitive credentials or crypto scam links.', 80],
      [/\b(kill yourself|i will find you and hurt)\b/i, 'Contains threatening or harmful language.', 95],
      [/(.)\1{9,}/, 'Contains excessive repeated characters.', 30],
    ];
    for (const [regex, msg, weight] of spamPatterns) {
      if (regex.test(lower)) {
        reasons.push(msg);
        score += weight;
      }
    }
    // Excessive shouting / ALL CAPS for longer strings
    const letters = raw.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 28) {
      const upperCount = (raw.match(/[A-Z]/g) || []).length;
      if (upperCount / letters.length > 0.8) {
        reasons.push('Excessive uppercase text looks like spam.');
        score += 25;
      }
    }
    // Mention flood
    const mentions = raw.match(/@[a-zA-Z0-9_]+/g) || [];
    if (mentions.length > 10) {
      reasons.push('Too many @mentions in a single message.');
      score += 40;
    }

    const allowed = score < 60;
    res.json({ allowed, flagged: score >= 30, score: Math.min(100, score), reasons });
  });

  // Binary Video Upload (authenticated, MIME + size validated)
  app.post(
    '/api/videos/upload',
    requireAuth,
    express.raw({ type: ['video/mp4', 'video/webm', 'video/quicktime'], limit: '50mb' }),
    (req, res) => {
      const uid = (req as Request & { authUser?: { uid: string } }).authUser?.uid || 'anon';
      if (!checkRateLimit(`vid:${uid}`, 10, 60_000)) {
        res.status(429).json({ error: 'Upload rate limit exceeded. Please wait a minute.' });
        return;
      }
      const mime = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const ext = ALLOWED_VIDEO_TYPES[mime];
      if (!ext) {
        res.status(400).json({ error: 'Unsupported video format. Use MP4, WebM, or MOV.' });
        return;
      }
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length < 100) {
        res.status(400).json({ error: 'Video file appears empty.' });
        return;
      }
      const filename = `vid_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      const target = safeResolveUpload(filename);
      if (!target) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }
      fs.writeFileSync(target, body);
      res.status(201).json({ videoUrl: `/api/videos/${filename}` });
    }
  );

  app.get('/api/videos/:file', (req, res) => {
    const resolved = safeResolveUpload(req.params.file);
    if (!resolved) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    streamFileWithRange(req, res, resolved);
  });

  // Binary Chat Media Upload (image/video)
  app.post(
    '/api/media/upload',
    requireAuth,
    express.raw({
      type: [
        'image/jpeg',
        'image/png',
        'image/webp',
        'video/mp4',
        'video/webm',
        'video/quicktime',
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/mpeg',
        'audio/wav',
        'audio/x-wav',
      ],
      limit: '25mb',
    }),
    (req, res) => {
      const uid = (req as Request & { authUser?: { uid: string } }).authUser?.uid || 'anon';
      if (!checkRateLimit(`media:${uid}`, 20, 60_000)) {
        res.status(429).json({ error: 'Media upload rate limit exceeded. Please wait.' });
        return;
      }
      const mime = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const spec = ALLOWED_MEDIA_TYPES[mime];
      if (!spec) {
        res.status(400).json({ error: 'Unsupported media format.' });
        return;
      }
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length < 64) {
        res.status(400).json({ error: 'File appears empty.' });
        return;
      }
      const filename = `med_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${spec.ext}`;
      const target = safeResolveUpload(filename);
      if (!target) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }
      fs.writeFileSync(target, body);
      res.status(201).json({ mediaUrl: `/api/media/${filename}`, mediaType: spec.mediaType });
    }
  );

  app.get('/api/media/:file', (req, res) => {
    const resolved = safeResolveUpload(req.params.file);
    if (!resolved) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    streamFileWithRange(req, res, resolved);
  });

  // JSON parsing for AI routes
  app.use('/api/ai', express.json({ limit: '1mb' }));

  app.post('/api/ai/recommend', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      userProfile: z.string().min(3).max(4000),
      candidates: z
        .array(
          z.object({
            uid: z.string().max(128),
            name: z.string().max(80),
            headline: z.string().max(160),
            ambitions: z.string().max(800),
            skills: z.array(z.string().max(60)).max(20),
            industry: z.string().max(80),
            region: z.string().max(80),
          })
        )
        .min(1)
        .max(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid matching request.' });
      return;
    }
    try {
      const recommendations = await generateMatchRecommendations(parsed.data);
      res.json({ recommendations });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AI matching failed.' });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      message: z.string().min(1).max(2000),
      history: z
        .array(z.object({ role: z.string().max(20), text: z.string().max(2000) }))
        .max(12)
        .default([]),
      userContext: z.string().max(2000).default(''),
      directorySummary: z.string().max(5000).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assistant request.' });
      return;
    }
    try {
      const reply = await runNetworkingAssistant(parsed.data);
      res.json({ reply });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Assistant request failed.' });
    }
  });

  app.post('/api/ai/improve-intro', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      name: z.string().max(80).default('Builder'),
      headline: z.string().max(160).default(''),
      ambitions: z.string().max(800).default(''),
      skills: z.array(z.string().max(60)).max(20).default([]),
      draft: z.string().min(3).max(1200),
      targetLengthSec: z.number().min(15).max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid script request.' });
      return;
    }
    try {
      const result = await improveIntroScript(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Script improvement failed.' });
    }
  });

  app.post('/api/ai/summarize-project', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      title: z.string().min(1).max(140),
      mission: z.string().max(1400).default(''),
      progress: z.string().max(800).default(''),
      neededRoles: z.array(z.string().max(80)).max(15).default([]),
      neededSkills: z.array(z.string().max(60)).max(15).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid project summary request.' });
      return;
    }
    try {
      const result = await summarizeProject(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Project summary failed.' });
    }
  });

  app.post('/api/ai/draft-message', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      senderSummary: z.string().max(1000).default(''),
      recipientSummary: z.string().max(1000).default(''),
      goal: z.string().max(400).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid draft request.' });
      return;
    }
    try {
      const draft = await draftOutreachMessage(parsed.data);
      res.json({ draft });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Draft generation failed.' });
    }
  });

  // Phase 8 AI Creator Toolkit endpoints
  app.post('/api/ai/creator-caption', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      topic: z.string().min(2).max(400),
      tone: z.string().max(60).default('Thoughtful & direct'),
      audience: z.string().max(120).default('Founders, creators, and builders'),
      draftCaption: z.string().max(1200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid caption request.' });
      return;
    }
    try {
      res.json(await generateCreatorCaptions(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Caption generation failed.' });
    }
  });

  app.post('/api/ai/content-ideas', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      niche: z.string().min(2).max(200),
      goal: z.string().min(2).max(240),
      formats: z.array(z.string().max(40)).max(6).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid content ideas request.' });
      return;
    }
    try {
      res.json(await generateContentIdeas(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Content ideas generation failed.' });
    }
  });

  app.post('/api/ai/translate', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      text: z.string().min(1).max(2000),
      targetLanguage: z.string().min(2).max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid translation request.' });
      return;
    }
    try {
      res.json(await translateCaption(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Translation failed.' });
    }
  });

  app.post('/api/ai/alt-text', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      context: z.string().max(400).default(''),
      imageBase64: z.string().max(800_000).optional(),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.context && !parsed.data.imageBase64)) {
      res.status(400).json({ error: 'Provide an image or short context description.' });
      return;
    }
    try {
      res.json(await generateAltText(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Alt text generation failed.' });
    }
  });

  app.post('/api/ai/engagement-analysis', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`ai:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      metricsSummary: z.string().min(2).max(1200),
      topPosts: z
        .array(
          z.object({
            caption: z.string().max(240),
            kind: z.string().max(40),
            likes: z.number(),
            comments: z.number(),
            saves: z.number(),
            shares: z.number(),
          })
        )
        .max(15)
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid engagement analysis request.' });
      return;
    }
    try {
      res.json(await analyzeEngagement(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Engagement analysis failed.' });
    }
  });

  // ---------- 12-Agent Meridian AI Brain ----------
  app.get('/api/ai/agents', (_req, res) => {
    const agents = Object.entries(AI_AGENT_DEFINITIONS).map(([id, def]) => ({
      id,
      name: def.name,
      focus: def.focus,
      deliverableLabel: def.deliverableLabel,
    }));
    res.json({ agents });
  });

  app.post('/api/ai/agent', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`agent:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many AI agent requests. Please wait a moment.' });
      return;
    }
    const schema = z.object({
      agentId: z.string().min(2).max(40),
      prompt: z.string().min(2).max(3000),
      userContext: z.string().max(2000).optional(),
      includeMemory: z.boolean().optional(),
      history: z.array(z.object({ role: z.string(), text: z.string().max(1500) })).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI agent request.' });
      return;
    }
    const authUser = await optionalAuth(req);
    const memories =
      parsed.data.includeMemory !== false && authUser
        ? store.listAiMemories(authUser.uid).map((m) => ({
            category: m.category,
            title: m.title,
            content: m.content,
          }))
        : [];
    try {
      const result = await runSpecializedAgent({
        agentId: parsed.data.agentId,
        prompt: parsed.data.prompt,
        userContext: parsed.data.userContext,
        memories,
        history: parsed.data.history,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AI agent failed.' });
    }
  });

  app.post('/api/ai/startup-builder', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`sbuilder:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many Startup Builder requests.' });
      return;
    }
    const schema = z.object({
      title: z.string().min(1).max(120),
      ideaDescription: z.string().min(5).max(2000),
      focusField: z
        .enum([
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
        ])
        .optional(),
      currentDraft: z.record(z.string(), z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Startup Builder payload.' });
      return;
    }
    try {
      res.json(await generateStartupBlueprint(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Startup Builder AI failed.' });
    }
  });

  app.post('/api/ai/workspace-tasks', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`wstasks:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many task generation requests.' });
      return;
    }
    const schema = z.object({
      workspaceName: z.string().min(1).max(100),
      goal: z.string().min(4).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workspace task prompt.' });
      return;
    }
    try {
      res.json({ tasks: await generateWorkspaceTasksWithAi(parsed.data) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AI task generation failed.' });
    }
  });

  app.post('/api/ai/moderate', requireAdmin, apiJson, async (req, res) => {
    const schema = z.object({
      contentType: z.string().min(1).max(40),
      text: z.string().min(1).max(4000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid moderation payload.' });
      return;
    }
    try {
      res.json(await moderateContentWithAi(parsed.data));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AI moderation unavailable.' });
    }
  });

  // ---------- AI Context Memory ----------
  app.get('/api/ai/memory', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ items: store.listAiMemories(uid) });
  });

  app.post('/api/ai/memory', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      category: z.enum(['preference', 'project', 'goal', 'strategy', 'decision', 'note']),
      title: z.string().min(1).max(100),
      content: z.string().min(1).max(1200),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid memory entry.' });
      return;
    }
    res.status(201).json(store.addAiMemory(uid, parsed.data));
  });

  app.patch('/api/ai/memory/:id', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      category: z.enum(['preference', 'project', 'goal', 'strategy', 'decision', 'note']).optional(),
      title: z.string().min(1).max(100).optional(),
      content: z.string().min(1).max(1200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid memory update.' });
      return;
    }
    const updated = store.updateAiMemory(uid, String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Memory item not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/ai/memory/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const ok = store.deleteAiMemory(uid, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Memory item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/ai/memory', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    store.clearAiMemories(uid);
    res.json({ ok: true });
  });

  // ---------- Saved AI Startup Builder Projects ----------
  app.get('/api/startup-builder/projects', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ projects: store.listStartupBuilderProjects(uid) });
  });

  app.post('/api/startup-builder/projects', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      id: z.string().optional(),
      title: z.string().min(1).max(120),
      ideaDescription: z.string().max(2000).default(''),
      problem: z.string().max(2000).optional(),
      targetAudience: z.string().max(2000).optional(),
      marketResearch: z.string().max(3000).optional(),
      competitorAnalysis: z.string().max(3000).optional(),
      businessModel: z.string().max(2000).optional(),
      productRoadmap: z.string().max(3000).optional(),
      branding: z.string().max(2000).optional(),
      websitePlan: z.string().max(2000).optional(),
      technicalRequirements: z.string().max(3000).optional(),
      launchStrategy: z.string().max(2000).optional(),
      marketingPlan: z.string().max(2000).optional(),
      currentStep: z.number().int().min(1).max(13).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid startup blueprint.' });
      return;
    }
    res.json(store.saveStartupBuilderProject(uid, parsed.data));
  });

  app.delete('/api/startup-builder/projects/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const ok = store.deleteStartupBuilderProject(uid, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------- Meridian Workspaces ----------
  app.get('/api/workspaces', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ workspaces: store.listWorkspaces(uid) });
  });

  app.post('/api/workspaces', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      name: z.string().min(1).max(100),
      description: z.string().max(600).default(''),
      industry: z.string().max(80).default('Software & AI'),
      memberIds: z.array(z.string()).max(40).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }
    res.status(201).json(store.createWorkspace(uid, parsed.data));
  });

  app.delete('/api/workspaces/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteWorkspace(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/workspaces/:id/tasks', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(140),
      description: z.string().max(800).optional(),
      priority: z.enum(['low', 'medium', 'high']).optional(),
      status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
      dueDate: z.string().max(20).optional(),
      assigneeName: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task payload.' });
      return;
    }
    const out = store.addWorkspaceTask(String(req.params.id), uid, parsed.data);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.status(201).json(out.task);
  });

  app.patch('/api/workspaces/:id/tasks/:taskId', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(140).optional(),
      description: z.string().max(800).optional(),
      priority: z.enum(['low', 'medium', 'high']).optional(),
      status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
      dueDate: z.string().max(20).optional(),
      assigneeName: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task update.' });
      return;
    }
    const out = store.updateWorkspaceTask(String(req.params.id), String(req.params.taskId), uid, parsed.data);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json(out.task);
  });

  app.delete('/api/workspaces/:id/tasks/:taskId', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteWorkspaceTask(String(req.params.id), String(req.params.taskId), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/workspaces/:id/docs', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(120),
      content: z.string().min(1).max(12000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document payload.' });
      return;
    }
    const out = store.addWorkspaceDoc(String(req.params.id), uid, parsed.data);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.status(201).json(out.doc);
  });

  app.patch('/api/workspaces/:id/docs/:docId', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(120).optional(),
      content: z.string().min(1).max(12000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document update.' });
      return;
    }
    const out = store.updateWorkspaceDoc(String(req.params.id), String(req.params.docId), uid, parsed.data);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json(out.doc);
  });

  app.delete('/api/workspaces/:id/docs/:docId', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteWorkspaceDoc(String(req.params.id), String(req.params.docId), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/workspaces/:id/members', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const identifier = String(req.body?.identifier || '').trim();
    if (!identifier) {
      res.status(400).json({ error: 'Member handle or UID required.' });
      return;
    }
    const out = store.addWorkspaceMember(String(req.params.id), uid, identifier);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ workspace: out.workspace, addedMember: out.addedMember });
  });

  app.delete('/api/workspaces/:id/members/:memberUid', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.removeWorkspaceMember(String(req.params.id), uid, String(req.params.memberUid));
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ workspace: out.workspace });
  });

  app.post('/api/workspaces/:id/discussions', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ body: z.string().min(1).max(1500) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Discussion message cannot be empty.' });
      return;
    }
    const out = store.addWorkspaceDiscussion(String(req.params.id), uid, parsed.data.body);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.status(201).json(out.discussion);
  });

  // ---------- Ventures Hub: Launches, Investors, Opportunities, Marketplace, Learning ----------
  app.get('/api/launches', (_req, res) => res.json({ launches: store.listProductLaunches() }));

  app.post('/api/launches', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(120),
      tagline: z.string().min(2).max(180),
      description: z.string().min(5).max(2000),
      category: z.enum(['SaaS', 'Mobile App', 'Website', 'Digital Tool', 'AI Product', 'Creative Project']),
      demoUrl: z.string().max(400).optional(),
      stage: z.enum(['Concept', 'Prototype', 'Beta', 'Launched', 'Scaling']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid launch payload.' });
      return;
    }
    res.status(201).json(store.createProductLaunch(uid, parsed.data));
  });

  app.post('/api/launches/:id/upvote', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.toggleLaunchUpvote(String(req.params.id), uid);
    if (!out) {
      res.status(404).json({ error: 'Launch not found.' });
      return;
    }
    res.json(out);
  });

  app.post('/api/launches/:id/feedback', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ rating: z.number().min(1).max(5), comment: z.string().min(2).max(600) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid feedback.' });
      return;
    }
    const out = store.addLaunchFeedback(String(req.params.id), uid, parsed.data.rating, parsed.data.comment);
    if (!out) {
      res.status(404).json({ error: 'Launch not found.' });
      return;
    }
    res.json(out);
  });

  app.delete('/api/launches/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteProductLaunch(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/investors', (_req, res) => res.json({ investors: store.listInvestorProfiles() }));

  app.post('/api/investors', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      name: z.string().min(1).max(100),
      firm: z.string().min(1).max(120),
      role: z.string().min(1).max(80),
      stages: z.array(z.string().max(40)).max(8).default([]),
      sectors: z.array(z.string().max(40)).max(10).default([]),
      checkSize: z.string().min(1).max(60),
      regions: z.array(z.string().max(40)).max(8).default([]),
      thesis: z.string().min(5).max(1200),
      portfolio: z.array(z.string().max(80)).max(15).optional(),
      websiteUrl: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investor profile payload.' });
      return;
    }
    res.status(201).json(store.createInvestorProfile(uid, parsed.data));
  });

  app.delete('/api/investors/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteInvestorProfile(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/opportunities', (_req, res) => res.json({ opportunities: store.listOpportunityListings() }));

  app.post('/api/opportunities', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(1).max(140),
      organization: z.string().min(1).max(120),
      type: z.enum([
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
      ]),
      deadlineIso: z.string().max(32).default(''),
      location: z.string().max(100).default('Remote'),
      region: z.string().max(80).default('Global'),
      eligibility: z.string().max(300).default('Open to builders worldwide'),
      summary: z.string().min(5).max(1200),
      sourceUrl: z.string().max(400).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid opportunity payload.' });
      return;
    }
    res.status(201).json(store.createOpportunityListing(uid, parsed.data));
  });

  app.delete('/api/opportunities/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteOpportunityListing(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/marketplace/services', (_req, res) => res.json({ services: store.listMarketplaceServices() }));

  app.post('/api/marketplace/services', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(2).max(120),
      category: z.enum([
        'Software Development',
        'Graphic Design',
        'Marketing',
        'Business Consulting',
        'Video Editing',
        'Web Development',
        'Digital Products',
        'Startup Services',
      ]),
      description: z.string().min(5).max(1500),
      priceUsd: z.number().min(0).max(1_000_000),
      deliveryDays: z.number().int().min(1).max(365),
      portfolioUrl: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid service listing.' });
      return;
    }
    res.status(201).json(store.createMarketplaceService(uid, parsed.data));
  });

  app.delete('/api/marketplace/services/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteMarketplaceService(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/marketplace/services/:id/reviews', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ rating: z.number().min(1).max(5), comment: z.string().min(2).max(600) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review.' });
      return;
    }
    const svc = store.addMarketplaceReview(String(req.params.id), uid, parsed.data.rating, parsed.data.comment);
    if (!svc) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    res.json(svc);
  });

  app.get('/api/marketplace/orders', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json({ orders: store.listMarketplaceOrdersForUser(uid) });
  });

  app.post('/api/marketplace/orders', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ serviceId: z.string().min(1), brief: z.string().min(4).max(1200) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order request.' });
      return;
    }
    const out = store.createMarketplaceOrder(uid, parsed.data.serviceId, parsed.data.brief);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.status(201).json(out.order);
  });

  app.patch('/api/marketplace/orders/:id', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      status: z.enum(['requested', 'accepted', 'in_progress', 'delivered', 'completed', 'cancelled']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const out = store.updateMarketplaceOrderStatus(String(req.params.id), uid, parsed.data.status);
    if (out.error) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json(out.order);
  });

  app.get('/api/learning', (_req, res) => res.json({ resources: store.listLearningResources() }));

  app.post('/api/learning', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      title: z.string().min(2).max(140),
      category: z.enum(['Entrepreneurship', 'Technology', 'AI', 'Business', 'Design', 'Fundraising', 'Career']),
      format: z.enum(['Guide', 'Playbook', 'Workshop', 'Course', 'Case Study']),
      durationLabel: z.string().max(40).default('5 min read'),
      summary: z.string().min(5).max(400),
      content: z.string().min(10).max(6000),
      resourceUrl: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid learning resource.' });
      return;
    }
    res.status(201).json(store.createLearningResource(uid, parsed.data));
  });

  app.post('/api/learning/:id/bookmark', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const rec = store.toggleLearningBookmark(String(req.params.id), uid);
    if (!rec) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json(rec);
  });

  app.delete('/api/learning/:id', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const out = store.deleteLearningResource(String(req.params.id), uid);
    if (!out.ok) {
      res.status(out.code || 400).json({ error: out.error });
      return;
    }
    res.json({ deleted: true });
  });

  // ---------- Skill Endorsements ----------
  app.get('/api/endorsements/:targetUid', (req, res) => {
    res.json({ endorsements: store.getEndorsementsForUser(String(req.params.targetUid)) });
  });

  app.post('/api/endorsements/:targetUid', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({ skill: z.string().min(1).max(60) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid skill endorsement.' });
      return;
    }
    res.json(store.toggleSkillEndorsement(String(req.params.targetUid), uid, parsed.data.skill));
  });

  // ---------- Personalization & Localization Preferences ----------
  app.get('/api/preferences/me', requireAuth, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    res.json(store.getFeedPreferences(uid));
  });

  app.put('/api/preferences/me', requireAuth, apiJson, (req, res) => {
    const uid = (req as Request & { authUser?: { uid: string } }).authUser!.uid;
    const schema = z.object({
      topics: z.array(z.string().max(40)).max(20).default([]),
      preferredRoles: z.array(z.string().max(40)).max(12).default([]),
      language: z.enum(['en', 'es', 'fr', 'hi']).default('en'),
      timeZone: z.string().max(60).default('UTC'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preferences payload.' });
      return;
    }
    res.json(store.saveFeedPreferences(uid, parsed.data));
  });

  // ---------- Global Multi-Entity Search ----------
  app.get('/api/search', async (req, res) => {
    const authUser = await optionalAuth(req);
    const q = String(req.query.q || '').slice(0, 120);
    res.json(store.globalSearch(q, authUser?.uid));
  });

  // ---------- Admin Control Center (Strict Verified Admin Email Gate) ----------
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json(store.getAdminOverview());
  });

  app.patch('/api/admin/users/:uid/verify', requireAdmin, apiJson, (req, res) => {
    const authUser = (req as Request & { authUser?: { uid: string; email?: string } }).authUser!;
    const schema = z.object({ verified: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }
    const updated = store.adminSetUserVerified(
      authUser.uid,
      authUser.email || '',
      String(req.params.uid),
      parsed.data.verified
    );
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json(updated);
  });

  app.patch('/api/admin/investors/:id/verify', requireAdmin, apiJson, (req, res) => {
    const authUser = (req as Request & { authUser?: { uid: string; email?: string } }).authUser!;
    const schema = z.object({ verified: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }
    const updated = store.adminSetInvestorVerified(
      authUser.uid,
      authUser.email || '',
      String(req.params.id),
      parsed.data.verified
    );
    if (!updated) {
      res.status(404).json({ error: 'Investor profile not found.' });
      return;
    }
    res.json(updated);
  });

  app.patch('/api/admin/reports/:id', requireAdmin, apiJson, (req, res) => {
    const authUser = (req as Request & { authUser?: { uid: string; email?: string } }).authUser!;
    const schema = z.object({ status: z.enum(['open', 'reviewed', 'resolved']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const updated = store.adminUpdateReportStatus(
      authUser.uid,
      authUser.email || '',
      String(req.params.id),
      parsed.data.status
    );
    if (!updated) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/content/:type/:id', requireAdmin, (req, res) => {
    const authUser = (req as Request & { authUser?: { uid: string; email?: string } }).authUser!;
    const t = String(req.params.type);
    if (!['post', 'video', 'service', 'launch'].includes(t)) {
      res.status(400).json({ error: 'Invalid content type.' });
      return;
    }
    const ok = store.adminDeleteContent(
      authUser.uid,
      authUser.email || '',
      t as 'post' | 'video' | 'service' | 'launch',
      String(req.params.id)
    );
    if (!ok) {
      res.status(404).json({ error: 'Content not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Static / Vite setup
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Real-time WebSocket server for messaging, typing, presence, & WebRTC call signaling
  interface ClientMeta {
    uid: string;
    name: string;
    showOnline: boolean;
    rooms: Set<string>;
  }
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Map<WebSocket, ClientMeta>();

  function broadcastPresence() {
    const onlineIds = Array.from(
      new Set(
        Array.from(clients.values())
          .filter((c) => c.showOnline)
          .map((c) => c.uid)
      )
    );
    const payload = JSON.stringify({ type: 'presence:update', onlineUserIds: onlineIds });
    for (const [sock] of clients) {
      if (sock.readyState === WebSocket.OPEN) sock.send(payload);
    }
  }

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      try {
        const data = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (data.type === 'auth') {
          const verified = await verifyFirebaseIdToken(String(data.token || ''));
          if (!verified) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Invalid auth token' }));
            ws.close();
            return;
          }
          clients.set(ws, {
            uid: verified.uid,
            name: String(data.name || verified.name || 'Member').slice(0, 80),
            showOnline: data.showOnline !== false,
            rooms: new Set(),
          });
          ws.send(JSON.stringify({ type: 'auth:ok', uid: verified.uid }));
          broadcastPresence();
          return;
        }

        const meta = clients.get(ws);
        if (!meta) return;

        if (data.type === 'presence:set') {
          meta.showOnline = Boolean(data.showOnline);
          broadcastPresence();
        } else if (data.type === 'room:join' && typeof data.conversationId === 'string') {
          const convId = data.conversationId.slice(0, 128);
          if (!store.isConversationParticipant(convId, meta.uid)) {
            ws.send(JSON.stringify({ type: 'room:error', conversationId: convId, error: 'Access denied.' }));
            return;
          }
          meta.rooms.add(convId);
        } else if (data.type === 'room:leave' && typeof data.conversationId === 'string') {
          meta.rooms.delete(data.conversationId.slice(0, 128));
        } else if (data.type === 'chat:message' && typeof data.conversationId === 'string' && data.message) {
          const convId = data.conversationId.slice(0, 128);
          if (!store.isConversationParticipant(convId, meta.uid)) return;
          const rawMsg = typeof data.message === 'object' && data.message !== null ? (data.message as Record<string, unknown>) : {};
          const safeMsg = {
            ...rawMsg,
            senderId: meta.uid,
            senderName: meta.name,
            conversationId: convId,
          };
          const msg = JSON.stringify({
            type: 'chat:message',
            conversationId: convId,
            message: safeMsg,
          });
          for (const [sock, c] of clients) {
            if (
              sock !== ws &&
              sock.readyState === WebSocket.OPEN &&
              c.rooms.has(convId) &&
              store.isConversationParticipant(convId, c.uid)
            ) {
              sock.send(msg);
            }
          }
        } else if (data.type === 'chat:typing' && typeof data.conversationId === 'string') {
          const convId = data.conversationId.slice(0, 128);
          if (!store.isConversationParticipant(convId, meta.uid)) return;
          const msg = JSON.stringify({
            type: 'chat:typing',
            conversationId: convId,
            userId: meta.uid,
            name: meta.name,
            isTyping: Boolean(data.isTyping),
          });
          for (const [sock, c] of clients) {
            if (
              sock !== ws &&
              sock.readyState === WebSocket.OPEN &&
              c.rooms.has(convId) &&
              store.isConversationParticipant(convId, c.uid)
            ) {
              sock.send(msg);
            }
          }
        } else if (data.type === 'chat:read' && typeof data.conversationId === 'string') {
          const convId = data.conversationId.slice(0, 128);
          if (!store.isConversationParticipant(convId, meta.uid)) return;
          const msg = JSON.stringify({
            type: 'chat:read',
            conversationId: convId,
            userId: meta.uid,
            userName: meta.name,
            lastReadAtMs: Date.now(),
          });
          for (const [sock, c] of clients) {
            if (
              sock !== ws &&
              sock.readyState === WebSocket.OPEN &&
              c.rooms.has(convId) &&
              store.isConversationParticipant(convId, c.uid)
            ) {
              sock.send(msg);
            }
          }
        } else if (data.type === 'notif:push' && typeof data.recipientId === 'string' && data.notification) {
          const rawNotif =
            typeof data.notification === 'object' && data.notification !== null
              ? (data.notification as Record<string, unknown>)
              : {};
          const safeNotif = {
            ...rawNotif,
            senderId: meta.uid,
            senderName: meta.name,
            recipientId: data.recipientId,
          };
          const msg = JSON.stringify({
            type: 'notif:push',
            notification: safeNotif,
          });
          for (const [sock, c] of clients) {
            if (c.uid === data.recipientId && sock.readyState === WebSocket.OPEN) {
              sock.send(msg);
            }
          }
        } else if (
          typeof data.type === 'string' &&
          data.type.startsWith('call:') &&
          typeof data.targetUid === 'string'
        ) {
          const signal = JSON.stringify({
            ...data,
            fromUid: meta.uid,
            fromName: meta.name,
          });
          for (const [sock, c] of clients) {
            if (c.uid === data.targetUid && sock.readyState === WebSocket.OPEN) {
              sock.send(signal);
            }
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      broadcastPresence();
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
