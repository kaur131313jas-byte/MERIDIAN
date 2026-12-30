import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ExternalLink,
  FolderKanban,
  Handshake,
  Image as ImageIcon,
  Mic,
  Music,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  SmilePlus,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatMessageRecord,
  ConversationRecord,
  DmNoteRecord,
  ProjectShowcase,
  ReadReceipt,
  UserProfile,
} from '../shared/types';
import { deleteChatMessage, sendChatMessageWithReply, uploadChatMedia, uploadMediaBinary } from '../lib/dataService';
import { Avatar } from './Media';

const QUICK_REACTIONS = ['❤️', '😂', '😮', '🔥', '👍'];

interface MessagesViewProps {
  currentUser: UserProfile | null;
  profiles: UserProfile[];
  projects: ProjectShowcase[];
  conversations: ConversationRecord[];
  activeConversationId: string;
  messages: ChatMessageRecord[];
  notes?: DmNoteRecord[];
  onlineUserIds: string[];
  typingUsers: string[];
  readReceipts?: ReadReceipt[];
  wsConnected: boolean;
  onSelectConversation: (conversationId: string) => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    kind?: 'text' | 'project' | 'invite' | 'media' | 'voice' | 'story_reply' | 'post_share',
    attachmentTitle?: string,
    attachmentRefId?: string,
    mediaUrl?: string,
    mediaType?: 'image' | 'video' | 'audio',
    audioDurationSec?: number
  ) => Promise<void>;
  onCreateNote?: (text: string, musicTitle?: string) => Promise<void>;
  onDeleteNote?: (noteId: string) => Promise<void>;
  onReactMessage?: (convId: string, messageId: string, emoji: string) => Promise<void>;
  onOpenProfile?: (uid: string) => void;
  onOpenPostRef?: () => void;
  onUpdateRequestStatus: (conversationId: string, status: 'accepted' | 'declined') => Promise<void>;
  onTypingChange: (conversationId: string, isTyping: boolean) => void;
  onCreateGroup: (title: string, memberUids: string[]) => Promise<void>;
  onStartCall: (target: UserProfile, mode: 'audio' | 'video') => void;
  onOpenConnections?: () => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

export function MessagesView({
  currentUser,
  profiles,
  projects,
  conversations,
  activeConversationId,
  messages,
  notes = [],
  onlineUserIds,
  typingUsers,
  readReceipts = [],
  wsConnected,
  onSelectConversation,
  onSendMessage,
  onCreateNote,
  onDeleteNote,
  onReactMessage,
  onOpenProfile,
  onOpenPostRef,
  onUpdateRequestStatus,
  onTypingChange,
  onCreateGroup,
  onStartCall,
  onOpenConnections,
  onRequireAuth,
  onToast,
}: MessagesViewProps) {
  const [text, setText] = useState('');
  const [listTab, setListTab] = useState<'chats' | 'requests'>('chats');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showShareProject, setShowShareProject] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteMusic, setNoteMusic] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [replyingTo, setReplyingTo] = useState<ChatMessageRecord | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [localDeletedIds, setLocalDeletedIds] = useState<Set<string>>(new Set());
  const [localReplies, setLocalReplies] = useState<ChatMessageRecord[]>([]);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const visibleChats = conversations.filter((c) => c.requestStatus !== 'pending' && c.requestStatus !== 'declined');
  const pendingRequests = conversations.filter((c) => c.requestStatus === 'pending');
  const displayedConversations = listTab === 'chats' ? visibleChats : pendingRequests;

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;
  const otherUid = activeConv?.participantIds.find((id) => id !== currentUser?.uid) || '';
  const otherProfile = profiles.find((p) => p.uid === otherUid) || null;
  const isOtherOnline = otherUid ? onlineUserIds.includes(otherUid) : false;
  const isPendingIncoming = Boolean(
    activeConv && activeConv.requestStatus === 'pending' && activeConv.creatorId !== currentUser?.uid
  );

  useEffect(() => {
    if (!activeConv && displayedConversations.length > 0) {
      onSelectConversation(displayedConversations[0].id);
    }
  }, [activeConv, displayedConversations, onSelectConversation]);

  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 p-8 lg:p-10 flex flex-col justify-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-500">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="font-display font-semibold text-2xl text-[#0f2744]">
              Private direct &amp; group messaging
            </h2>
            <p className="text-sm text-[#4b6584] leading-relaxed">
              Sign in to message founders, accept message requests, share media and project briefs, and place voice or video calls.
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
              src="/src/assets/images/networking_workspace_banner_1798276807088.jpg"
              alt="Founders collaborating and messaging in a sunlit workspace"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover md:absolute md:inset-0"
            />
          </div>
        </div>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !text.trim()) return;
    const msg = text.trim();
    const quote = replyingTo;
    setText('');
    setReplyingTo(null);
    onTypingChange(activeConv.id, false);
    if (quote) {
      const saved = await sendChatMessageWithReply({
        conversationId: activeConv.id,
        sender: currentUser,
        kind: 'text',
        text: msg,
        replyToId: quote.id,
        replyToText: quote.text,
        replyToSender: quote.senderId === currentUser.uid ? 'You' : quote.senderName,
      });
      setLocalReplies((prev) => [...prev, saved]);
      return;
    }
    await onSendMessage(activeConv.id, msg, 'text');
  };

  const handleMediaPick = async (file: File | undefined) => {
    if (!file || !activeConv) return;
    setUploadingMedia(true);
    try {
      const uploaded = await uploadChatMedia(file, file.type || 'image/jpeg');
      await onSendMessage(
        activeConv.id,
        uploaded.mediaType === 'video' ? `Shared a video: ${file.name}` : `Shared an image: ${file.name}`,
        'media',
        file.name,
        undefined,
        uploaded.mediaUrl,
        uploaded.mediaType
      );
      onToast('Media shared.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (!activeConv) return;
    if (recordingVoice) {
      recorderRef.current?.stop();
      setRecordingVoice(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        onToast('Voice recording is not supported in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
        ? 'audio/ogg'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      recordChunksRef.current = [];
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blob = new Blob(recordChunksRef.current, { type: preferredMime });
        if (blob.size < 128) return;
        setUploadingMedia(true);
        try {
          const uploaded = await uploadMediaBinary(blob, preferredMime);
          await onSendMessage(
            activeConv.id,
            `Voice message (${duration}s)`,
            'voice',
            'Voice Note',
            undefined,
            uploaded.mediaUrl,
            'audio',
            duration
          );
          onToast('Voice message sent.');
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to upload voice message.');
        } finally {
          setUploadingMedia(false);
          setRecordSeconds(0);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordingVoice(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch {
      onToast('Allow microphone permission to send voice notes.');
    }
  };

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim() || selectedMembers.length === 0) return;
    await onCreateGroup(groupTitle.trim(), selectedMembers);
    setGroupTitle('');
    setSelectedMembers([]);
    setShowGroupModal(false);
  };

  const myActiveNote = notes.find((n) => n.ownerId === currentUser.uid) || null;
  const peerNotes = notes.filter((n) => n.ownerId !== currentUser.uid);

  const handlePublishNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !onCreateNote) return;
    setSavingNote(true);
    try {
      await onCreateNote(noteText.trim(), noteMusic.trim() || undefined);
      setNoteText('');
      setNoteMusic('');
      setShowNoteModal(false);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-5">
      <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[600px] h-[calc(100vh-140px)]">
        {/* Conversation List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-sky-100 flex flex-col bg-white">
          <div className="px-5 py-4 border-b border-sky-100 space-y-3 bg-sky-50/35">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-base text-[#0f2744]">
                  Messages
                </h2>
                <p className="text-xs text-[#4b6584]">
                  {wsConnected ? 'Live messaging active' : 'Syncing conversations…'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {onOpenConnections && (
                  <button
                    type="button"
                    onClick={onOpenConnections}
                    className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    title="Manage connections"
                  >
                    Network
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGroupModal(true)}
                  className="btn-sky inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Group
                </button>
              </div>
            </div>

            {/* 24h Instagram DM Notes Strip */}
            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pt-2 pb-1">
              <button
                type="button"
                onClick={() => {
                  setNoteText(myActiveNote?.text || '');
                  setNoteMusic(myActiveNote?.musicTitle || '');
                  setShowNoteModal(true);
                }}
                className="flex flex-col items-center gap-1 shrink-0 w-16 group"
              >
                <div className="relative">
                  <div className="mb-1.5 px-2 py-1 rounded-2xl bg-white border border-sky-200 shadow-sm text-[10px] font-medium text-[#334e68] max-w-[66px] truncate">
                    {myActiveNote ? myActiveNote.text : 'Note…'}
                  </div>
                  <div className="mx-auto w-11 h-11 rounded-full relative">
                    <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="sm" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center ring-2 ring-white text-[10px] font-bold">
                      +
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-medium text-[#4b6584] truncate max-w-full">
                  Your note
                </span>
              </button>

              {peerNotes.map((note) => {
                const isOnline = onlineUserIds.includes(note.ownerId);
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onOpenProfile?.(note.ownerId)}
                    title={`${note.authorName}: ${note.text}${note.musicTitle ? ` ♫ ${note.musicTitle}` : ''}`}
                    className="flex flex-col items-center gap-1 shrink-0 w-16 group"
                  >
                    <div className="relative">
                      <div className="mb-1.5 px-2 py-1 rounded-2xl bg-white border border-sky-200 shadow-sm text-[10px] text-[#0f2744] max-w-[68px] truncate">
                        {note.text}
                      </div>
                      <div className="mx-auto w-11 h-11 rounded-full relative">
                        <Avatar src={note.authorAvatarUrl} name={note.authorName} size="sm" />
                        {isOnline && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-medium text-[#334e68] truncate max-w-full">
                      {note.authorName.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Chats / Message Requests Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-sky-100/60 border border-sky-200/70">
              <button
                type="button"
                onClick={() => setListTab('chats')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
                  listTab === 'chats'
                    ? 'bg-white text-[#0f2744] shadow-sm'
                    : 'text-[#4b6584] hover:text-[#0f2744]'
                }`}
              >
                Chats ({visibleChats.length})
              </button>
              <button
                type="button"
                onClick={() => setListTab('requests')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
                  listTab === 'requests'
                    ? 'bg-white text-[#0f2744] shadow-sm'
                    : 'text-[#4b6584] hover:text-[#0f2744]'
                }`}
              >
                Requests ({pendingRequests.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-sky-100/80">
            {displayedConversations.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm font-medium text-[#0f2744]">
                  {listTab === 'chats' ? 'No conversations yet' : 'No pending requests'}
                </p>
                <p className="text-xs text-[#4b6584]">
                  {listTab === 'chats'
                    ? 'Open a builder profile to start a direct chat or create a group workspace.'
                    : 'Unsolicited threads from non-connections land here first for your review.'}
                </p>
              </div>
            ) : (
              displayedConversations.map((conv) => {
                const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
                const peerOnline = peerId ? onlineUserIds.includes(peerId) : false;
                const peerProf = profiles.find((p) => p.uid === peerId);
                const displayTitle =
                  conv.type === 'group'
                    ? conv.title
                    : conv.participantNames?.[peerId] || conv.title || 'Direct Message';

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`w-full px-5 py-3.5 flex items-center gap-3 text-left transition-colors ${
                      conv.id === activeConversationId
                        ? 'bg-sky-50 border-l-2 border-l-sky-500'
                        : 'hover:bg-sky-50/45 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {conv.type === 'group' ? (
                        <div className="w-10 h-10 rounded-full bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-600">
                          <Users className="w-4 h-4" />
                        </div>
                      ) : (
                        <Avatar src={peerProf?.avatarUrl} name={displayTitle} size="sm" />
                      )}
                      {conv.type === 'direct' && peerOnline && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0f2744] truncate">
                        {displayTitle}
                      </p>
                      <p className="text-xs text-[#4b6584] truncate">
                        {conv.lastMessageText || 'No messages yet'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Pane */}
        <section className="md:col-span-8 flex flex-col bg-[#f8fcff]">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2">
              <div className="w-12 h-12 rounded-2xl bg-sky-100/70 text-sky-500 flex items-center justify-center">
                <Send className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-[#0f2744]">Select a conversation</p>
              <p className="text-xs text-[#4b6584]">
                Choose a thread on the left or start a new group workspace.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-sky-100 bg-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {activeConv.type === 'group' ? (
                    <div className="w-9 h-9 rounded-full bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                  ) : (
                    <Avatar
                      src={otherProfile?.avatarUrl}
                      name={activeConv.participantNames?.[otherUid] || activeConv.title}
                      size="sm"
                    />
                  )}
                  <button
                    type="button"
                    disabled={activeConv.type !== 'direct' || !otherUid || !onOpenProfile}
                    onClick={() => otherUid && onOpenProfile?.(otherUid)}
                    className="min-w-0 text-left hover:opacity-80 transition-opacity disabled:cursor-default"
                  >
                    <p className="font-display font-semibold text-sm text-[#0f2744] truncate">
                      {activeConv.type === 'group'
                        ? activeConv.title
                        : activeConv.participantNames?.[otherUid] || activeConv.title}
                    </p>
                    <p className="text-xs text-[#4b6584]">
                      {activeConv.type === 'group'
                        ? `${activeConv.participantIds.length} members`
                        : activeConv.requestStatus === 'pending'
                        ? 'Message request pending approval'
                        : isOtherOnline
                        ? 'Active now'
                        : 'Direct conversation'}
                    </p>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Search messages"
                    title="Search conversation"
                    onClick={() => {
                      setSearchOpen((v) => !v);
                      setChatSearch('');
                    }}
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                      searchOpen
                        ? 'border-sky-400 bg-sky-50 text-sky-600'
                        : 'border-sky-200 bg-white text-[#4b6584] hover:bg-sky-50'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onSendMessage(
                        activeConv.id,
                        'Would you be open to a focused 20-minute collaboration call this week to explore building together?',
                        'invite'
                      );
                    }}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                    title="Send collaboration invitation"
                  >
                    <Handshake className="w-3.5 h-3.5 text-sky-500" />
                    Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowShareProject(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-xs font-medium text-[#334e68] hover:bg-sky-50 transition-colors"
                  >
                    <FolderKanban className="w-3.5 h-3.5 text-sky-500" />
                    <span className="hidden sm:inline">Project</span>
                  </button>
                  {activeConv.type === 'direct' && otherProfile && (
                    <>
                      <button
                        type="button"
                        aria-label="Start voice call"
                        onClick={() => onStartCall(otherProfile, 'audio')}
                        className="w-9 h-9 rounded-lg border border-sky-200 bg-white text-sky-600 flex items-center justify-center hover:bg-sky-50 transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Start video call"
                        onClick={() => onStartCall(otherProfile, 'video')}
                        className="w-9 h-9 rounded-lg border border-sky-200 bg-white text-sky-600 flex items-center justify-center hover:bg-sky-50 transition-colors"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {searchOpen && (
                <div className="px-5 py-2.5 bg-sky-50/60 border-b border-sky-100 flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <input
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder="Search messages in this chat…"
                    className="flex-1 bg-transparent text-xs outline-none text-[#0f2744] placeholder:text-[#64748b]"
                  />
                  {chatSearch && (
                    <button
                      type="button"
                      onClick={() => setChatSearch('')}
                      className="text-xs text-sky-600 font-medium"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {isPendingIncoming && (
                <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <p className="text-[#0f2744]">
                    This member is not in your connections yet. Accept to move this thread into Chats.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onUpdateRequestStatus(activeConv.id, 'declined')}
                      className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-[#334e68] font-medium hover:bg-sky-50"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void onUpdateRequestStatus(activeConv.id, 'accepted');
                        setListTab('chats');
                      }}
                      className="btn-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-medium"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {(() => {
                  const combined = [
                    ...messages,
                    ...localReplies.filter(
                      (lr) => lr.conversationId === activeConv.id && !messages.some((m) => m.id === lr.id)
                    ),
                  ];
                  const query = chatSearch.trim().toLowerCase();
                  const visibleMsgs = query
                    ? combined.filter((m) => m.text.toLowerCase().includes(query) || m.senderName.toLowerCase().includes(query))
                    : combined;
                  if (visibleMsgs.length === 0) {
                    return (
                      <p className="text-xs text-[#4b6584] text-center pt-10">
                        {query ? 'No messages match your search.' : 'Share media, project briefs, or invite a collaboration sprint.'}
                      </p>
                    );
                  }
                  return visibleMsgs.map((m) => {
                    const isMine = m.senderId === currentUser.uid;
                    const isUnsent = Boolean(m.deletedAtMs || localDeletedIds.has(m.id));
                    const seenByOthers =
                      isMine &&
                      readReceipts.some(
                        (r) => r.userId !== currentUser.uid && r.lastReadAtMs >= m.createdAtMs
                      );
                    const reactionEntries = Object.entries(m.reactions || {});
                    const groupedReactions = reactionEntries.reduce<Record<string, number>>((acc, [, emoji]) => {
                      acc[emoji] = (acc[emoji] || 0) + 1;
                      return acc;
                    }, {});
                    const pickerOpen = activeReactionMsgId === m.id;
                    return (
                      <div key={m.id} className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <span className="text-[11px] text-[#4b6584] mb-1 flex items-center gap-1">
                          {isMine ? 'You' : m.senderName}
                          {isMine && (
                            seenByOthers ? (
                              <span className="inline-flex items-center gap-0.5 text-sky-600 font-medium">
                                <CheckCheck className="w-3.5 h-3.5" /> Seen
                              </span>
                            ) : (
                              <Check className="w-3 h-3 text-slate-400" />
                            )
                          )}
                        </span>
                        <div className={`flex items-center gap-1.5 max-w-[85%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                          <div
                            className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed space-y-2 ${
                              isMine
                                ? 'bg-gradient-to-br from-sky-400 via-sky-500 to-sky-600 text-white shadow-sm'
                                : 'bg-white border border-sky-100 text-[#0f2744] shadow-[0_2px_10px_-6px_rgba(14,116,180,0.14)]'
                            }`}
                          >
                            {m.kind === 'story_reply' && (
                              <p className={`text-[11px] font-semibold ${isMine ? 'text-sky-100' : 'text-sky-600'}`}>
                                Replied to a story
                              </p>
                            )}
                            {m.kind === 'post_share' && (
                              <button
                                type="button"
                                onClick={() => onOpenPostRef?.()}
                                className={`w-full text-left rounded-xl overflow-hidden border transition-opacity hover:opacity-95 ${
                                  isMine
                                    ? 'bg-white/15 border-white/25 text-white'
                                    : 'bg-sky-50/70 border-sky-200 text-[#0f2744]'
                                }`}
                              >
                                {m.mediaUrl && (
                                  <img
                                    src={m.mediaUrl}
                                    alt={m.attachmentTitle || 'Shared post'}
                                    referrerPolicy="no-referrer"
                                    className="w-full max-h-44 object-cover"
                                  />
                                )}
                                <div className="p-2.5 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className={`text-[10px] font-semibold uppercase tracking-wide ${isMine ? 'text-sky-100' : 'text-sky-600'}`}>
                                      {m.attachmentTitle || 'Shared Post'}
                                    </p>
                                    <p className="text-xs font-medium line-clamp-2 mt-0.5">{m.text}</p>
                                  </div>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                </div>
                              </button>
                            )}
                            {m.kind === 'project' && m.attachmentTitle && (
                              <p className={`text-xs font-semibold ${isMine ? 'text-sky-50' : 'text-sky-600'}`}>
                                Project shared · {m.attachmentTitle}
                              </p>
                            )}
                            {m.kind === 'invite' && (
                              <p className={`text-xs font-semibold ${isMine ? 'text-sky-50' : 'text-emerald-600'}`}>
                                Collaboration invitation
                              </p>
                            )}
                            {m.kind === 'voice' && m.mediaUrl && (
                              <div className="space-y-1">
                                <p className={`text-[11px] font-semibold flex items-center gap-1 ${isMine ? 'text-sky-50' : 'text-sky-600'}`}>
                                  <Mic className="w-3 h-3" /> Voice note{m.audioDurationSec ? ` · ${m.audioDurationSec}s` : ''}
                                </p>
                                <audio controls src={m.mediaUrl} className="h-8 max-w-[230px]" />
                              </div>
                            )}
                            {m.kind === 'media' && m.mediaUrl && m.mediaType === 'image' && (
                              <img
                                src={m.mediaUrl}
                                alt={m.attachmentTitle || 'Shared image'}
                                className="rounded-xl max-h-64 w-auto object-cover"
                              />
                            )}
                            {m.kind === 'media' && m.mediaUrl && m.mediaType === 'video' && (
                              <video
                                src={m.mediaUrl}
                                controls
                                playsInline
                                className="rounded-xl max-h-64 w-full bg-[#0f2744]"
                              />
                            )}
                            {m.replyToText && !isUnsent && (
                              <div
                                className={`text-[11px] rounded-lg px-2.5 py-1.5 border-l-2 ${
                                  isMine
                                    ? 'bg-white/15 border-sky-100 text-sky-50'
                                    : 'bg-sky-50 border-sky-400 text-[#334e68]'
                                }`}
                              >
                                <span className="font-semibold block">{m.replyToSender || 'Message'}</span>
                                <span className="line-clamp-1 opacity-85">{m.replyToText}</span>
                              </div>
                            )}
                            {isUnsent ? (
                              <p className="italic opacity-75 text-xs">This message was unsent.</p>
                            ) : m.kind !== 'voice' && m.kind !== 'post_share' ? (
                              <p className="whitespace-pre-wrap break-words">{m.text}</p>
                            ) : null}
                          </div>

                          {!isUnsent && (
                            <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                aria-label="Reply to message"
                                title="Reply"
                                onClick={() => setReplyingTo(m)}
                                className="w-7 h-7 rounded-full bg-white border border-sky-200 text-[#4b6584] hover:text-sky-600 flex items-center justify-center"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                              {onReactMessage && (
                                <button
                                  type="button"
                                  aria-label="React to message"
                                  onClick={() => setActiveReactionMsgId(pickerOpen ? null : m.id)}
                                  className="w-7 h-7 rounded-full bg-white border border-sky-200 text-[#4b6584] hover:text-sky-600 flex items-center justify-center"
                                >
                                  <SmilePlus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isMine && (
                                <button
                                  type="button"
                                  aria-label="Unsend message"
                                  title="Unsend"
                                  onClick={async () => {
                                    await deleteChatMessage(activeConv.id, m.id, currentUser.uid);
                                    setLocalDeletedIds((prev) => new Set([...Array.from(prev), m.id]));
                                    onToast('Message unsent.');
                                  }}
                                  className="w-7 h-7 rounded-full bg-white border border-sky-200 text-[#4b6584] hover:text-rose-600 flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {pickerOpen && onReactMessage && (
                          <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-sky-200 shadow-lg">
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  setActiveReactionMsgId(null);
                                  void onReactMessage(activeConv.id, m.id, emoji);
                                }}
                                className="w-7 h-7 rounded-full hover:bg-sky-50 text-base flex items-center justify-center transition-transform hover:scale-110"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}

                        {Object.keys(groupedReactions).length > 0 && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-sky-200 shadow-sm text-xs">
                            {Object.entries(groupedReactions).map(([emoji, count]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => onReactMessage?.(activeConv.id, m.id, emoji)}
                                className="inline-flex items-center gap-0.5 hover:scale-110 transition-transform"
                              >
                                <span>{emoji}</span>
                                {count > 1 && <span className="text-[10px] font-semibold text-[#4b6584]">{count}</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
                {typingUsers.length > 0 && (
                  <p className="text-xs text-[#4b6584] italic">
                    {typingUsers.join(', ')} typing…
                  </p>
                )}
              </div>

              {replyingTo && (
                <div className="px-4 py-2 bg-sky-50 border-t border-sky-100 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 border-l-2 border-sky-500 pl-2.5">
                    <p className="font-semibold text-sky-700">
                      Replying to {replyingTo.senderId === currentUser.uid ? 'yourself' : replyingTo.senderName}
                    </p>
                    <p className="text-[#4b6584] truncate">{replyingTo.text}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Cancel reply"
                    onClick={() => setReplyingTo(null)}
                    className="p-1 rounded-full hover:bg-sky-100 text-[#4b6584]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={(e) => void handleSend(e)} className="p-4 border-t border-sky-100 bg-white flex items-center gap-2">
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleMediaPick(file);
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => mediaInputRef.current?.click()}
                  aria-label="Attach image or video"
                  title="Attach image or video"
                  className="w-10 h-10 rounded-xl border border-sky-200 bg-sky-50/60 flex items-center justify-center text-sky-600 hover:bg-sky-100 disabled:opacity-50 shrink-0 transition-colors"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => void handleToggleVoiceRecord()}
                  aria-label={recordingVoice ? 'Stop and send voice message' : 'Record voice message'}
                  title={recordingVoice ? 'Stop & send voice note' : 'Record voice note'}
                  className={`h-10 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
                    recordingVoice
                      ? 'bg-rose-500 border-rose-500 text-white animate-pulse'
                      : 'border-sky-200 bg-sky-50/60 text-sky-600 hover:bg-sky-100'
                  }`}
                >
                  {recordingVoice ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-white" />
                      {recordSeconds}s
                    </>
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <input
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    onTypingChange(activeConv.id, e.target.value.length > 0);
                  }}
                  placeholder={
                    recordingVoice
                      ? 'Recording voice message… tap stop to send'
                      : uploadingMedia
                      ? 'Uploading media…'
                      : 'Write a message…'
                  }
                  maxLength={2000}
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] placeholder:text-[#4b6584]/70 focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400"
                />
                <button
                  type="submit"
                  className="btn-sky px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Create Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-[#d6ecfc] shadow-xl rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                New group conversation
              </h3>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateGroupSubmit(e)} className="space-y-4">
              <input
                required
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Climate Hardware Roundtable"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {profiles
                  .filter((p) => p.uid !== currentUser.uid)
                  .map((p) => (
                    <label
                      key={p.uid}
                      className="flex items-center gap-2.5 text-sm cursor-pointer p-1.5 rounded-lg hover:bg-sky-50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(p.uid)}
                        onChange={(e) => {
                          setSelectedMembers((prev) =>
                            e.target.checked ? [...prev, p.uid] : prev.filter((id) => id !== p.uid)
                          );
                        }}
                        className="accent-sky-500"
                      />
                      <span className="text-[#0f2744] font-medium">{p.name}</span>
                      <span className="text-xs text-[#4b6584] truncate">{p.city}</span>
                    </label>
                  ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4b6584] hover:text-[#0f2744]"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-sky px-4 py-2 rounded-xl text-xs font-medium">
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Project Modal */}
      {showShareProject && activeConv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-[#d6ecfc] shadow-xl rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Share a project idea
              </h3>
              <button
                type="button"
                onClick={() => setShowShareProject(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-sky-100 max-h-64 overflow-y-auto">
              {projects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    void onSendMessage(
                      activeConv.id,
                      `${proj.tagline} — Currently at ${proj.stage} stage, seeking ${proj.neededRoles.join(', ') || 'collaborators'}.`,
                      'project',
                      proj.title,
                      proj.id
                    );
                    setShowShareProject(false);
                  }}
                  className="w-full py-3 text-left hover:bg-sky-50 px-2.5 rounded-lg transition-colors"
                >
                  <p className="text-sm font-semibold text-[#0f2744]">{proj.title}</p>
                  <p className="text-xs text-[#4b6584]">{proj.stage} · {proj.industry}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 24h DM Note Composer Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4">
          <div className="bg-white border border-[#d6ecfc] shadow-xl rounded-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-[#0f2744]">
                Leave a 24h Note
              </h3>
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="p-1 rounded-lg hover:bg-sky-50 text-[#4b6584]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handlePublishNote(e)} className="space-y-3">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-sky-50/70 border border-sky-100">
                <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="sm" />
                <input
                  required
                  maxLength={60}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Share a quick thought (max 60 chars)…"
                  className="flex-1 bg-transparent text-sm text-[#0f2744] placeholder:text-[#4b6584] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f4f9ff] border border-sky-200">
                <Music className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <input
                  maxLength={40}
                  value={noteMusic}
                  onChange={(e) => setNoteMusic(e.target.value)}
                  placeholder="Optional focus track or vibe…"
                  className="flex-1 bg-transparent text-xs text-[#0f2744] placeholder:text-[#4b6584] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                {myActiveNote && onDeleteNote ? (
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={async () => {
                      setSavingNote(true);
                      try {
                        await onDeleteNote(myActiveNote.id);
                        setNoteText('');
                        setNoteMusic('');
                        setShowNoteModal(false);
                      } finally {
                        setSavingNote(false);
                      }
                    }}
                    className="px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl disabled:opacity-50"
                  >
                    Clear note
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(false)}
                    className="px-4 py-2 text-xs font-medium text-[#4b6584] hover:text-[#0f2744]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingNote || !noteText.trim()}
                    className="btn-sky px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
                  >
                    {savingNote ? 'Sharing…' : 'Share Note'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
