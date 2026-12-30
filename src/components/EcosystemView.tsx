import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  Check,
  GraduationCap,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  AmbitionVideo,
  CommunityPostRecord,
  CommunityRecord,
  ConnectionRecord,
  MentorshipRecord,
  NetworkingEventRecord,
  ProfileAnalyticsRecord,
  ProjectShowcase,
  UserProfile,
} from '../shared/types';
import {
  createCommunity,
  createEvent,
  loadAnalytics,
  loadCommunityPosts,
  postCommunityMessage,
  requestMentorship,
  toggleCommunityMembership,
  toggleEventRsvp,
  updateMentorshipStatus,
} from '../lib/dataService';
import { Avatar } from './Media';

interface EcosystemViewProps {
  currentUser: UserProfile | null;
  profiles: UserProfile[];
  videos: AmbitionVideo[];
  projects: ProjectShowcase[];
  connections: ConnectionRecord[];
  communities: CommunityRecord[];
  events: NetworkingEventRecord[];
  mentorships: MentorshipRecord[];
  onCommunityCreated: (community: CommunityRecord) => void;
  onEventCreated: (event: NetworkingEventRecord) => void;
  onMentorshipCreated: (req: MentorshipRecord) => void;
  onMentorshipUpdated: (id: string, status: 'accepted' | 'declined') => void;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

type EcosystemTab = 'communities' | 'events' | 'mentorship' | 'dashboard';

export function EcosystemView({
  currentUser,
  profiles,
  videos,
  projects,
  connections,
  communities,
  events,
  mentorships,
  onCommunityCreated,
  onEventCreated,
  onMentorshipCreated,
  onMentorshipUpdated,
  onOpenProfile,
  onRequireAuth,
  onToast,
}: EcosystemViewProps) {
  const [tab, setTab] = useState<EcosystemTab>('communities');
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [rsvpIds, setRsvpIds] = useState<Set<string>>(new Set());

  // Community create & room modal
  const [showNewCommunity, setShowNewCommunity] = useState(false);
  const [commName, setCommName] = useState('');
  const [commTopic, setCommTopic] = useState('Software & AI');
  const [commKind, setCommKind] = useState<CommunityRecord['kind']>('Community');
  const [commDesc, setCommDesc] = useState('');
  const [creatingComm, setCreatingComm] = useState(false);

  const [activeCommunity, setActiveCommunity] = useState<CommunityRecord | null>(null);
  const [commPosts, setCommPosts] = useState<CommunityPostRecord[]>([]);
  const [postText, setPostText] = useState('');
  const [sendingPost, setSendingPost] = useState(false);

  // Event create modal
  const [showNewEvent, setShowNewEvent] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtCategory, setEvtCategory] = useState('Networking Meetup');
  const [evtFormat, setEvtFormat] = useState<NetworkingEventRecord['format']>('Online');
  const [evtLocation, setEvtLocation] = useState('Meridian Live Room');
  const [evtDate, setEvtDate] = useState(
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 16)
  );
  const [creatingEvt, setCreatingEvt] = useState(false);

  // Mentorship modal
  const [mentorTarget, setMentorTarget] = useState<UserProfile | null>(null);
  const [mentorFocus, setMentorFocus] = useState('');
  const [mentorNote, setMentorNote] = useState('');
  const [sendingMentor, setSendingMentor] = useState(false);

  // Analytics
  const [analytics, setAnalytics] = useState<ProfileAnalyticsRecord | null>(null);

  useEffect(() => {
    if (!currentUser || tab !== 'dashboard') return;
    loadAnalytics(currentUser.uid)
      .then(setAnalytics)
      .catch(() => setAnalytics(null));
  }, [currentUser, tab]);

  useEffect(() => {
    if (!activeCommunity) {
      setCommPosts([]);
      return;
    }
    if (activeCommunity.isCatalog) {
      setCommPosts([
        {
          id: 'cat-post-1',
          communityId: activeCommunity.id,
          authorId: activeCommunity.creatorId,
          authorName: activeCommunity.creatorName,
          body: `Welcome to ${activeCommunity.name}! Drop a 2-sentence intro sharing what you are shipping this month and the kind of partner you want to meet.`,
          createdAtMs: activeCommunity.createdAtMs,
        },
      ]);
      return;
    }
    loadCommunityPosts(activeCommunity.id)
      .then(setCommPosts)
      .catch(() => setCommPosts([]));
  }, [activeCommunity]);

  const mentors = useMemo(() => {
    return profiles.filter(
      (p) =>
        p.uid !== currentUser?.uid &&
        (p.verified ||
          p.lookingFor.some((l) => /mentor|advisor|investor/i.test(l)) ||
          p.experience.length > 0)
    );
  }, [profiles, currentUser]);

  const userVideosCount = currentUser
    ? videos.filter((v) => v.ownerId === currentUser.uid).length
    : 0;
  const userProjectsCount = currentUser
    ? projects.filter((p) => p.ownerId === currentUser.uid).length
    : 0;
  const acceptedConnectionsCount = connections.filter((c) => c.status === 'accepted').length;
  const totalLikesReceived = currentUser
    ? videos
        .filter((v) => v.ownerId === currentUser.uid)
        .reduce((acc, v) => acc + v.likesCount, 0)
    : 0;

  const badges = useMemo(
    () => [
      {
        title: 'Verified Builder',
        desc: 'Identity reviewed by Meridian moderation.',
        earned: Boolean(currentUser?.verified),
      },
      {
        title: 'Video Storyteller',
        desc: 'Published an introduction video to the discovery feed.',
        earned: userVideosCount > 0 || Boolean(currentUser?.introVideoUrl),
      },
      {
        title: 'Venture Creator',
        desc: 'Launched at least one public startup or project page.',
        earned: userProjectsCount > 0,
      },
      {
        title: 'Community Catalyst',
        desc: 'Joined or created an ambition community or meetup.',
        earned:
          joinedIds.size > 0 ||
          communities.some((c) => currentUser && c.creatorId === currentUser.uid),
      },
      {
        title: 'Connector',
        desc: 'Built 3+ accepted collaborations on Meridian.',
        earned: acceptedConnectionsCount >= 3,
      },
    ],
    [currentUser, userVideosCount, userProjectsCount, joinedIds.size, communities, acceptedConnectionsCount]
  );

  const handleToggleJoin = async (comm: CommunityRecord) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const already = joinedIds.has(comm.id);
    const next = new Set(joinedIds);
    if (already) next.delete(comm.id);
    else next.add(comm.id);
    setJoinedIds(next);

    if (!comm.isCatalog) {
      try {
        await toggleCommunityMembership(comm.id, currentUser, already);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Could not update membership.');
        return;
      }
    }
    onToast(already ? `Left ${comm.name}.` : `Joined ${comm.name}.`);
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setCreatingComm(true);
    try {
      const created = await createCommunity(currentUser, {
        name: commName.trim(),
        topic: commTopic.trim(),
        kind: commKind,
        description: commDesc.trim(),
        visibility: 'public',
      });
      onCommunityCreated(created);
      setJoinedIds((prev) => new Set([...prev, created.id]));
      setShowNewCommunity(false);
      setCommName('');
      setCommDesc('');
      onToast(`${created.kind} created and saved to Firestore.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create community.');
    } finally {
      setCreatingComm(false);
    }
  };

  const handlePostToCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommunity || !postText.trim()) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (activeCommunity.isCatalog) {
      onToast('Create your own community room to post live persistent messages.');
      return;
    }
    setSendingPost(true);
    try {
      const created = await postCommunityMessage(activeCommunity.id, currentUser, postText.trim());
      setCommPosts((prev) => [created, ...prev]);
      setPostText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post message.');
    } finally {
      setSendingPost(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setCreatingEvt(true);
    try {
      const created = await createEvent(currentUser, {
        title: evtTitle.trim(),
        description: evtDesc.trim(),
        category: evtCategory,
        format: evtFormat,
        location: evtLocation.trim(),
        dateIso: evtDate,
      });
      onEventCreated(created);
      setRsvpIds((prev) => new Set([...prev, created.id]));
      setShowNewEvent(false);
      setEvtTitle('');
      setEvtDesc('');
      onToast('Event published.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create event.');
    } finally {
      setCreatingEvt(false);
    }
  };

  const handleToggleRsvp = async (evt: NetworkingEventRecord) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const already = rsvpIds.has(evt.id);
    const next = new Set(rsvpIds);
    if (already) next.delete(evt.id);
    else next.add(evt.id);
    setRsvpIds(next);

    if (!evt.isCatalog) {
      try {
        await toggleEventRsvp(evt.id, currentUser, already);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Could not update RSVP.');
        return;
      }
    }
    onToast(already ? 'RSVP canceled.' : `RSVP confirmed for ${evt.title}.`);
  };

  const handleSendMentorship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorTarget || !currentUser) {
      onRequireAuth();
      return;
    }
    if (mentorTarget.isCatalog) {
      onToast('Mentorship request previewed for starter mentor profile.');
      setMentorTarget(null);
      setMentorFocus('');
      setMentorNote('');
      return;
    }
    setSendingMentor(true);
    try {
      const req = await requestMentorship(
        currentUser,
        { uid: mentorTarget.uid, name: mentorTarget.name },
        mentorFocus,
        mentorNote
      );
      onMentorshipCreated(req);
      setMentorTarget(null);
      setMentorFocus('');
      setMentorNote('');
      onToast(`Mentorship request sent to ${mentorTarget.name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setSendingMentor(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Header Banner */}
      <div className="surface-sky-card rounded-2xl p-6 lg:p-7 bg-gradient-to-br from-white via-white to-sky-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="font-display font-semibold text-2xl lg:text-3xl text-[#0f2744] tracking-tight">
            Ecosystem &amp; Growth
          </h2>
          <p className="text-sm text-[#4b6584] max-w-2xl">
            Join ambition communities and discussion rooms, RSVP to global founder meetups, request mentorship, and track your networking momentum.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'communities' && (
            <button
              type="button"
              onClick={() => {
                if (!currentUser) onRequireAuth();
                else setShowNewCommunity(true);
              }}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> New Community
            </button>
          )}
          {tab === 'events' && (
            <button
              type="button"
              onClick={() => {
                if (!currentUser) onRequireAuth();
                else setShowNewEvent(true);
              }}
              className="btn-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Host Meetup
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-xl w-fit overflow-x-auto max-w-full">
        {([
          ['communities', 'Communities', Users],
          ['events', 'Events & Meetups', CalendarDays],
          ['mentorship', 'Mentorship', GraduationCap],
          ['dashboard', 'Analytics & Badges', BarChart3],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === id ? 'bg-white text-sky-700 shadow-sm' : 'text-[#4b6584] hover:text-[#0f2744]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Communities Tab */}
      {tab === 'communities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {communities.map((comm) => {
            const joined = joinedIds.has(comm.id);
            return (
              <article
                key={comm.id}
                className="surface-sky-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-sky-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-sky-600">
                    {comm.kind} · {comm.topic}
                  </p>
                  <h3 className="font-display font-semibold text-base text-[#0f2744]">
                    {comm.name}
                  </h3>
                  <p className="text-xs text-[#4b6584] leading-relaxed">{comm.description}</p>
                  <p className="text-[11px] text-[#4b6584] tabular-nums">
                    Led by {comm.creatorName} · {comm.membersCount + (joined && !comm.isCatalog ? 0 : joined ? 1 : 0)} members
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-sky-100">
                  <button
                    type="button"
                    onClick={() => setActiveCommunity(comm)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Open Room
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleJoin(comm)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                      joined
                        ? 'bg-sky-100 text-sky-700 border border-sky-200'
                        : 'btn-sky'
                    }`}
                  >
                    {joined ? 'Joined' : 'Join'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Events Tab */}
      {tab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {events.map((evt) => {
            const going = rsvpIds.has(evt.id);
            return (
              <article
                key={evt.id}
                className="surface-sky-card rounded-2xl p-6 flex flex-col justify-between gap-4 hover:border-sky-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-sky-600">
                    {evt.format} · {evt.category}
                  </p>
                  <h3 className="font-display font-semibold text-lg text-[#0f2744]">
                    {evt.title}
                  </h3>
                  <p className="text-sm text-[#4b6584] leading-relaxed">{evt.description}</p>
                  <div className="text-xs text-[#334e68] space-y-1 pt-1">
                    <p className="flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-sky-500" />
                      {evt.dateIso ? new Date(evt.dateIso).toLocaleString() : 'Schedule TBA'}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-sky-500" />
                      {evt.location}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-sky-100">
                  <span className="text-xs text-[#4b6584] tabular-nums">
                    Hosted by {evt.hostName} · {evt.attendeesCount + (going && evt.isCatalog ? 1 : 0)} attending
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleRsvp(evt)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-medium ${
                      going ? 'bg-sky-100 text-sky-700 border border-sky-200' : 'btn-sky'
                    }`}
                  >
                    {going ? 'Going' : 'RSVP'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mentorship Tab */}
      {tab === 'mentorship' && (
        <div className="space-y-6">
          {mentorships.length > 0 && currentUser && (
            <div className="surface-sky-card rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#0f2744]">
                Your Mentorship Connections ({mentorships.length})
              </h3>
              <div className="divide-y divide-sky-100">
                {mentorships.map((m) => {
                  const isIncoming = m.mentorId === currentUser.uid && m.status === 'pending';
                  return (
                    <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-[#0f2744]">
                          {m.mentorId === currentUser.uid ? m.menteeName : m.mentorName} ·{' '}
                          <span className="text-xs font-normal text-sky-600">{m.status}</span>
                        </p>
                        <p className="text-xs text-[#4b6584]">
                          {m.focus || 'General mentorship'} {m.note ? `— ${m.note}` : ''}
                        </p>
                      </div>
                      {isIncoming && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMentorshipStatus(m.id, 'declined');
                              onMentorshipUpdated(m.id, 'declined');
                              onToast('Mentorship request declined.');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-xs text-[#4b6584]"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMentorshipStatus(m.id, 'accepted');
                              onMentorshipUpdated(m.id, 'accepted');
                              onToast('Mentorship accepted.');
                            }}
                            className="btn-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {mentors.map((mentor) => (
              <article
                key={mentor.uid}
                className="surface-sky-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(mentor.uid)}
                    className="flex items-center gap-3 text-left"
                  >
                    <Avatar src={mentor.avatarUrl} name={mentor.name} size="md" />
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-sm text-[#0f2744] truncate">
                        {mentor.name}
                      </p>
                      <p className="text-xs text-[#4b6584] line-clamp-1">{mentor.headline}</p>
                    </div>
                  </button>
                  <p className="text-xs text-[#334e68] leading-relaxed line-clamp-2">
                    {mentor.experience || mentor.bio}
                  </p>
                  <p className="text-[11px] text-sky-700">
                    Expertise: {mentor.skills.slice(0, 3).join(' · ')}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-sky-100">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(mentor.uid)}
                    className="text-xs font-medium text-[#4b6584] hover:text-sky-700"
                  >
                    View Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) onRequireAuth();
                      else setMentorTarget(mentor);
                    }}
                    className="btn-sky px-3.5 py-1.5 rounded-xl text-xs font-medium"
                  >
                    Request Mentorship
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Networking Dashboard & Analytics Tab */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          {!currentUser ? (
            <div className="surface-sky-card rounded-2xl p-8 text-center space-y-3">
              <p className="font-display font-semibold text-base text-[#0f2744]">
                Sign in to view your live networking analytics
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="btn-sky px-5 py-2.5 rounded-xl text-xs font-medium"
              >
                Sign in with Google
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Profile Views', value: analytics?.profileViews ?? 0, icon: BarChart3 },
                  { label: 'Connections', value: acceptedConnectionsCount, icon: Users },
                  { label: 'Intro Videos', value: userVideosCount, icon: Video },
                  { label: 'Video Likes', value: totalLikesReceived, icon: Award },
                ].map((stat) => (
                  <div key={stat.label} className="surface-sky-card rounded-2xl p-5 space-y-2">
                    <stat.icon className="w-4 h-4 text-sky-500" />
                    <p className="font-display font-bold text-2xl text-[#0f2744] tabular-nums">
                      {stat.value}
                    </p>
                    <p className="text-xs text-[#4b6584]">{stat.label}</p>
                  </div>
                ))}
              </div>

              <div className="surface-sky-card rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-sky-500" />
                  <h3 className="font-display font-semibold text-base text-[#0f2744]">
                    Achievement Badges
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {badges.map((b) => (
                    <div
                      key={b.title}
                      className={`p-4 rounded-xl border space-y-1 ${
                        b.earned
                          ? 'bg-sky-50 border-sky-300'
                          : 'bg-white border-sky-100 opacity-65'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#0f2744] flex items-center gap-1.5">
                        <Award
                          className={`w-4 h-4 ${b.earned ? 'text-sky-500' : 'text-slate-300'}`}
                        />
                        {b.title}
                      </p>
                      <p className="text-xs text-[#4b6584]">{b.desc}</p>
                      <p className="text-[11px] font-medium text-sky-700 pt-1">
                        {b.earned ? 'Earned' : 'In progress'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Community Discussion Modal */}
      {activeCommunity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-sky-100 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-sky-600">{activeCommunity.kind}</p>
                <h3 className="font-display font-semibold text-base text-[#0f2744]">
                  {activeCommunity.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close discussion"
                onClick={() => setActiveCommunity(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#f8fcff]">
              {commPosts.length === 0 ? (
                <p className="text-xs text-[#4b6584] text-center py-8">
                  Start the first discussion in this room.
                </p>
              ) : (
                commPosts.map((post) => (
                  <div key={post.id} className="p-3.5 rounded-xl bg-white border border-sky-100 space-y-1">
                    <p className="text-xs font-semibold text-[#0f2744]">{post.authorName}</p>
                    <p className="text-xs text-[#334e68] leading-relaxed">{post.body}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => void handlePostToCommunity(e)}
              className="p-4 border-t border-sky-100 bg-white flex items-center gap-2"
            >
              <input
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="Share a thought, question, or milestone…"
                maxLength={1000}
                className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
              <button
                type="submit"
                disabled={sendingPost || !postText.trim()}
                className="btn-sky px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Post
              </button>
            </form>
          </div>
        </div>
      )}

      {/* New Community Modal */}
      {showNewCommunity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Create community room
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCommunity(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateCommunity(e)} className="space-y-3">
              <input
                required
                minLength={3}
                maxLength={100}
                value={commName}
                onChange={(e) => setCommName(e.target.value)}
                placeholder="Community or group name"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={commKind}
                  onChange={(e) => setCommKind(e.target.value as CommunityRecord['kind'])}
                  className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
                >
                  <option value="Community">Community</option>
                  <option value="Discussion Room">Discussion Room</option>
                  <option value="Ambition Group">Ambition Group</option>
                </select>
                <input
                  value={commTopic}
                  onChange={(e) => setCommTopic(e.target.value)}
                  placeholder="Topic"
                  className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
                />
              </div>
              <textarea
                required
                rows={3}
                maxLength={600}
                value={commDesc}
                onChange={(e) => setCommDesc(e.target.value)}
                placeholder="Who should join and what will you build or discuss together?"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCommunity(false)}
                  className="px-4 py-2 text-xs text-[#4b6584]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingComm}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
                >
                  {creatingComm ? 'Creating…' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Event Modal */}
      {showNewEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Host a networking event
              </h3>
              <button
                type="button"
                onClick={() => setShowNewEvent(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateEvent(e)} className="space-y-3">
              <input
                required
                minLength={3}
                maxLength={120}
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Event title"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <textarea
                required
                rows={2}
                maxLength={600}
                value={evtDesc}
                onChange={(e) => setEvtDesc(e.target.value)}
                placeholder="Brief agenda and who should attend"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={evtFormat}
                  onChange={(e) => setEvtFormat(e.target.value as NetworkingEventRecord['format'])}
                  className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
                >
                  <option value="Online">Online</option>
                  <option value="In-Person">In-Person</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
                <input
                  value={evtCategory}
                  onChange={(e) => setEvtCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
                />
              </div>
              <input
                required
                value={evtLocation}
                onChange={(e) => setEvtLocation(e.target.value)}
                placeholder="Location or live room details"
                className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <input
                required
                type="datetime-local"
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewEvent(false)}
                  className="px-4 py-2 text-xs text-[#4b6584]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingEvt}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
                >
                  {creatingEvt ? 'Publishing…' : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Mentorship Modal */}
      {mentorTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-sky-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display font-semibold text-base text-[#0f2744]">
                  Request mentorship from {mentorTarget.name}
                </h3>
                <p className="text-xs text-[#4b6584]">{mentorTarget.headline}</p>
              </div>
              <button
                type="button"
                onClick={() => setMentorTarget(null)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSendMentorship(e)} className="space-y-3">
              <input
                required
                maxLength={160}
                value={mentorFocus}
                onChange={(e) => setMentorFocus(e.target.value)}
                placeholder="Focus area (e.g., GTM strategy, hardware pilot pricing)"
                className="w-full px-3 py-2 text-xs rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <textarea
                required
                rows={3}
                maxLength={500}
                value={mentorNote}
                onChange={(e) => setMentorNote(e.target.value)}
                placeholder="Share brief context on your venture and what you would love feedback on."
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMentorTarget(null)}
                  className="px-4 py-2 text-xs text-[#4b6584]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingMentor}
                  className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
                >
                  {sendingMentor ? 'Sending…' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
