export interface ModerationResult {
  allowed: boolean;
  flagged: boolean;
  score: number;
  reasons: string[];
}

export async function checkContentModeration(
  text: string,
  context: 'post' | 'comment' | 'story' | 'message' | 'profile' = 'post'
): Promise<ModerationResult> {
  const trimmed = (text || '').trim();
  if (!trimmed) return { allowed: true, flagged: false, score: 0, reasons: [] };
  try {
    const res = await fetch('/api/moderation/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: trimmed, context }),
    });
    if (!res.ok) {
      return { allowed: true, flagged: false, score: 0, reasons: [] };
    }
    return (await res.json()) as ModerationResult;
  } catch {
    return { allowed: true, flagged: false, score: 0, reasons: [] };
  }
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_]{2,32})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 20);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_]{2,40})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 15);
}

export function formatRelativeTime(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}
