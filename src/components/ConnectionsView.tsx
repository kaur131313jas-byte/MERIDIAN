import { Check, MessageSquare, Phone, Trash2, Users, Video, X } from 'lucide-react';
import type { ConnectionRecord, UserProfile } from '../shared/types';
import { Avatar } from './Media';

interface ConnectionsViewProps {
  currentUser: UserProfile | null;
  profiles: UserProfile[];
  connections: ConnectionRecord[];
  onAccept: (connId: string) => void;
  onDecline: (connId: string) => void;
  onRemove: (connId: string) => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (target: UserProfile) => void;
  onStartCall: (target: UserProfile, mode: 'audio' | 'video') => void;
  onRequireAuth: () => void;
}

export function ConnectionsView({
  currentUser,
  profiles,
  connections,
  onAccept,
  onDecline,
  onRemove,
  onOpenProfile,
  onStartChat,
  onStartCall,
  onRequireAuth,
}: ConnectionsViewProps) {
  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 p-8 lg:p-10 flex flex-col justify-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-500">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="font-display font-semibold text-2xl text-[#0f2744]">
              Your professional circle
            </h2>
            <p className="text-sm text-[#4b6584] leading-relaxed">
              Sign in to send connection invitations, accept collaborators, and manage your builder network.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="btn-sky px-5 py-2.5 rounded-xl text-sm font-medium w-fit"
            >
              Sign in to continue
            </button>
          </div>
          <div className="md:col-span-6 relative min-h-[220px]">
            <img
              src="/src/assets/images/community_networking_hero_1798276039652.jpg"
              alt="Entrepreneurs and founders building meaningful connections"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover md:absolute md:inset-0"
            />
          </div>
        </div>
      </div>
    );
  }

  const incoming = connections.filter((c) => c.recipientId === currentUser.uid && c.status === 'pending');
  const sent = connections.filter((c) => c.senderId === currentUser.uid && c.status === 'pending');
  const accepted = connections.filter((c) => c.status === 'accepted');

  const findPeer = (conn: ConnectionRecord): UserProfile => {
    const peerId = conn.senderId === currentUser.uid ? conn.recipientId : conn.senderId;
    const peerName = conn.senderId === currentUser.uid ? conn.recipientName : conn.senderName;
    return (
      profiles.find((p) => p.uid === peerId) || {
        uid: peerId,
        name: peerName || 'Member',
        handle: peerId.slice(0, 10),
        headline: 'Meridian Member',
        avatarUrl: '',
        introVideoUrl: '',
        introPosterUrl: '',
        introDurationSec: 0,
        bio: '',
        ambitions: '',
        vision: '',
        skills: [],
        interests: [],
        lookingFor: [],
        education: '',
        experience: '',
        currentProject: '',
        industry: '',
        category: '',
        city: '',
        country: '',
        region: 'Global',
        socialLinkedin: '',
        socialGithub: '',
        socialWebsite: '',
        isPrivate: false,
        socialVisibility: 'everyone',
        messagePrivacy: 'everyone',
        verified: false,
      }
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      <div className="border-b border-sky-200/70 pb-4">
        <h2 className="font-display font-semibold text-2xl text-[#0f2744] tracking-tight">
          Connections
        </h2>
        <p className="text-sm text-[#4b6584]">
          Meaningful relationships built around shared goals and real projects.
        </p>
      </div>

      {/* Incoming Requests */}
      <section className="surface-sky-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display font-semibold text-sm text-[#0f2744] tabular-nums">
          Pending requests ({incoming.length})
        </h3>
        {incoming.length === 0 ? (
          <p className="text-sm text-[#4b6584]">No pending invitations right now.</p>
        ) : (
          <div className="divide-y divide-sky-100">
            {incoming.map((conn) => {
              const peer = findPeer(conn);
              return (
                <div key={conn.id} className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <Avatar src={peer.avatarUrl} name={peer.name} size="md" tone={peer.accentTone} />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(peer.uid)}
                        className="font-display font-semibold text-sm text-[#0f2744] hover:text-sky-600 hover:underline"
                      >
                        {peer.name}
                      </button>
                      <p className="text-xs text-[#4b6584]">{peer.headline}</p>
                      {conn.note && (
                        <p className="text-xs text-[#334e68] mt-1.5 leading-relaxed bg-sky-50/70 border border-sky-100 rounded-lg px-3 py-2">
                          &ldquo;{conn.note}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAccept(conn.id)}
                      className="btn-sky inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-medium"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecline(conn.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Network */}
      <section className="surface-sky-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display font-semibold text-sm text-[#0f2744] tabular-nums">
          Connected builders ({accepted.length})
        </h3>
        {accepted.length === 0 ? (
          <p className="text-sm text-[#4b6584]">
            Accept requests or connect with founders from the People tab.
          </p>
        ) : (
          <div className="divide-y divide-sky-100">
            {accepted.map((conn) => {
              const peer = findPeer(conn);
              return (
                <div key={conn.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(peer.uid)}
                    className="flex items-center gap-3 text-left group"
                  >
                    <Avatar src={peer.avatarUrl} name={peer.name} size="sm" tone={peer.accentTone} />
                    <div>
                      <p className="text-sm font-semibold text-[#0f2744] group-hover:text-sky-600 transition-colors">
                        {peer.name}
                      </p>
                      <p className="text-xs text-[#4b6584]">{peer.headline || peer.city}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartChat(peer)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50/50 text-[#0f2744] text-xs font-medium hover:bg-sky-100 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-sky-500" />
                      Message
                    </button>
                    <button
                      type="button"
                      aria-label="Audio call"
                      onClick={() => onStartCall(peer, 'audio')}
                      className="p-2 rounded-lg border border-sky-200 bg-white text-sky-600 hover:bg-sky-50 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Video call"
                      onClick={() => onStartCall(peer, 'video')}
                      className="p-2 rounded-lg border border-sky-200 bg-white text-sky-600 hover:bg-sky-50 transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Remove connection"
                      onClick={() => onRemove(conn.id)}
                      className="p-2 rounded-lg text-[#4b6584] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sent */}
      {sent.length > 0 && (
        <section className="surface-sky-card rounded-2xl p-6 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] tabular-nums">
            Sent invitations ({sent.length})
          </h3>
          <div className="divide-y divide-sky-100">
            {sent.map((conn) => {
              const peer = findPeer(conn);
              return (
                <div key={conn.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#0f2744]">{peer.name}</p>
                    <p className="text-xs text-[#4b6584]">Awaiting response</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(conn.id)}
                    className="text-xs font-medium text-[#4b6584] hover:text-rose-600"
                  >
                    Withdraw
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
