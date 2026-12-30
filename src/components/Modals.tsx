import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { UserProfile } from '../shared/types';

interface ConnectModalProps {
  target: UserProfile | null;
  currentUser: UserProfile | null;
  onClose: () => void;
  onSubmit: (target: UserProfile, note: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export function ConnectModal({ target, currentUser, onClose, onSubmit, onToast }: ConnectModalProps) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);

  if (!target) return null;

  const handleAiDraft = async () => {
    setDrafting(true);
    try {
      const res = await fetch('/api/ai/draft-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderSummary: currentUser
            ? `${currentUser.name} (${currentUser.headline || 'Builder'}) — ${currentUser.ambitions}`
            : 'Ambitious builder on Meridian',
          recipientSummary: `${target.name} (${target.headline}) — ${target.ambitions}`,
          goal: `Start a thoughtful, authentic collaboration conversation with ${target.name}.`,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'AI drafter is unavailable right now.');
      }
      const data = (await res.json()) as { draft: string };
      setNote(data.draft || '');
      onToast('Personalized AI draft inserted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Drafter unavailable.');
    } finally {
      setDrafting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
      <div className="bg-white border border-[#d6ecfc] shadow-xl rounded-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-base text-[#0f2744]">
              Connect with {target.name}
            </h3>
            <p className="text-xs text-[#4b6584]">{target.headline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onSubmit(target, note.trim());
              setNote('');
              onClose();
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-[#334e68]">
                Personal note
              </label>
              <button
                type="button"
                disabled={drafting}
                onClick={() => void handleAiDraft()}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                {drafting ? 'Drafting…' : 'AI Draft'}
              </button>
            </div>
            <textarea
              rows={4}
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Explain why you want to connect and what you could build together."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] placeholder:text-[#4b6584]/70 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#4b6584] hover:text-[#0f2744]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-sky px-5 py-2 rounded-xl text-xs font-medium"
            >
              {busy ? 'Sending…' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ReportModalProps {
  target: { type: 'user' | 'video' | 'project' | 'opportunity' | 'message' | 'community' | 'post' | 'story'; id: string; label: string } | null;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => Promise<void>;
}

export function ReportModal({ target, onClose, onSubmit }: ReportModalProps) {
  const [reason, setReason] = useState('Spam or misleading content');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
      <div className="bg-white border border-[#d6ecfc] shadow-xl rounded-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display font-semibold text-base text-[#0f2744]">
              Report {target.label}
            </h3>
            <p className="text-xs text-[#4b6584]">Submitted privately for moderation review.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onSubmit(reason, details);
              setDetails('');
              onClose();
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-4"
        >
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          >
            <option>Spam or misleading content</option>
            <option>Harassment or unwanted solicitation</option>
            <option>Impersonation or fake identity</option>
            <option>Unsafe or inappropriate media</option>
          </select>
          <textarea
            rows={3}
            maxLength={800}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Optional details to help reviewers investigate."
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] placeholder:text-[#4b6584]/70 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#4b6584] hover:text-[#0f2744]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
            >
              {busy ? 'Submitting…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
