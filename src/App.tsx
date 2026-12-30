import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Briefcase,
  Compass,
  FolderKanban,
  Globe2,
  GraduationCap,
  Heart,
  Home,
  ImagePlus,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PlaySquare,
  PlusSquare,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type {
  AmbitionVideo,
  AppSection,
  ChatMessageRecord,
  CollaborationOpportunity,
  CommunityRecord,
  ConnectionRecord,
  ConversationRecord,
  DmNoteRecord,
  FeedPreferences,
  MentorshipRecord,
  NetworkingEventRecord,
  NotificationRecord,
  NotificationSettings,
  ProfileAnalyticsRecord,
  ProjectShowcase,
  ReadReceipt,
  SavedCollectionRecord,
  SocialPost,
  StoryHighlight,
  StoryRecord,
  UserProfile,
} from './shared/types';
import {
  auth,
  setWorkspaceAccessToken,
  signInWithGoogleWorkspace,
  testConnection,
} from './lib/firebase';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  blockUser,
  createConversation,
  createDmNote,
  createNotification,
  deleteConnection,
  deleteDmNote,
  fetchBootstrap,
  getOrCreateProfile,
  incrementPostShare,
  incrementProfileView,
  loadActiveNotes,
  loadActiveStories,
  loadAnalytics,
  loadBlockedIds,
  loadCloseFriendIds,
  loadCommunities,
  loadConnections,
  loadConversations,
  loadEvents,
  loadFollowerIds,
  loadFollowingIds,
  loadMentorships,
  loadMessages,
  loadNotificationSettings,
  loadNotifications,
  loadOpenOpportunities,
  loadPublicPosts,
  loadPublicProfiles,
  loadPublicProjects,
  loadPublicVideos,
  loadReadReceipts,
  loadRestrictedIds,
  loadSavedCollections,
  loadStoryHighlights,
  loadUserPostStates,
  markAllNotificationsRead,
  markConversationRead,
  markNotificationRead,
  reactToChatMessage,
  restrictUser,
  savePostToCollection,
  sendChatMessage,
  sendConnectionRequest,
  submitReport,
  toggleCloseFriend,
  toggleFollowUser,
  togglePostSave,
  toggleVideoLike,
  toggleVideoSave,
  unrestrictUser,
  updateConnectionStatus,
  updateConversationRequestStatus,
  voteOnStoryPoll,
} from './lib/dataService';
import { useRealtime, type CallSignalPayload } from './lib/useRealtime';
import { FeedView } from './components/FeedView';
import { ExploreView } from './components/ExploreView';
import { CreatorStudioView } from './components/CreatorStudioView';
import { VideoFeedView } from './components/VideoFeedView';
import { VideoRecorderModal } from './components/VideoRecorderModal';
import { PeopleDiscoveryView } from './components/PeopleDiscoveryView';
import { ProjectsView } from './components/ProjectsView';
import { EcosystemView } from './components/EcosystemView';
import { MessagesView } from './components/MessagesView';
import { ConnectionsView } from './components/ConnectionsView';
import { AssistantView } from './components/AssistantView';
import { ProfileView } from './components/ProfileView';
import { PrivacyView } from './components/PrivacyView';
import { ClassroomView } from './components/ClassroomView';
import { WorkspacesView } from './components/WorkspacesView';
import { VenturesHubView } from './components/VenturesHubView';
import { AdminView } from './components/AdminView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { CallOverlay } from './components/CallOverlay';
import { ConnectModal, ReportModal } from './components/Modals';
import { Avatar } from './components/Media';

const ADMIN_EMAIL = 'kaur131313jas@gmail.com';

const SECTION_LABELS: Record<AppSection, string> = {
  home: 'Home',
  explore: 'Explore',
  feed: 'Reels',
  messages: 'Direct',
  classroom: 'Classroom',
  profile: 'Profile',
  people: 'People & Founders',
  projects: 'Projects & Startups',
  ecosystem: 'Ecosystem',
  workspaces: 'Workspaces',
  ventures: 'Ventures Hub',
  connections: 'Connections',
  studio: 'Creator Studio',
  assistant: 'AI Brain & Builder',
  privacy: 'Privacy & Close Friends',
  admin: 'Admin Control Center',
};

export interface ShareDmTarget {
  kind: 'post' | 'video';
  id: string;
  title: string;
  imageUrl?: string;
  ownerHandle?: string;
}

export default function App() {
  const [section, setSection] = useState<AppSection>('home');
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exploreTag, setExploreTag] = useState('');
  const [toast, setToast] = useState('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('meridian_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Auth & user state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Content state
  const [catalogProfiles, setCatalogProfiles] = useState<UserProfile[]>([]);
  const [catalogVideos, setCatalogVideos] = useState<AmbitionVideo[]>([]);
  const [catalogProjects, setCatalogProjects] = useState<ProjectShowcase[]>([]);
  const [catalogOpps, setCatalogOpps] = useState<CollaborationOpportunity[]>([]);
  const [catalogCommunities, setCatalogCommunities] = useState<CommunityRecord[]>([]);
  const [catalogEvents, setCatalogEvents] = useState<NetworkingEventRecord[]>([]);
  const [catalogPosts, setCatalogPosts] = useState<SocialPost[]>([]);
  const [catalogStories, setCatalogStories] = useState<StoryRecord[]>([]);
  const [catalogHighlights, setCatalogHighlights] = useState<StoryHighlight[]>([]);
  const [catalogNotes, setCatalogNotes] = useState<DmNoteRecord[]>([]);

  const [dbProfiles, setDbProfiles] = useState<UserProfile[]>([]);
  const [dbVideos, setDbVideos] = useState<AmbitionVideo[]>([]);
  const [dbProjects, setDbProjects] = useState<ProjectShowcase[]>([]);
  const [dbOpps, setDbOpps] = useState<CollaborationOpportunity[]>([]);
  const [dbCommunities, setDbCommunities] = useState<CommunityRecord[]>([]);
  const [dbEvents, setDbEvents] = useState<NetworkingEventRecord[]>([]);
  const [dbPosts, setDbPosts] = useState<SocialPost[]>([]);
  const [dbStories, setDbStories] = useState<StoryRecord[]>([]);
  const [dbHighlights, setDbHighlights] = useState<StoryHighlight[]>([]);
  const [dbNotes, setDbNotes] = useState<DmNoteRecord[]>([]);
  const [mentorships, setMentorships] = useState<MentorshipRecord[]>([]);
  const [analytics, setAnalytics] = useState<ProfileAnalyticsRecord | null>(null);

  // Interaction state
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [repostedPostIds, setRepostedPostIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [savedCollections, setSavedCollections] = useState<SavedCollectionRecord[]>([]);
  const [closeFriendIds, setCloseFriendIds] = useState<string[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [restrictedIds, setRestrictedIds] = useState<string[]>([]);
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>({
    ...DEFAULT_NOTIFICATION_SETTINGS,
  });
  const [feedPreferences, setFeedPreferences] = useState<FeedPreferences>({
    topics: [],
    preferredRoles: [],
    language: 'en',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [readReceipts, setReadReceipts] = useState<ReadReceipt[]>([]);
  const [typingByConv, setTypingByConv] = useState<Record<string, Record<string, string>>>({});
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);

  // Instagram shell menus & modals
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [createPickerOpen, setCreatePickerOpen] = useState(false);
  const [createPostSignal, setCreatePostSignal] = useState(0);
  const [createStorySignal, setCreateStorySignal] = useState(0);
  const [composerDraftCaption, setComposerDraftCaption] = useState('');
  const [shareTarget, setShareTarget] = useState<ShareDmTarget | null>(null);
  const [shareNoteDraft, setShareNoteDraft] = useState('');
  const [shareSearch, setShareSearch] = useState('');
  const [sentShareIds, setSentShareIds] = useState<Set<string>>(new Set());
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [connectTarget, setConnectTarget] = useState<UserProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'user' | 'video' | 'project' | 'opportunity' | 'message' | 'community' | 'post' | 'story';
    id: string;
    label: string;
  } | null>(null);

  // WebRTC Call state
  const [callState, setCallState] = useState<{
    status: 'idle' | 'calling' | 'incoming' | 'connected';
    peerUid: string;
    peerName: string;
    mode: 'audio' | 'video';
    incomingOffer?: RTCSessionDescriptionInit;
  }>({ status: 'idle', peerUid: '', peerName: '', mode: 'video' });
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync Light (Sky Blue & White default) / Dark Mode preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('meridian_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  // Load starter discovery catalog & server store snapshot
  useEffect(() => {
    void testConnection();
    fetchBootstrap()
      .then((boot) => {
        if (boot) {
          setCatalogProfiles(boot.profiles.filter((p) => p.isCatalog));
          setDbProfiles(boot.profiles.filter((p) => !p.isCatalog));
          setCatalogVideos(boot.videos.filter((v) => v.isCatalog));
          setDbVideos(boot.videos.filter((v) => !v.isCatalog));
          setCatalogProjects(boot.projects.filter((p) => p.isCatalog));
          setDbProjects(boot.projects.filter((p) => !p.isCatalog));
          setCatalogOpps(boot.opportunities.filter((o) => o.isCatalog));
          setDbOpps(boot.opportunities.filter((o) => !o.isCatalog));
          setCatalogCommunities(boot.communities.filter((c) => c.isCatalog));
          setDbCommunities(boot.communities.filter((c) => !c.isCatalog));
          setCatalogEvents(boot.events.filter((e) => e.isCatalog));
          setDbEvents(boot.events.filter((e) => !e.isCatalog));
          setCatalogPosts(boot.posts.filter((p) => p.isCatalog));
          setDbPosts(boot.posts.filter((p) => !p.isCatalog));
          setCatalogStories(boot.stories.filter((s) => s.isCatalog));
          setDbStories(boot.stories.filter((s) => !s.isCatalog));
          setCatalogHighlights(boot.highlights.filter((h) => h.isCatalog));
          setDbHighlights(boot.highlights.filter((h) => !h.isCatalog));
          setCatalogNotes(boot.notes.filter((n) => n.isCatalog));
          setDbNotes(boot.notes.filter((n) => !n.isCatalog));
          return;
        }
        fetch('/api/discovery/catalog')
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!data) return;
            setCatalogProfiles(data.profiles || []);
            setCatalogVideos(data.videos || []);
            setCatalogProjects(data.projects || []);
            setCatalogOpps(data.opportunities || []);
            setCatalogCommunities(data.communities || []);
            setCatalogEvents(data.events || []);
            setCatalogPosts(data.posts || []);
            setCatalogStories(data.stories || []);
            setCatalogHighlights(data.highlights || []);
            setCatalogNotes(data.notes || []);
          })
          .catch(() => {});

        loadPublicProfiles().then(setDbProfiles).catch(() => {});
        loadPublicVideos().then(setDbVideos).catch(() => {});
        loadPublicProjects().then(setDbProjects).catch(() => {});
        loadOpenOpportunities().then(setDbOpps).catch(() => {});
        loadCommunities().then(setDbCommunities).catch(() => {});
        loadEvents().then(setDbEvents).catch(() => {});
        loadPublicPosts().then(setDbPosts).catch(() => {});
        loadActiveStories().then(setDbStories).catch(() => {});
        loadStoryHighlights().then(setDbHighlights).catch(() => {});
        loadActiveNotes().then(setDbNotes).catch(() => {});
      })
      .catch(() => {});
  }, []);

  // Listen to Firebase Auth state and hydrate user-scoped server + local fallback records
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (!fbUser) {
          setCurrentUser(null);
          setConnections([]);
          setConversations([]);
          setMessages([]);
          setNotifications([]);
          setBlockedIds([]);
          setRestrictedIds([]);
          setFollowingIds(new Set());
          setFollowerIds([]);
          setLikedIds(new Set());
          setSavedIds(new Set());
          setLikedPostIds([]);
          setRepostedPostIds([]);
          setSavedCollections([]);
          setSavedPostIds(new Set());
          setCloseFriendIds([]);
          setMentorships([]);
          setAnalytics(null);
          setFeedPreferences({
            topics: [],
            preferredRoles: [],
            language: 'en',
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          });
          return;
        }
        const localOrCreatedProfile = await getOrCreateProfile(
          fbUser.uid,
          fbUser.displayName || 'Builder',
          fbUser.email || '',
          fbUser.photoURL || ''
        );
        const [boot, conns, convs, ments, profAnalytics] = await Promise.all([
          fetchBootstrap().catch(() => null),
          loadConnections(fbUser.uid).catch(() => []),
          loadConversations(fbUser.uid).catch(() => []),
          loadMentorships(fbUser.uid).catch(() => []),
          loadAnalytics(fbUser.uid).catch(() => null),
        ]);

        const resolvedProfile = boot?.viewerData?.profile || localOrCreatedProfile;
        setCurrentUser(resolvedProfile);
        setConnections(conns);
        setConversations(convs);
        setMentorships(ments);
        setAnalytics(profAnalytics);

        if (boot) {
          setCatalogProfiles(boot.profiles.filter((p) => p.isCatalog));
          setDbProfiles(boot.profiles.filter((p) => !p.isCatalog));
          setCatalogVideos(boot.videos.filter((v) => v.isCatalog));
          setDbVideos(boot.videos.filter((v) => !v.isCatalog));
          setCatalogProjects(boot.projects.filter((p) => p.isCatalog));
          setDbProjects(boot.projects.filter((p) => !p.isCatalog));
          setCatalogOpps(boot.opportunities.filter((o) => o.isCatalog));
          setDbOpps(boot.opportunities.filter((o) => !o.isCatalog));
          setCatalogCommunities(boot.communities.filter((c) => c.isCatalog));
          setDbCommunities(boot.communities.filter((c) => !c.isCatalog));
          setCatalogEvents(boot.events.filter((e) => e.isCatalog));
          setDbEvents(boot.events.filter((e) => !e.isCatalog));
          setCatalogPosts(boot.posts.filter((p) => p.isCatalog));
          setDbPosts(boot.posts.filter((p) => !p.isCatalog));
          setCatalogStories(boot.stories.filter((s) => s.isCatalog));
          setDbStories(boot.stories.filter((s) => !s.isCatalog));
          setCatalogHighlights(boot.highlights.filter((h) => h.isCatalog));
          setDbHighlights(boot.highlights.filter((h) => !h.isCatalog));
          setCatalogNotes(boot.notes.filter((n) => n.isCatalog));
          setDbNotes(boot.notes.filter((n) => !n.isCatalog));
        }

        if (boot?.viewerData) {
          const v = boot.viewerData;
          setNotifications(v.notifications || []);
          setBlockedIds(v.blockedIds || []);
          setRestrictedIds(v.restrictedIds || []);
          setFollowingIds(new Set(v.followingIds || []));
          setFollowerIds(v.followerIds || []);
          setLikedIds(new Set(v.likedVideoIds || []));
          setSavedIds(new Set(v.savedVideoIds || []));
          setLikedPostIds(v.likedPostIds || []);
          setRepostedPostIds(v.repostedPostIds || []);
          setNotifSettings(v.notificationSettings || { ...DEFAULT_NOTIFICATION_SETTINGS });
          setSavedCollections(v.savedCollections || []);
          setCloseFriendIds(v.closeFriendIds || []);
          setFeedPreferences(
            v.feedPreferences || {
              topics: [],
              preferredRoles: [],
              language: 'en',
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            }
          );
          const colPostIds = new Set<string>(v.savedPostIds || []);
          for (const c of v.savedCollections || []) {
            for (const pid of c.postIds) colPostIds.add(pid);
          }
          setSavedPostIds(colPostIds);
        } else {
          const [
            notifs,
            blocks,
            restricts,
            follows,
            followers,
            nSettings,
            collections,
            closeFriends,
          ] = await Promise.all([
            loadNotifications(resolvedProfile.uid).catch(() => []),
            loadBlockedIds(resolvedProfile.uid).catch(() => []),
            loadRestrictedIds(resolvedProfile.uid).catch(() => []),
            loadFollowingIds(resolvedProfile.uid).catch(() => []),
            loadFollowerIds(resolvedProfile.uid).catch(() => []),
            loadNotificationSettings(resolvedProfile.uid).catch(() => ({ ...DEFAULT_NOTIFICATION_SETTINGS })),
            loadSavedCollections(resolvedProfile.uid).catch(() => []),
            loadCloseFriendIds(resolvedProfile.uid).catch(() => []),
          ]);
          setNotifications(notifs);
          setBlockedIds(blocks);
          setRestrictedIds(restricts);
          setFollowingIds(new Set(follows));
          setFollowerIds(followers);
          setNotifSettings(nSettings);
          setSavedCollections(collections);
          setCloseFriendIds(closeFriends);
          const colPostIds = new Set<string>();
          for (const c of collections) {
            for (const pid of c.postIds) colPostIds.add(pid);
          }
          setSavedPostIds(colPostIds);
        }
      } catch (err) {
        console.error('Auth hydration error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const cleanupCall = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    setLocalStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
    setRemoteStream(null);
    setCallState({ status: 'idle', peerUid: '', peerName: '', mode: 'video' });
  }, []);

  const handleCallSignalRef = useRef<(signal: CallSignalPayload) => void>(() => {});

  const {
    connected: wsConnected,
    onlineUserIds,
    joinRoom,
    leaveRoom,
    emitMessage,
    emitTyping,
    emitReadReceipt,
    emitNotification,
    emitCallSignal,
  } = useRealtime({
    enabled: authReady && Boolean(currentUser),
    displayName: currentUser?.name || 'Member',
    showOnline: currentUser?.showOnlineStatus !== false,
    onMessage: (convId, message) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, lastMessageText: message.text, lastMessageAtMs: message.createdAtMs }
            : c
        )
      );
      if (convId === activeConvId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
        if (currentUser) {
          void markConversationRead(convId, currentUser);
          emitReadReceipt(convId);
        }
      }
    },
    onTyping: (convId, uid, name, isTyping) => {
      if (uid === currentUser?.uid) return;
      setTypingByConv((prev) => {
        const nextMap = { ...(prev[convId] || {}) };
        if (isTyping) nextMap[uid] = name;
        else delete nextMap[uid];
        return { ...prev, [convId]: nextMap };
      });
    },
    onReadReceipt: (convId, userId, userName, lastReadAtMs) => {
      if (convId !== activeConvId) return;
      setReadReceipts((prev) => {
        const filtered = prev.filter((r) => r.userId !== userId);
        return [...filtered, { userId, userName, lastReadAtMs }];
      });
    },
    onNotification: (notif) => {
      const allow =
        (notif.type === 'like' && notifSettings.likes) ||
        (notif.type === 'comment' && notifSettings.comments) ||
        (notif.type === 'follow' && notifSettings.follows) ||
        (notif.type === 'mention' && notifSettings.mentions) ||
        (notif.type === 'message' && notifSettings.messages) ||
        ((notif.type === 'story_reply' || notif.type === 'reaction') && notifSettings.storyReplies) ||
        ['connection', 'project', 'opportunity', 'event', 'mentorship', 'system'].includes(notif.type);
      if (!allow) return;
      setNotifications((prev) => (prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]));
      showToast(`${notif.senderName}: ${notif.summary}`);
    },
    onCallSignal: (signal) => {
      handleCallSignalRef.current(signal);
    },
  });

  // WebRTC Call Signal Handler
  handleCallSignalRef.current = async (signal: CallSignalPayload) => {
    if (signal.type === 'call:offer' && signal.sdp) {
      setCallState({
        status: 'incoming',
        peerUid: signal.fromUid,
        peerName: signal.fromName,
        mode: signal.mode,
        incomingOffer: signal.sdp,
      });
    } else if (signal.type === 'call:answer' && signal.sdp && pcRef.current) {
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      setCallState((prev) => ({ ...prev, status: 'connected' }));
    } else if (signal.type === 'call:ice' && signal.candidate && pcRef.current) {
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(signal.candidate));
      } catch {
        // ignore stale ICE
      }
    } else if (signal.type === 'call:hangup' || signal.type === 'call:decline') {
      showToast(signal.type === 'call:decline' ? `${signal.fromName} declined the call.` : 'Call ended.');
      cleanupCall();
    }
  };

  const createPeerConnection = (peerUid: string, mode: 'audio' | 'video') => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        emitCallSignal({
          type: 'call:ice',
          targetUid: peerUid,
          mode,
          candidate: e.candidate.toJSON(),
        });
      }
    };
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (stream) setRemoteStream(stream);
    };
    pcRef.current = pc;
    return pc;
  };

  const startCall = async (target: UserProfile, mode: 'audio' | 'video') => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    if (!wsConnected || target.isCatalog) {
      showToast('Live calls connect two signed-in Meridian members online.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      setLocalStream(stream);
      const pc = createPeerConnection(target.uid, mode);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      setCallState({
        status: 'calling',
        peerUid: target.uid,
        peerName: target.name,
        mode,
      });
      emitCallSignal({
        type: 'call:offer',
        targetUid: target.uid,
        mode,
        sdp: offer,
      });
    } catch {
      showToast('Could not access camera or microphone.');
      cleanupCall();
    }
  };

  const acceptIncomingCall = async () => {
    if (!callState.incomingOffer || !callState.peerUid) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callState.mode === 'video',
      });
      setLocalStream(stream);
      const pc = createPeerConnection(callState.peerUid, callState.mode);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(callState.incomingOffer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      emitCallSignal({
        type: 'call:answer',
        targetUid: callState.peerUid,
        mode: callState.mode,
        sdp: answer,
      });
      setCallState((prev) => ({ ...prev, status: 'connected', incomingOffer: undefined }));
    } catch {
      showToast('Could not access camera or microphone.');
      cleanupCall();
    }
  };

  // Load Firestore messages, read receipts & join live WebSocket room when active conversation changes
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setReadReceipts([]);
      return;
    }
    joinRoom(activeConvId);
    loadMessages(activeConvId)
      .then(setMessages)
      .catch(() => setMessages([]));
    loadReadReceipts(activeConvId)
      .then(setReadReceipts)
      .catch(() => setReadReceipts([]));
    if (currentUser) {
      void markConversationRead(activeConvId, currentUser);
      emitReadReceipt(activeConvId);
    }
    return () => {
      leaveRoom(activeConvId);
    };
  }, [activeConvId, joinRoom, leaveRoom, currentUser, emitReadReceipt]);

  // Merge static catalog & browser-local items (excluding blocked users)
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const allProfiles = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const p of [...catalogProfiles, ...dbProfiles]) {
      if (!blockedSet.has(p.uid)) map.set(p.uid, p);
    }
    if (currentUser) map.set(currentUser.uid, currentUser);
    return Array.from(map.values());
  }, [catalogProfiles, dbProfiles, currentUser, blockedSet]);

  const allVideos = useMemo(() => {
    const map = new Map<string, AmbitionVideo>();
    for (const v of [...dbVideos, ...catalogVideos]) {
      if (!blockedSet.has(v.ownerId)) map.set(v.id, v);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbVideos, catalogVideos, blockedSet]);

  const allProjects = useMemo(() => {
    const map = new Map<string, ProjectShowcase>();
    for (const p of [...dbProjects, ...catalogProjects]) {
      if (!blockedSet.has(p.ownerId)) map.set(p.id, p);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbProjects, catalogProjects, blockedSet]);

  const allOpps = useMemo(() => {
    const map = new Map<string, CollaborationOpportunity>();
    for (const o of [...dbOpps, ...catalogOpps]) {
      if (!blockedSet.has(o.ownerId)) map.set(o.id, o);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbOpps, catalogOpps, blockedSet]);

  const allCommunities = useMemo(() => {
    const map = new Map<string, CommunityRecord>();
    for (const c of [...dbCommunities, ...catalogCommunities]) {
      map.set(c.id, c);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbCommunities, catalogCommunities]);

  const allEvents = useMemo(() => {
    const map = new Map<string, NetworkingEventRecord>();
    for (const e of [...dbEvents, ...catalogEvents]) {
      map.set(e.id, e);
    }
    return Array.from(map.values());
  }, [dbEvents, catalogEvents]);

  const allPosts = useMemo(() => {
    const map = new Map<string, SocialPost>();
    for (const p of [...dbPosts, ...catalogPosts]) {
      if (!blockedSet.has(p.ownerId)) map.set(p.id, p);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbPosts, catalogPosts, blockedSet]);

  const allStories = useMemo(() => {
    const now = Date.now();
    const map = new Map<string, StoryRecord>();
    for (const s of [...dbStories, ...catalogStories]) {
      if (!blockedSet.has(s.ownerId) && s.expiresAtMs > now) map.set(s.id, s);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbStories, catalogStories, blockedSet]);

  const allHighlights = useMemo(() => {
    const map = new Map<string, StoryHighlight>();
    for (const h of [...dbHighlights, ...catalogHighlights]) {
      if (!blockedSet.has(h.ownerId)) map.set(h.id, h);
    }
    return Array.from(map.values());
  }, [dbHighlights, catalogHighlights, blockedSet]);

  const allNotes = useMemo(() => {
    const now = Date.now();
    const map = new Map<string, DmNoteRecord>();
    for (const n of [...dbNotes, ...catalogNotes]) {
      if (!blockedSet.has(n.ownerId) && n.expiresAtMs > now) map.set(n.id, n);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbNotes, catalogNotes, blockedSet]);

  // Hydrate savedPostIds from Firestore posts as well as collections
  useEffect(() => {
    if (!currentUser || allPosts.length === 0) return;
    loadUserPostStates(
      allPosts.map((p) => p.id),
      currentUser.uid
    )
      .then(({ saved }) => {
        if (saved.size > 0) {
          setSavedPostIds((prev) => new Set([...Array.from(prev), ...Array.from(saved)]));
        }
      })
      .catch(() => {});
  }, [currentUser, allPosts]);

  const notifyUser = useCallback(
    async (recipientId: string, type: NotificationRecord['type'], summary: string) => {
      if (!currentUser || !recipientId || recipientId === currentUser.uid) return;
      const created = await createNotification({
        recipientId,
        sender: currentUser,
        type,
        summary,
      });
      if (created) emitNotification(recipientId, created);
    },
    [currentUser, emitNotification]
  );

  const handleMentionNotify = useCallback(
    (handle: string, contextLabel: string) => {
      const target = allProfiles.find((p) => p.handle.toLowerCase() === handle.toLowerCase());
      if (target && !target.isCatalog) {
        void notifyUser(target.uid, 'mention', contextLabel);
      }
    },
    [allProfiles, notifyUser]
  );

  const handleReplyToStory = async (story: StoryRecord, text: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const target = allProfiles.find((p) => p.uid === story.ownerId);
    if (!target) return;
    let conv = conversations.find((c) => c.type === 'direct' && c.participantIds.includes(target.uid));
    if (!conv) {
      conv = await createConversation({
        creator: currentUser,
        type: 'direct',
        title: target.name,
        members: [{ uid: target.uid, name: target.name }],
        requestStatus: 'accepted',
      });
      setConversations((prev) => [conv!, ...prev]);
    }
    const sent = await sendChatMessage({
      conversationId: conv.id,
      sender: currentUser,
      kind: 'story_reply',
      text,
      storyRefId: story.id,
    });
    emitMessage(conv.id, sent);
    if (!target.isCatalog) {
      void notifyUser(target.uid, 'story_reply', `Replied to your story: "${text.slice(0, 80)}"`);
    }
  };

  const handleToggleRestrict = async (targetUid: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const isRes = restrictedIds.includes(targetUid);
    if (isRes) {
      await unrestrictUser(currentUser.uid, targetUid);
      setRestrictedIds((prev) => prev.filter((id) => id !== targetUid));
      showToast('Account restriction removed.');
    } else {
      await restrictUser(currentUser.uid, targetUid);
      setRestrictedIds((prev) => Array.from(new Set([...prev, targetUid])));
      showToast('Account restricted from your feed.');
    }
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogleWorkspace();
      showToast('Signed in to Meridian.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        showToast(err instanceof Error ? err.message : 'Sign-in cancelled.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    cleanupCall();
    setWorkspaceAccessToken(null);
    await signOut(auth);
    setActiveConvId('');
    showToast('Signed out.');
  };

  const handleToggleLike = async (video: AmbitionVideo) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const already = likedIds.has(video.id);
    const next = new Set(likedIds);
    if (already) next.delete(video.id);
    else next.add(video.id);
    setLikedIds(next);

    const delta = already ? -1 : 1;
    const updater = (arr: AmbitionVideo[]) =>
      arr.map((v) => (v.id === video.id ? { ...v, likesCount: Math.max(0, v.likesCount + delta) } : v));
    if (video.isCatalog) setCatalogVideos(updater);
    else {
      setDbVideos(updater);
      await toggleVideoLike(video.id, currentUser.uid, already).catch(() => {});
    }
  };

  const handleToggleSave = async (video: AmbitionVideo) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const already = savedIds.has(video.id);
    const next = new Set(savedIds);
    if (already) next.delete(video.id);
    else next.add(video.id);
    setSavedIds(next);

    const delta = already ? -1 : 1;
    const updater = (arr: AmbitionVideo[]) =>
      arr.map((v) => (v.id === video.id ? { ...v, savesCount: Math.max(0, v.savesCount + delta) } : v));
    if (video.isCatalog) setCatalogVideos(updater);
    else {
      setDbVideos(updater);
      await toggleVideoSave(video.id, currentUser.uid, already).catch(() => {});
    }
    showToast(already ? 'Removed from saved.' : 'Saved to your library.');
  };

  const handleToggleFollow = async (targetUid: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const already = followingIds.has(targetUid);
    const next = new Set(followingIds);
    if (already) next.delete(targetUid);
    else next.add(targetUid);
    setFollowingIds(next);
    if (!targetUid.startsWith('founder-')) {
      await toggleFollowUser(currentUser.uid, targetUid, already).catch(() => {});
    }
    showToast(already ? 'Unfollowed.' : 'Following builder.');
  };

  const handleOpenProfile = (uid: string) => {
    setViewedProfileUid(uid);
    setSection('profile');
    if (currentUser && uid !== currentUser.uid) {
      void incrementProfileView(uid);
    }
  };

  const handleStartChat = async (target: UserProfile) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const existing = conversations.find(
      (c) => c.type === 'direct' && c.participantIds.includes(target.uid)
    );
    if (existing) {
      setActiveConvId(existing.id);
      setSection('messages');
      return;
    }
    const connected = connections.some(
      (c) =>
        c.status === 'accepted' &&
        ((c.senderId === currentUser.uid && c.recipientId === target.uid) ||
          (c.recipientId === currentUser.uid && c.senderId === target.uid))
    );
    if (target.messagePrivacy === 'nobody' && !connected) {
      showToast(`${target.name} does not accept unsolicited direct messages.`);
      return;
    }
    const requestStatus: 'accepted' | 'pending' =
      target.messagePrivacy === 'connections' && !connected ? 'pending' : 'accepted';

    try {
      const created = await createConversation({
        creator: currentUser,
        type: 'direct',
        title: target.name,
        members: [{ uid: target.uid, name: target.name }],
        requestStatus,
      });
      setConversations((prev) => [created, ...prev]);
      setActiveConvId(created.id);
      setSection('messages');
      if (requestStatus === 'pending') {
        showToast(`Sent as a message request to ${target.name}.`);
      }
      if (!target.isCatalog) {
        void createNotification({
          recipientId: target.uid,
          sender: currentUser,
          type: 'message',
          summary: 'Started a conversation with you.',
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open conversation.');
    }
  };

  const handleShareProjectToChat = async (project: ProjectShowcase) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const owner = allProfiles.find((p) => p.uid === project.ownerId);
    if (conversations.length === 0 && owner && owner.uid !== currentUser.uid) {
      await handleStartChat(owner);
      showToast('Started a conversation so you can share this project.');
      return;
    }
    setSection('messages');
    const targetConv = activeConvId || conversations[0]?.id;
    if (targetConv) {
      const created = await sendChatMessage({
        conversationId: targetConv,
        sender: currentUser,
        kind: 'project',
        text: `${project.tagline} (${project.stage} · ${project.industry})`,
        attachmentTitle: project.title,
        attachmentRefId: project.id,
      });
      setMessages((prev) => [...prev, created]);
      emitMessage(targetConv, created);
      showToast(`Shared ${project.title} in chat.`);
    }
  };

  const handleSendConnection = async (target: UserProfile, note: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    if (target.isCatalog) {
      const localRecord: ConnectionRecord = {
        id: `local-${Date.now()}`,
        senderId: currentUser.uid,
        senderName: currentUser.name,
        recipientId: target.uid,
        recipientName: target.name,
        note,
        status: 'pending',
        createdAtMs: Date.now(),
      };
      setConnections((prev) => [localRecord, ...prev]);
      showToast(`Invitation sent to ${target.name}.`);
      return;
    }
    try {
      const created = await sendConnectionRequest(currentUser, target, note);
      setConnections((prev) => [created, ...prev]);
      void createNotification({
        recipientId: target.uid,
        sender: currentUser,
        type: 'connection',
        summary: note || 'Sent you a connection invitation.',
      });
      showToast(`Invitation sent to ${target.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send invitation.');
    }
  };

  const handleSaveToCollection = async (
    post: SocialPost,
    collectionId: string | null,
    collectionName: string
  ) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    try {
      const updated = await savePostToCollection(
        currentUser.uid,
        collectionId,
        collectionName,
        post.id,
        post.media[0]?.url
      );
      setSavedCollections((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        return exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
      });
      setSavedPostIds((prev) => new Set([...Array.from(prev), post.id]));
      if (!post.isCatalog) {
        await togglePostSave(post.id, currentUser.uid, false).catch(() => {});
      }
      showToast(`Saved to "${updated.name}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save to collection.');
    }
  };

  const handleToggleSavePost = async (post: SocialPost) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const already = savedPostIds.has(post.id);
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (already) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    const delta = already ? -1 : 1;
    const apply = (arr: SocialPost[]) =>
      arr.map((p) => (p.id === post.id ? { ...p, savesCount: Math.max(0, p.savesCount + delta) } : p));
    setCatalogPosts(apply);
    setDbPosts(apply);
    if (!post.isCatalog) {
      await togglePostSave(post.id, currentUser.uid, already).catch(() => {});
    }
    showToast(already ? 'Removed from Saved.' : 'Saved to your collection.');
  };

  const handleToggleCloseFriend = async (targetUid: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const already = closeFriendIds.includes(targetUid);
    setCloseFriendIds((prev) =>
      already ? prev.filter((id) => id !== targetUid) : [...prev, targetUid]
    );
    await toggleCloseFriend(currentUser.uid, targetUid, already).catch(() => {});
    showToast(already ? 'Removed from Close Friends.' : 'Added to Close Friends.');
  };

  const handleStoryPollVote = async (storyId: string, choice: 'A' | 'B') => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const apply = (arr: StoryRecord[]) =>
      arr.map((s) =>
        s.id === storyId
          ? {
              ...s,
              pollVotesA: choice === 'A' ? (s.pollVotesA || 0) + 1 : s.pollVotesA || 0,
              pollVotesB: choice === 'B' ? (s.pollVotesB || 0) + 1 : s.pollVotesB || 0,
            }
          : s
      );
    setCatalogStories(apply);
    setDbStories(apply);
    await voteOnStoryPoll(storyId, currentUser.uid, choice).catch(() => {});
  };

  const handleSendShareToConversation = async (conv: ConversationRecord) => {
    if (!currentUser || !shareTarget) return;
    try {
      const sent = await sendChatMessage({
        conversationId: conv.id,
        sender: currentUser,
        kind: 'post_share',
        text:
          shareNoteDraft.trim() ||
          (shareTarget.ownerHandle ? `Shared @${shareTarget.ownerHandle}'s ${shareTarget.kind}` : 'Shared with you'),
        attachmentTitle: shareTarget.title.slice(0, 120),
        attachmentRefId: shareTarget.id,
        mediaUrl: shareTarget.imageUrl,
        mediaType: 'image',
      });
      setMessages((prev) => (conv.id === activeConvId ? [...prev, sent] : prev));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? { ...c, lastMessageText: `Shared a post: ${shareTarget.title}`, lastMessageAtMs: sent.createdAtMs }
            : c
        )
      );
      emitMessage(conv.id, sent);
      setSentShareIds((prev) => new Set([...Array.from(prev), conv.id]));
      if (shareTarget.kind === 'post') {
        void incrementPostShare(shareTarget.id);
      }
      showToast(`Sent to ${conv.title}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send.');
    }
  };

  const handleSendShareToProfile = async (target: UserProfile) => {
    if (!currentUser || !shareTarget) {
      await handleSignIn();
      return;
    }
    let conv = conversations.find((c) => c.type === 'direct' && c.participantIds.includes(target.uid));
    if (!conv) {
      conv = await createConversation({
        creator: currentUser,
        type: 'direct',
        title: target.name,
        members: [{ uid: target.uid, name: target.name }],
        requestStatus: 'accepted',
      });
      setConversations((prev) => [conv!, ...prev]);
    }
    await handleSendShareToConversation(conv);
    setSentShareIds((prev) => new Set([...Array.from(prev), target.uid]));
  };

  const handleCreateDmNote = async (text: string, musicTitle?: string) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    const note = await createDmNote(currentUser, text, musicTitle);
    setDbNotes((prev) => [note, ...prev.filter((n) => n.ownerId !== currentUser.uid)]);
    showToast('24h Note shared with your inbox.');
  };

  const handleDeleteDmNote = async (noteId: string) => {
    if (!currentUser) return;
    await deleteDmNote(noteId);
    setDbNotes((prev) => prev.filter((n) => n.id !== noteId));
    showToast('Note removed.');
  };

  const handleReactMessage = async (convId: string, messageId: string, emoji: string) => {
    if (!currentUser) return;
    const msg = messages.find((m) => m.id === messageId);
    const updatedReactions = await reactToChatMessage(
      convId,
      messageId,
      currentUser.uid,
      emoji,
      msg?.reactions || {}
    ).catch(() => null);
    if (updatedReactions) {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: updatedReactions } : m))
      );
    }
  };

  const openShareModal = (target: ShareDmTarget) => {
    setShareTarget(target);
    setShareNoteDraft('');
    setShareSearch('');
    setSentShareIds(new Set());
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const viewedProfile =
    allProfiles.find((p) => p.uid === (viewedProfileUid || currentUser?.uid || catalogProfiles[0]?.uid)) ||
    currentUser ||
    catalogProfiles[0];

  const isConnectedToViewed = useMemo(() => {
    if (!currentUser || !viewedProfile) return false;
    return connections.some(
      (c) =>
        c.status === 'accepted' &&
        ((c.senderId === currentUser.uid && c.recipientId === viewedProfile.uid) ||
          (c.recipientId === currentUser.uid && c.senderId === viewedProfile.uid))
    );
  }, [currentUser, viewedProfile, connections]);

  const activeTypingUsers = Object.values(typingByConv[activeConvId] || {});

  const primaryNav: Array<{
    id: string;
    label: string;
    icon: typeof Home;
    badge?: number;
    onClick: () => void;
    active: boolean;
  }> = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      active: section === 'home',
      onClick: () => {
        setMoreMenuOpen(false);
        setSection('home');
      },
    },
    {
      id: 'explore',
      label: 'Explore',
      icon: Search,
      active: section === 'explore',
      onClick: () => {
        setMoreMenuOpen(false);
        setSection('explore');
      },
    },
    {
      id: 'feed',
      label: 'Reels',
      icon: PlaySquare,
      active: section === 'feed',
      onClick: () => {
        setMoreMenuOpen(false);
        setSection('feed');
      },
    },
    {
      id: 'messages',
      label: 'Messages',
      icon: Send,
      badge: conversations.filter((c) => c.requestStatus === 'pending').length || undefined,
      active: section === 'messages',
      onClick: () => {
        setMoreMenuOpen(false);
        setSection('messages');
      },
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Heart,
      badge: unreadCount || undefined,
      active: notifDrawerOpen,
      onClick: () => {
        setMoreMenuOpen(false);
        setNotifDrawerOpen((o) => !o);
      },
    },
    {
      id: 'create',
      label: 'Create',
      icon: PlusSquare,
      active: createPickerOpen,
      onClick: () => {
        setMoreMenuOpen(false);
        if (!currentUser) {
          void handleSignIn();
          return;
        }
        setCreatePickerOpen(true);
      },
    },
    {
      id: 'classroom',
      label: 'Classroom',
      icon: GraduationCap,
      active: section === 'classroom',
      onClick: () => {
        setMoreMenuOpen(false);
        setSection('classroom');
      },
    },
  ];

  const isClientAdmin = auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL;

  const moreMenuItems: Array<{ id: AppSection; label: string; icon: typeof Compass }> = [
    { id: 'assistant', label: 'AI Brain & Builder', icon: Sparkles },
    { id: 'workspaces', label: 'Workspaces', icon: LayoutGrid },
    { id: 'ventures', label: 'Launch, Funding & Market', icon: Briefcase },
    { id: 'people', label: 'People & Founders', icon: Compass },
    { id: 'projects', label: 'Projects & Startups', icon: FolderKanban },
    { id: 'ecosystem', label: 'Ecosystem & Events', icon: Globe2 },
    { id: 'connections', label: 'Connections', icon: Users },
    { id: 'studio', label: 'Creator Studio', icon: BarChart3 },
    { id: 'privacy', label: 'Privacy & Close Friends', icon: Shield },
    ...(isClientAdmin ? [{ id: 'admin' as AppSection, label: 'Admin Control Center', icon: ShieldCheck }] : []),
  ];

  return (
    <div className="min-h-screen flex bg-[#f4f9ff] text-[#0f2744] dark:bg-[#0b1422] dark:text-[#e6f0ff]">
      {/* Authentic Instagram-style Desktop Left Rail */}
      <aside className="hidden lg:flex flex-col w-[224px] xl:w-[248px] shrink-0 border-r border-sky-100 dark:border-[#213758] bg-white dark:bg-[#0f1b2d] sticky top-0 h-screen px-3 py-5">
        <button
          type="button"
          onClick={() => setSection('home')}
          className="flex items-center gap-2.5 px-3 py-2 mb-5 text-left group"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 via-sky-500 to-indigo-500 flex items-center justify-center text-white font-display font-extrabold text-sm shadow-sm shrink-0 group-hover:scale-105 transition-transform">
            M
          </span>
          <span className="font-display italic font-extrabold text-[22px] tracking-tight text-[#0f2744] dark:text-white whitespace-nowrap">
            Meridian
          </span>
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto no-scrollbar">
          {primaryNav.map(({ id, label, icon: Icon, badge, onClick, active }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] transition-all whitespace-nowrap shrink-0 group ${
                active
                  ? 'bg-sky-50/90 dark:bg-sky-500/15 font-bold text-[#0f2744] dark:text-white'
                  : 'font-medium text-[#334e68] dark:text-slate-300 hover:bg-sky-50/60 dark:hover:bg-white/5 hover:text-[#0f2744] dark:hover:text-white'
              }`}
            >
              <div className="relative shrink-0">
                <Icon
                  className={`w-6 h-6 transition-transform group-hover:scale-105 ${
                    active ? 'text-sky-600 dark:text-sky-400 stroke-[2.3]' : 'text-[#0f2744] dark:text-slate-200'
                  }`}
                />
                {badge && badge > 0 ? (
                  <span className="absolute -top-1 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0f1b2d]">
                    {badge > 9 ? '9+' : badge}
                  </span>
                ) : null}
              </div>
              <span>{label}</span>
            </button>
          ))}

          {/* Profile Rail Item with live Avatar */}
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              if (currentUser) setViewedProfileUid(currentUser.uid);
              setSection('profile');
            }}
            className={`w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] transition-all whitespace-nowrap shrink-0 group ${
              section === 'profile'
                ? 'bg-sky-50/90 dark:bg-sky-500/15 font-bold text-[#0f2744] dark:text-white'
                : 'font-medium text-[#334e68] dark:text-slate-300 hover:bg-sky-50/60 dark:hover:bg-white/5'
            }`}
          >
            {currentUser ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className={`w-6 h-6 rounded-full object-cover shrink-0 ${
                  section === 'profile' ? 'ring-2 ring-sky-500' : 'ring-1 ring-sky-200'
                }`}
              />
            ) : (
              <User className="w-6 h-6 shrink-0 text-[#0f2744] dark:text-slate-200" />
            )}
            <span>Profile</span>
          </button>
        </nav>

        {/* Bottom Auth + Instagram "More" Popover Trigger */}
        <div className="pt-3 mt-2 border-t border-sky-100 dark:border-[#213758] space-y-1.5 relative">
          {!currentUser && (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleSignIn()}
              className="btn-sky w-full py-2.5 rounded-xl text-xs font-semibold mb-1"
            >
              {authBusy ? 'Signing in…' : 'Sign in with Google'}
            </button>
          )}

          {moreMenuOpen && (
            <div className="absolute bottom-14 left-0 right-0 z-50 rounded-2xl bg-white dark:bg-[#14233a] border border-sky-200 dark:border-[#274169] shadow-2xl p-2 space-y-0.5">
              {moreMenuItems.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMoreMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-colors ${
                    section === id
                      ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-[#0f2744] dark:text-slate-200 hover:bg-sky-50/70 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
              <div className="my-1 border-t border-sky-100 dark:border-[#274169]" />
              <button
                type="button"
                onClick={() => {
                  toggleDarkMode();
                  setMoreMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-[#0f2744] dark:text-slate-200 hover:bg-sky-50/70 dark:hover:bg-white/5"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-sky-500 shrink-0" />
                )}
                <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
              </button>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void handleSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Log out (@{currentUser.handle})</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMoreMenuOpen((o) => !o)}
            className={`w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] transition-colors ${
              moreMenuOpen || moreMenuItems.some((m) => m.id === section)
                ? 'bg-sky-50 dark:bg-sky-500/15 font-bold text-[#0f2744] dark:text-white'
                : 'font-medium text-[#334e68] dark:text-slate-300 hover:bg-sky-50/60 dark:hover:bg-white/5'
            }`}
          >
            <Menu className="w-6 h-6 shrink-0" />
            <span>More</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Instagram-Inspired Header */}
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-8 border-b border-sky-100 dark:border-[#213758] bg-white/95 dark:bg-[#0f1b2d]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden w-9 h-9 -ml-1 rounded-xl flex items-center justify-center hover:bg-sky-50 dark:hover:bg-white/10 text-[#0f2744] dark:text-slate-200 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSection('home')}
              className="lg:hidden flex items-center gap-2 shrink-0"
            >
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 via-sky-500 to-indigo-500 flex items-center justify-center text-white font-display font-extrabold text-xs">
                M
              </span>
              <span className="font-display italic font-extrabold text-xl tracking-tight text-[#0f2744] dark:text-white">
                Meridian
              </span>
            </button>
            <h1 className="hidden lg:block font-display font-bold text-base text-[#0f2744] dark:text-white whitespace-nowrap shrink-0">
              {SECTION_LABELS[section]}
            </h1>
          </div>

          <div className="flex-1 max-w-md hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-50/80 dark:bg-[#17263d] border border-sky-200/70 dark:border-[#274169] focus-within:border-sky-400 focus-within:bg-white transition-colors">
            <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  if (section === 'home' || section === 'feed') {
                    setSection('people');
                  }
                }
              }}
              placeholder="Search creators, @handles, skills, or projects… (Enter)"
              className="w-full bg-transparent text-xs text-[#0f2744] dark:text-slate-100 placeholder:text-[#4b6584]/75 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              title="Open ecosystem-wide search"
            >
              All ⌘K
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Open Google Classroom"
              title="Google Classroom"
              onClick={() => setSection('classroom')}
              className={`lg:hidden w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                section === 'classroom'
                  ? 'bg-sky-100 text-sky-700'
                  : 'hover:bg-sky-50 text-[#0f2744] dark:text-slate-200'
              }`}
            >
              <GraduationCap className="w-5 h-5" />
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setNotifDrawerOpen((o) => !o)}
              className="lg:hidden relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-sky-50 text-[#0f2744] dark:text-slate-200 transition-colors"
            >
              <Heart className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            <button
              type="button"
              aria-label="Direct Messages"
              onClick={() => setSection('messages')}
              className="lg:hidden relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-sky-50 text-[#0f2744] dark:text-slate-200 transition-colors"
            >
              <Send className="w-5 h-5" />
            </button>

            <button
              type="button"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              onClick={toggleDarkMode}
              className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center hover:bg-sky-50 dark:hover:bg-white/10 text-[#4b6584] hover:text-sky-600 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!currentUser) void handleSignIn();
                else setCreatePickerOpen(true);
              }}
              className="btn-sky px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>{currentUser ? 'Create' : 'Sign In'}</span>
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 pb-20 lg:pb-8 px-3 sm:px-6 pt-5">
          {section === 'home' && (
            <FeedView
              posts={allPosts}
              stories={allStories}
              profiles={allProfiles}
              currentUser={currentUser}
              followingIds={Array.from(followingIds)}
              restrictedIds={restrictedIds}
              blockedIds={blockedIds}
              closeFriendIds={closeFriendIds}
              savedCollections={savedCollections}
              initialLikedPostIds={likedPostIds}
              initialRepostedPostIds={repostedPostIds}
              composerDraftCaption={composerDraftCaption}
              feedPreferences={feedPreferences}
              createPostSignal={createPostSignal}
              createStorySignal={createStorySignal}
              onRequireAuth={() => void handleSignIn()}
              onPostCreated={(post) => setDbPosts((prev) => [post, ...prev])}
              onPostUpdated={(postId, patch) => {
                const apply = (arr: SocialPost[]) =>
                  arr.map((p) => (p.id === postId ? { ...p, ...patch } : p));
                setCatalogPosts(apply);
                setDbPosts(apply);
              }}
              onStoryCreated={(story) => setDbStories((prev) => [story, ...prev])}
              onHighlightCreated={(hl) => setDbHighlights((prev) => [hl, ...prev])}
              onStoryPollVote={(storyId, choice) => void handleStoryPollVote(storyId, choice)}
              onReplyToStory={handleReplyToStory}
              onFollowToggle={(uid) => void handleToggleFollow(uid)}
              onOpenProfile={handleOpenProfile}
              onOpenHashtag={(tag) => {
                setExploreTag(tag);
                setSection('explore');
              }}
              onOpenSection={setSection}
              onShareToDm={(target) => openShareModal(target)}
              onSaveToCollection={handleSaveToCollection}
              onMentionNotify={handleMentionNotify}
              onReportPost={(post) =>
                setReportTarget({ type: 'post', id: post.id, label: `post by ${post.authorName}` })
              }
              onNotify={showToast}
            />
          )}

          {section === 'explore' && (
            <ExploreView
              posts={allPosts}
              videos={allVideos}
              profiles={allProfiles}
              currentUser={currentUser}
              followingIds={Array.from(followingIds)}
              savedPostIds={savedPostIds}
              initialHashtag={exploreTag}
              onClearHashtag={() => setExploreTag('')}
              onFollowToggle={(uid) => void handleToggleFollow(uid)}
              onToggleSavePost={(post) => void handleToggleSavePost(post)}
              onPostUpdated={(postId, patch) => {
                const apply = (arr: SocialPost[]) =>
                  arr.map((p) => (p.id === postId ? { ...p, ...patch } : p));
                setCatalogPosts(apply);
                setDbPosts(apply);
              }}
              onShareToDm={(target) => openShareModal(target)}
              onOpenProfile={handleOpenProfile}
              onOpenReels={() => setSection('feed')}
            />
          )}

          {section === 'studio' && (
            <CreatorStudioView
              currentUser={currentUser}
              posts={allPosts}
              videos={allVideos}
              followerCount={followerIds.length}
              followingCount={followingIds.size}
              analytics={analytics}
              onOpenFeed={(draft) => {
                if (draft) setComposerDraftCaption(draft);
                setSection('home');
                setCreatePostSignal((c) => c + 1);
              }}
              onOpenRecorder={() => {
                if (!currentUser) void handleSignIn();
                else setRecorderOpen(true);
              }}
              onRequireAuth={() => void handleSignIn()}
            />
          )}

          {section === 'classroom' && (
            <ClassroomView
              authReady={authReady}
              hasSignedInUser={Boolean(currentUser)}
              onToast={showToast}
            />
          )}
          {section === 'feed' && (
            <VideoFeedView
              videos={allVideos}
              profiles={allProfiles}
              currentUser={currentUser}
              likedIds={likedIds}
              savedIds={savedIds}
              followingIds={followingIds}
              onToggleLike={(v) => void handleToggleLike(v)}
              onToggleSave={(v) => void handleToggleSave(v)}
              onToggleFollow={(uid) => void handleToggleFollow(uid)}
              onShareToDm={(target) => openShareModal(target)}
              onOpenProfile={handleOpenProfile}
              onOpenConnect={setConnectTarget}
              onOpenRecorder={() => {
                if (!currentUser) void handleSignIn();
                else setRecorderOpen(true);
              }}
              onOpenReport={(type, id, label) => setReportTarget({ type, id, label })}
              onVideoDeleted={(vidId) => {
                setCatalogVideos((arr) => arr.filter((v) => v.id !== vidId));
                setDbVideos((arr) => arr.filter((v) => v.id !== vidId));
              }}
              onSelectTag={(tag) => {
                setExploreTag(tag);
                setSection('explore');
              }}
              onCommentAdded={(vidId) => {
                const inc = (arr: AmbitionVideo[]) =>
                  arr.map((v) => (v.id === vidId ? { ...v, commentsCount: v.commentsCount + 1 } : v));
                setCatalogVideos(inc);
                setDbVideos(inc);
              }}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'people' && (
            <PeopleDiscoveryView
              profiles={allProfiles}
              opportunities={allOpps}
              currentUser={currentUser}
              searchQuery={searchQuery}
              feedPreferences={feedPreferences}
              onOpenProfile={handleOpenProfile}
              onOpenConnect={setConnectTarget}
              onOpportunityCreated={(opp) => setDbOpps((prev) => [opp, ...prev])}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'projects' && (
            <ProjectsView
              projects={allProjects}
              profiles={allProfiles}
              currentUser={currentUser}
              searchQuery={searchQuery}
              onProjectCreated={(proj) => setDbProjects((prev) => [proj, ...prev])}
              onOpenProfile={handleOpenProfile}
              onStartChatWithUser={(target) => void handleStartChat(target)}
              onShareProjectToChat={(p) => void handleShareProjectToChat(p)}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'ecosystem' && (
            <EcosystemView
              currentUser={currentUser}
              profiles={allProfiles}
              videos={allVideos}
              projects={allProjects}
              connections={connections}
              communities={allCommunities}
              events={allEvents}
              mentorships={mentorships}
              onCommunityCreated={(c) => setDbCommunities((prev) => [c, ...prev])}
              onEventCreated={(e) => setDbEvents((prev) => [e, ...prev])}
              onMentorshipCreated={(m) => setMentorships((prev) => [m, ...prev])}
              onMentorshipUpdated={(id, status) =>
                setMentorships((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)))
              }
              onOpenProfile={handleOpenProfile}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              profiles={allProfiles}
              projects={allProjects}
              conversations={conversations}
              activeConversationId={activeConvId}
              messages={messages}
              notes={allNotes}
              onlineUserIds={onlineUserIds}
              typingUsers={activeTypingUsers}
              readReceipts={readReceipts}
              wsConnected={wsConnected}
              onSelectConversation={setActiveConvId}
              onSendMessage={async (
                convId,
                text,
                kind = 'text',
                attachmentTitle,
                attachmentRefId,
                mediaUrl,
                mediaType,
                audioDurationSec
              ) => {
                if (!currentUser) return;
                try {
                  const sent = await sendChatMessage({
                    conversationId: convId,
                    sender: currentUser,
                    kind,
                    text,
                    attachmentTitle,
                    attachmentRefId,
                    mediaUrl,
                    mediaType,
                    audioDurationSec,
                  });
                  setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.id === convId
                        ? { ...c, lastMessageText: text, lastMessageAtMs: sent.createdAtMs }
                        : c
                    )
                  );
                  emitMessage(convId, sent);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Message failed.');
                }
              }}
              onCreateNote={handleCreateDmNote}
              onDeleteNote={handleDeleteDmNote}
              onReactMessage={handleReactMessage}
              onOpenProfile={handleOpenProfile}
              onOpenPostRef={() => setSection('home')}
              onUpdateRequestStatus={async (convId, status) => {
                try {
                  await updateConversationRequestStatus(convId, status);
                  setConversations((prev) =>
                    prev.map((c) => (c.id === convId ? { ...c, requestStatus: status } : c))
                  );
                  showToast(status === 'accepted' ? 'Message request accepted.' : 'Message request declined.');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not update request.');
                }
              }}
              onTypingChange={emitTyping}
              onCreateGroup={async (title, memberUids) => {
                if (!currentUser) return;
                const members = memberUids
                  .map((uid) => allProfiles.find((p) => p.uid === uid))
                  .filter((p): p is UserProfile => Boolean(p))
                  .map((p) => ({ uid: p.uid, name: p.name }));
                const created = await createConversation({
                  creator: currentUser,
                  type: 'group',
                  title,
                  members,
                });
                setConversations((prev) => [created, ...prev]);
                setActiveConvId(created.id);
                showToast(`Created group "${title}".`);
              }}
              onStartCall={(target, mode) => void startCall(target, mode)}
              onOpenConnections={() => setSection('connections')}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'connections' && (
            <ConnectionsView
              currentUser={currentUser}
              profiles={allProfiles}
              connections={connections}
              onAccept={async (connId) => {
                setConnections((prev) =>
                  prev.map((c) => (c.id === connId ? { ...c, status: 'accepted' } : c))
                );
                if (!connId.startsWith('local-')) {
                  await updateConnectionStatus(connId, 'accepted');
                }
                showToast('Connection accepted.');
              }}
              onDecline={async (connId) => {
                setConnections((prev) =>
                  prev.map((c) => (c.id === connId ? { ...c, status: 'declined' } : c))
                );
                if (!connId.startsWith('local-')) {
                  await updateConnectionStatus(connId, 'declined');
                }
              }}
              onRemove={async (connId) => {
                setConnections((prev) => prev.filter((c) => c.id !== connId));
                if (!connId.startsWith('local-')) {
                  await deleteConnection(connId);
                }
                showToast('Connection removed.');
              }}
              onOpenProfile={handleOpenProfile}
              onStartChat={(t) => void handleStartChat(t)}
              onStartCall={(t, m) => void startCall(t, m)}
              onRequireAuth={() => void handleSignIn()}
            />
          )}

          {section === 'assistant' && (
            <AssistantView
              currentUser={currentUser}
              profiles={allProfiles}
              projects={allProjects}
              onOpenProfile={handleOpenProfile}
              onStartChat={(t) => void handleStartChat(t)}
              onOpenProjects={() => setSection('projects')}
              onOpenWorkspaces={() => setSection('workspaces')}
              onToast={showToast}
            />
          )}

          {section === 'workspaces' && (
            <WorkspacesView
              currentUser={currentUser}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'ventures' && (
            <VenturesHubView
              currentUser={currentUser}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}

          {section === 'admin' && <AdminView onToast={showToast} />}

          {section === 'profile' && viewedProfile && (
            <ProfileView
              profile={viewedProfile}
              allProfiles={allProfiles}
              isOwnProfile={Boolean(currentUser && viewedProfile.uid === currentUser.uid)}
              isConnected={isConnectedToViewed}
              isFollowing={followingIds.has(viewedProfile.uid)}
              isRestricted={restrictedIds.includes(viewedProfile.uid)}
              isCloseFriend={closeFriendIds.includes(viewedProfile.uid)}
              followerIds={
                currentUser && viewedProfile.uid === currentUser.uid
                  ? followerIds
                  : catalogProfiles.slice(0, 4).map((p) => p.uid)
              }
              followingListIds={
                currentUser && viewedProfile.uid === currentUser.uid
                  ? Array.from(followingIds)
                  : catalogProfiles.slice(1, 5).map((p) => p.uid)
              }
              followerCount={
                currentUser && viewedProfile.uid === currentUser.uid
                  ? followerIds.length
                  : viewedProfile.isCatalog
                  ? 124
                  : 0
              }
              followingCount={
                currentUser && viewedProfile.uid === currentUser.uid
                  ? followingIds.size
                  : viewedProfile.isCatalog
                  ? 38
                  : 0
              }
              videos={allVideos}
              projects={allProjects}
              posts={allPosts}
              stories={allStories}
              highlights={allHighlights}
              savedCollections={savedCollections}
              savedPostIds={savedPostIds}
              onProfileSaved={(updated) => setCurrentUser(updated)}
              onHighlightDeleted={(hlId) => {
                setCatalogHighlights((a) => a.filter((h) => h.id !== hlId));
                setDbHighlights((a) => a.filter((h) => h.id !== hlId));
              }}
              onOpenConnect={setConnectTarget}
              onToggleFollow={(uid) => void handleToggleFollow(uid)}
              onToggleRestrict={(uid) => void handleToggleRestrict(uid)}
              onToggleCloseFriend={(uid) => void handleToggleCloseFriend(uid)}
              onOpenProfile={handleOpenProfile}
              onShareToDm={(target) => openShareModal(target)}
              onOpenReels={() => setSection('feed')}
              onStartChat={(t) => void handleStartChat(t)}
              onStartCall={(t, m) => void startCall(t, m)}
              onOpenRecorder={() => setRecorderOpen(true)}
              onOpenPrivacy={() => setSection('privacy')}
              onBlockUser={async (uid) => {
                if (!currentUser) {
                  await handleSignIn();
                  return;
                }
                await blockUser(currentUser.uid, uid);
                setBlockedIds((prev) => Array.from(new Set([...prev, uid])));
                setSection('people');
                showToast('User blocked.');
              }}
              onOpenReport={(type, id, label) => setReportTarget({ type, id, label })}
              onToast={showToast}
            />
          )}

          {section === 'privacy' && (
            <PrivacyView
              currentUser={currentUser}
              blockedIds={blockedIds}
              restrictedIds={restrictedIds}
              profiles={allProfiles}
              darkMode={darkMode}
              onToggleDarkMode={toggleDarkMode}
              onProfileUpdated={setCurrentUser}
              onBlockedUpdated={setBlockedIds}
              onRestrictedUpdated={setRestrictedIds}
              onNotifSettingsUpdated={setNotifSettings}
              onFeedPrefsUpdated={setFeedPreferences}
              onRequireAuth={() => void handleSignIn()}
              onToast={showToast}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar (Authentic Instagram 5-Tab Layout) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-[#0f1b2d]/95 backdrop-blur-md border-t border-sky-100 dark:border-[#213758] grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setSection('home')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              section === 'home' ? 'text-sky-600' : 'text-[#4b6584] dark:text-slate-300'
            }`}
          >
            <Home className={`w-6 h-6 ${section === 'home' ? 'stroke-[2.4]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setSection('explore')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              section === 'explore' ? 'text-sky-600' : 'text-[#4b6584] dark:text-slate-300'
            }`}
          >
            <Search className={`w-6 h-6 ${section === 'explore' ? 'stroke-[2.4]' : ''}`} />
          </button>
          <button
            type="button"
            aria-label="Create"
            onClick={() => {
              if (!currentUser) void handleSignIn();
              else setCreatePickerOpen(true);
            }}
            className="flex flex-col items-center justify-center min-h-[44px] text-[#0f2744] dark:text-white"
          >
            <PlusSquare className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => setSection('feed')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              section === 'feed' ? 'text-sky-600' : 'text-[#4b6584] dark:text-slate-300'
            }`}
          >
            <PlaySquare className={`w-6 h-6 ${section === 'feed' ? 'stroke-[2.4]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (currentUser) setViewedProfileUid(currentUser.uid);
              setSection('profile');
            }}
            className="flex flex-col items-center justify-center min-h-[44px]"
          >
            {currentUser ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className={`w-7 h-7 rounded-full object-cover ${
                  section === 'profile' ? 'ring-2 ring-sky-500' : 'ring-1 ring-sky-200'
                }`}
              />
            ) : (
              <User className={`w-6 h-6 ${section === 'profile' ? 'text-sky-600' : 'text-[#4b6584]'}`} />
            )}
          </button>
        </nav>
      </div>

      {/* Instagram Activity / Notifications Drawer */}
      {notifDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-sky-950/25 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-[#0f1b2d] border-l border-sky-200 dark:border-[#213758] shadow-2xl h-full flex flex-col">
            <div className="px-5 py-4 border-b border-sky-100 dark:border-[#213758] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                <h3 className="font-display font-bold text-base text-[#0f2744] dark:text-white">
                  Notifications
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && currentUser && (
                  <button
                    type="button"
                    onClick={() => {
                      void markAllNotificationsRead(currentUser.uid);
                      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                    }}
                    className="text-[11px] font-semibold text-sky-600 hover:text-sky-700"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-sky-100/70 text-[#4b6584]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-sky-100/70 dark:divide-[#213758]">
              {notifications.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Heart className="w-8 h-8 text-sky-300 mx-auto" />
                  <p className="text-sm font-semibold text-[#0f2744] dark:text-white">
                    Activity on your posts
                  </p>
                  <p className="text-xs text-[#4b6584]">
                    When builders like, comment, follow, or reply to your stories, you’ll see it here.
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const senderProfile = allProfiles.find((p) => p.uid === n.senderId);
                  const isFollowingSender = followingIds.has(n.senderId);
                  return (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (currentUser && !n.read) {
                          void markNotificationRead(currentUser.uid, n.id);
                          setNotifications((prev) =>
                            prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                          );
                        }
                      }}
                      className={`px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors hover:bg-sky-50/50 dark:hover:bg-white/5 ${
                        n.read ? 'opacity-80' : 'bg-sky-50/60 dark:bg-sky-500/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={senderProfile?.avatarUrl}
                          name={n.senderName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs text-[#0f2744] dark:text-white leading-snug">
                            <span className="font-bold">{n.senderName}</span>{' '}
                            <span className="text-[#334e68] dark:text-slate-300">{n.summary}</span>
                          </p>
                        </div>
                      </div>
                      {(n.type === 'follow' || n.type === 'connection') && senderProfile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleFollow(senderProfile.uid);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 ${
                            isFollowingSender
                              ? 'bg-sky-50 text-[#0f2744] border border-sky-200'
                              : 'btn-sky'
                          }`}
                        >
                          {isFollowingSender ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Instagram "+ Create" Picker Modal */}
      {createPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 backdrop-blur-sm p-4"
          onClick={() => setCreatePickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#274169] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-sky-100 dark:border-[#274169] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#0f2744] dark:text-white">
                Create new
              </h3>
              <button
                type="button"
                onClick={() => setCreatePickerOpen(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setCreatePickerOpen(false);
                  setSection('home');
                  setCreatePostSignal((c) => c + 1);
                }}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                  <ImagePlus className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0f2744] dark:text-white">Post or Carousel</p>
                  <p className="text-xs text-[#4b6584]">Photos, multi-slide decks, filters &amp; tags</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreatePickerOpen(false);
                  setSection('home');
                  setCreateStorySignal((c) => c + 1);
                }}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <span className="w-10 h-10 rounded-xl ig-ring p-[2px] flex items-center justify-center shrink-0">
                  <span className="w-full h-full rounded-[10px] bg-white dark:bg-[#122036] flex items-center justify-center text-sky-600">
                    <Sparkles className="w-4 h-4" />
                  </span>
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0f2744] dark:text-white">24h Story</p>
                  <p className="text-xs text-[#4b6584]">Photo, text card, poll sticker &amp; Close Friends</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreatePickerOpen(false);
                  setRecorderOpen(true);
                }}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl hover:bg-sky-50 dark:hover:bg-white/5 text-left transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center shrink-0">
                  <Video className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0f2744] dark:text-white">Reel Video</p>
                  <p className="text-xs text-[#4b6584]">Record or upload a vertical founder reel</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Instagram Share-to-DM Sheet Modal */}
      {shareTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/45 backdrop-blur-sm p-4"
          onClick={() => setShareTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#122036] border border-sky-200 dark:border-[#274169] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
          >
            <div className="px-5 py-3.5 border-b border-sky-100 dark:border-[#274169] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#0f2744] dark:text-white">
                Share to Direct
              </h3>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 border-b border-sky-100 dark:border-[#274169] space-y-2.5">
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-sky-50/70 dark:bg-[#0e1a2c] border border-sky-100 dark:border-[#274169]">
                {shareTarget.imageUrl ? (
                  <img
                    src={shareTarget.imageUrl}
                    alt={shareTarget.title}
                    className="w-11 h-11 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                    <Bookmark className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0f2744] dark:text-white truncate">
                    {shareTarget.title}
                  </p>
                  {shareTarget.ownerHandle && (
                    <p className="text-[11px] text-[#4b6584] truncate">@{shareTarget.ownerHandle}</p>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={shareSearch}
                onChange={(e) => setShareSearch(e.target.value)}
                placeholder="Search people or group chats…"
                className="w-full px-3.5 py-2 rounded-xl bg-sky-50/70 dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#274169] text-xs focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-sky-100/70 dark:divide-[#274169]">
              {conversations
                .filter((c) => c.title.toLowerCase().includes(shareSearch.trim().toLowerCase()))
                .map((conv) => {
                  const sent = sentShareIds.has(conv.id);
                  return (
                    <div key={conv.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                          <MessageCircle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0f2744] dark:text-white truncate">
                            {conv.title}
                          </p>
                          <p className="text-[11px] text-[#4b6584] truncate">
                            {conv.type === 'group' ? 'Group chat' : 'Direct chat'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={sent}
                        onClick={() => void handleSendShareToConversation(conv)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 ${
                          sent
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'btn-sky'
                        }`}
                      >
                        {sent ? 'Sent' : 'Send'}
                      </button>
                    </div>
                  );
                })}

              {allProfiles
                .filter(
                  (p) =>
                    p.uid !== currentUser?.uid &&
                    !conversations.some((c) => c.type === 'direct' && c.participantIds.includes(p.uid)) &&
                    (p.name.toLowerCase().includes(shareSearch.trim().toLowerCase()) ||
                      p.handle.toLowerCase().includes(shareSearch.trim().toLowerCase()))
                )
                .slice(0, 8)
                .map((person) => {
                  const sent = sentShareIds.has(person.uid);
                  return (
                    <div key={person.uid} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={person.avatarUrl} name={person.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0f2744] dark:text-white truncate">
                            {person.name}
                          </p>
                          <p className="text-[11px] text-[#4b6584] truncate">@{person.handle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={sent}
                        onClick={() => void handleSendShareToProfile(person)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 ${
                          sent
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'btn-sky'
                        }`}
                      >
                        {sent ? 'Sent' : 'Send'}
                      </button>
                    </div>
                  );
                })}
            </div>

            <div className="p-3.5 border-t border-sky-100 dark:border-[#274169]">
              <input
                type="text"
                value={shareNoteDraft}
                onChange={(e) => setShareNoteDraft(e.target.value)}
                placeholder="Write a message (optional)…"
                className="w-full px-3.5 py-2 rounded-xl bg-sky-50/70 dark:bg-[#0e1a2c] border border-sky-200 dark:border-[#274169] text-xs focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* Video Recorder / Upload Modal */}
      <VideoRecorderModal
        open={recorderOpen}
        currentUser={currentUser}
        onClose={() => setRecorderOpen(false)}
        onPublished={(vid, updatedIntro) => {
          setDbVideos((prev) => [vid, ...prev]);
          if (updatedIntro && currentUser) {
            setCurrentUser({
              ...currentUser,
              introVideoUrl: vid.videoUrl,
              introDurationSec: vid.durationSec,
            });
          }
          setSection('feed');
        }}
        onRequireAuth={() => void handleSignIn()}
        onToast={showToast}
      />

      {/* Connect Invitation Modal */}
      <ConnectModal
        target={connectTarget}
        currentUser={currentUser}
        onClose={() => setConnectTarget(null)}
        onSubmit={handleSendConnection}
        onToast={showToast}
      />

      {/* Safety Report Modal */}
      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={async (reason, details) => {
          if (!currentUser || !reportTarget) {
            await handleSignIn();
            return;
          }
          await submitReport({
            reporterId: currentUser.uid,
            targetType: reportTarget.type,
            targetId: reportTarget.id,
            reason,
            details,
          });
          showToast('Report submitted confidentially.');
        }}
      />

      {/* WebRTC Voice / Video Call Overlay */}
      <CallOverlay
        call={callState}
        localStream={localStream}
        remoteStream={remoteStream}
        onAccept={() => void acceptIncomingCall()}
        onDecline={() => {
          emitCallSignal({
            type: 'call:decline',
            targetUid: callState.peerUid,
            mode: callState.mode,
          });
          cleanupCall();
        }}
        onHangup={() => {
          emitCallSignal({
            type: 'call:hangup',
            targetUid: callState.peerUid,
            mode: callState.mode,
          });
          cleanupCall();
        }}
      />

      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        onNavigate={setSection}
        onOpenProfile={handleOpenProfile}
      />

      {/* Mobile Ecosystem Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-sky-950/35 backdrop-blur-sm"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[84vw] h-full bg-white dark:bg-[#0f1b2d] border-r border-sky-200 dark:border-[#213758] shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3.5 border-b border-sky-100 dark:border-[#213758] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 via-sky-500 to-indigo-500 flex items-center justify-center text-white font-display font-extrabold text-xs">
                  M
                </span>
                <span className="font-display italic font-extrabold text-lg text-[#0f2744] dark:text-white">
                  Meridian
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-white/10 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-sky-100 dark:border-[#213758] space-y-2">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    handleOpenProfile(currentUser.uid);
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-sky-50/70 dark:bg-[#17263d] text-left"
                >
                  <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0f2744] dark:text-white truncate">
                      {currentUser.name}
                    </p>
                    <p className="text-[11px] text-[#4b6584] truncate">@{currentUser.handle}</p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    void handleSignIn();
                  }}
                  className="btn-sky w-full py-2.5 rounded-xl text-xs font-semibold"
                >
                  {authBusy ? 'Signing in…' : 'Sign in with Google'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setGlobalSearchOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-50/80 dark:bg-[#17263d] border border-sky-200/70 dark:border-[#274169] text-xs text-[#4b6584] dark:text-slate-300"
              >
                <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>Search ecosystem…</span>
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
              {[
                { id: 'messages' as AppSection, label: 'Direct Messages', icon: Send },
                { id: 'classroom' as AppSection, label: 'Google Classroom', icon: GraduationCap },
                ...moreMenuItems,
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-colors ${
                    section === id
                      ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-[#0f2744] dark:text-slate-200 hover:bg-sky-50/70 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </nav>

            <div className="p-2.5 border-t border-sky-100 dark:border-[#213758] space-y-1">
              <button
                type="button"
                onClick={() => {
                  toggleDarkMode();
                  setMobileDrawerOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#0f2744] dark:text-slate-200 hover:bg-sky-50/70 dark:hover:bg-white/5"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-sky-500 shrink-0" />
                )}
                <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
              </button>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    void handleSignOut();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Log out (@{currentUser.handle})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-2.5 rounded-xl bg-white text-[#0f2744] border border-sky-200 text-xs font-medium shadow-[0_10px_28px_-10px_rgba(14,116,180,0.28)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
