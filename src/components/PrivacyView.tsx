import { useEffect, useState } from 'react';
import { Activity, Bell, Download, Globe, Lock, Moon, ShieldAlert, ShieldCheck, Sun, Trash2, UserX } from 'lucide-react';
import type {
  ActivityLogRecord,
  FeedPreferences,
  NotificationSettings,
  SafetyReportRecord,
  UserPrivateContact,
  UserProfile,
} from '../shared/types';
import { fetchFeedPreferences, saveFeedPreferences } from '../lib/ecosystemApi';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  deleteUserAccount,
  exportUserData,
  loadActivityHistory,
  loadModerationReports,
  loadNotificationSettings,
  loadPrivateContact,
  saveNotificationSettings,
  savePrivateContact,
  saveUserProfile,
  submitVerification,
  unblockUser,
  unrestrictUser,
  updateReportStatus,
} from '../lib/dataService';
import { auth } from '../lib/firebase';

const ADMIN_EMAIL = 'kaur131313jas@gmail.com';

interface PrivacyViewProps {
  currentUser: UserProfile | null;
  blockedIds: string[];
  restrictedIds?: string[];
  profiles: UserProfile[];
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onBlockedUpdated: (nextIds: string[]) => void;
  onRestrictedUpdated?: (nextIds: string[]) => void;
  onNotifSettingsUpdated?: (settings: NotificationSettings) => void;
  onFeedPrefsUpdated?: (prefs: FeedPreferences) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

export function PrivacyView({
  currentUser,
  blockedIds,
  restrictedIds = [],
  profiles,
  darkMode = false,
  onToggleDarkMode,
  onProfileUpdated,
  onBlockedUpdated,
  onRestrictedUpdated,
  onNotifSettingsUpdated,
  onFeedPrefsUpdated,
  onRequireAuth,
  onToast,
}: PrivacyViewProps) {
  const [contact, setContact] = useState<UserPrivateContact>({
    uid: currentUser?.uid || '',
    email: '',
    phone: '',
    contactVisibility: 'connections',
    hideEmail: true,
    hidePhone: true,
  });
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>({
    ...DEFAULT_NOTIFICATION_SETTINGS,
  });
  const [saving, setSaving] = useState(false);
  const [savingNotif, setSavingNotif] = useState(false);
  const [affiliation, setAffiliation] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [verifSending, setVerifSending] = useState(false);
  const [reports, setReports] = useState<SafetyReportRecord[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [feedPrefs, setFeedPrefs] = useState<FeedPreferences>({
    topics: [],
    preferredRoles: [],
    language: 'en',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  const [topicsInput, setTopicsInput] = useState('');
  const [rolesInput, setRolesInput] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const isVerifiedAdmin = Boolean(
    auth.currentUser?.emailVerified &&
      auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    if (!currentUser) return;
    loadPrivateContact(currentUser.uid)
      .then((c) => setContact(c))
      .catch(() => {});
    loadNotificationSettings(currentUser.uid)
      .then((s) => setNotifSettings(s))
      .catch(() => {});
    loadActivityHistory(currentUser.uid)
      .then(setActivityLogs)
      .catch(() => {});
    fetchFeedPreferences()
      .then((p) => {
        setFeedPrefs(p);
        setTopicsInput((p.topics || []).join(', '));
        setRolesInput((p.preferredRoles || []).join(', '));
      })
      .catch(() => {});
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !isVerifiedAdmin) return;
    setReportsLoading(true);
    loadModerationReports()
      .then(setReports)
      .catch(() => setReports([]))
      .finally(() => setReportsLoading(false));
  }, [currentUser, isVerifiedAdmin]);

  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="surface-sky-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 p-8 lg:p-10 flex flex-col justify-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-500">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="font-display font-semibold text-2xl text-[#0f2744]">
              Identity &amp; privacy controls
            </h2>
            <p className="text-sm text-[#4b6584] leading-relaxed">
              Sign in to configure profile visibility, protect private contact details, manage blocked accounts, and request verification.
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
              src="/src/assets/images/founder_recording_intro_1798276805370.jpg"
              alt="Founder in a bright studio managing verified identity"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover md:absolute md:inset-0"
            />
          </div>
        </div>
      </div>
    );
  }

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await Promise.all([
        saveUserProfile(currentUser),
        savePrivateContact({ ...contact, uid: currentUser.uid }),
      ]);
      onToast('Privacy and contact preferences saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifSending(true);
    try {
      await submitVerification({
        uid: currentUser.uid,
        fullName: currentUser.name,
        affiliation: affiliation.trim(),
        proofUrl: proofUrl.trim(),
      });
      setAffiliation('');
      setProofUrl('');
      onToast('Verification request submitted for review.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not submit verification.');
    } finally {
      setVerifSending(false);
    }
  };

  const handleUnblock = async (targetId: string) => {
    try {
      await unblockUser(currentUser.uid, targetId);
      onBlockedUpdated(blockedIds.filter((id) => id !== targetId));
      onToast('User unblocked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not unblock user.');
    }
  };

  const handleUnrestrict = async (targetId: string) => {
    try {
      await unrestrictUser(currentUser.uid, targetId);
      onRestrictedUpdated?.(restrictedIds.filter((id) => id !== targetId));
      onToast('Account restriction removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not remove restriction.');
    }
  };

  const handleSaveNotifSettings = async () => {
    setSavingNotif(true);
    try {
      await saveNotificationSettings(currentUser.uid, notifSettings);
      onNotifSettingsUpdated?.(notifSettings);
      onToast('Notification preferences saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save notification preferences.');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleReportStatus = async (reportId: string, status: 'reviewed' | 'resolved') => {
    try {
      await updateReportStatus(reportId, status);
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
      onToast(`Report marked ${status}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update report.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      <div className="border-b border-sky-200/70 pb-4">
        <h2 className="font-display font-semibold text-2xl text-[#0f2744] tracking-tight">
          Trust, security &amp; privacy
        </h2>
        <p className="text-sm text-[#4b6584]">
          Control profile visibility, keep private contact details strictly on your device, and manage who can see your online status.
        </p>
      </div>

      {/* Security Architecture Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl surface-sky-card space-y-1">
          <p className="text-xs font-semibold text-sky-600 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-sky-500" /> Private Contact Vault
          </p>
          <p className="text-xs text-[#4b6584] leading-relaxed">
            Email and phone preferences are stored privately per account and never exposed on public profiles.
          </p>
        </div>
        <div className="p-4 rounded-2xl surface-sky-card space-y-1">
          <p className="text-xs font-semibold text-sky-600 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-500" /> Verified Auth &amp; Access
          </p>
          <p className="text-xs text-[#4b6584] leading-relaxed">
            Media uploads, Classroom sync, and real-time sockets are protected by Google authentication.
          </p>
        </div>
        <div className="p-4 rounded-2xl surface-sky-card space-y-1">
          <p className="text-xs font-semibold text-sky-600 inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-sky-500" /> Rate-Limited Media &amp; AI
          </p>
          <p className="text-xs text-[#4b6584] leading-relaxed">
            API keys remain strictly server-side while uploads are validated for type and size.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSavePrivacy(e)}
        className="surface-sky-card rounded-2xl p-6 space-y-5"
      >
        <h3 className="font-display font-semibold text-sm text-[#0f2744]">
          Visibility &amp; messaging controls
        </h3>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-[#0f2744]">Private profile</p>
            <p className="text-xs text-[#4b6584]">Hide your profile from public discovery feeds and search.</p>
          </div>
          <input
            type="checkbox"
            checked={currentUser.isPrivate}
            onChange={(e) => onProfileUpdated({ ...currentUser, isPrivate: e.target.checked })}
            className="mt-1 w-4 h-4 accent-sky-500"
          />
        </label>

        <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-sky-100">
          <div>
            <p className="text-sm font-medium text-[#0f2744]">Show my online status to others</p>
            <p className="text-xs text-[#4b6584]">Display a live green presence indicator in chat when you are active.</p>
          </div>
          <input
            type="checkbox"
            checked={currentUser.showOnlineStatus !== false}
            onChange={(e) =>
              onProfileUpdated({ ...currentUser, showOnlineStatus: e.target.checked })
            }
            className="mt-1 w-4 h-4 accent-sky-500"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-sky-100">
          <div>
            <label className="block text-xs font-medium text-[#334e68] mb-1">
              Who can view social links
            </label>
            <select
              value={currentUser.socialVisibility}
              onChange={(e) =>
                onProfileUpdated({
                  ...currentUser,
                  socialVisibility: e.target.value as UserProfile['socialVisibility'],
                })
              }
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            >
              <option value="everyone">Everyone</option>
              <option value="connections">Connections only</option>
              <option value="nobody">Only me</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334e68] mb-1">
              Who can message me
            </label>
            <select
              value={currentUser.messagePrivacy}
              onChange={(e) =>
                onProfileUpdated({
                  ...currentUser,
                  messagePrivacy: e.target.value as UserProfile['messagePrivacy'],
                })
              }
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            >
              <option value="everyone">Everyone</option>
              <option value="connections">Connections only (others go to Requests)</option>
              <option value="nobody">No unsolicited messages</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-sky-100 space-y-4">
          <h3 className="font-display font-semibold text-sm text-[#0f2744]">
            Private contact vault
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Email address</label>
              <input
                type="email"
                value={contact.email}
                onChange={(e) => setContact({ ...contact, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">Phone number</label>
              <input
                type="tel"
                value={contact.phone}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                placeholder="+1 555 010 0000"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-[#334e68]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={contact.hideEmail}
                onChange={(e) => setContact({ ...contact, hideEmail: e.target.checked })}
                className="accent-sky-500"
              />
              Hide email from all members
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={contact.hidePhone}
                onChange={(e) => setContact({ ...contact, hidePhone: e.target.checked })}
                className="accent-sky-500"
              />
              Hide phone number from all members
            </label>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="btn-sky px-5 py-2 rounded-xl text-xs font-medium"
          >
            {saving ? 'Saving…' : 'Save Privacy Settings'}
          </button>
        </div>
      </form>

      {/* Verification Request */}
      <form
        onSubmit={(e) => void handleVerification(e)}
        className="surface-sky-card rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sky-500" />
          <h3 className="font-display font-semibold text-sm text-[#0f2744]">
            Identity verification
          </h3>
        </div>
        <p className="text-xs text-[#4b6584]">
          {currentUser.verified
            ? 'Your profile is verified.'
            : 'Request a verified founder, creator, or builder badge by sharing your organization or work link.'}
        </p>
        {!currentUser.verified && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              value={affiliation}
              onChange={(e) => setAffiliation(e.target.value)}
              placeholder="Startup, university, or company"
              className="px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            />
            <input
              value={proofUrl}
              onChange={(e) => setProofUrl(e.target.value)}
              placeholder="Public proof URL (https://...)"
              className="px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            />
          </div>
        )}
        {!currentUser.verified && (
          <button
            type="submit"
            disabled={verifSending}
            className="px-4 py-2 rounded-xl border border-sky-200 bg-sky-50/70 text-[#0f2744] text-xs font-medium hover:bg-sky-100 transition-colors"
          >
            {verifSending ? 'Submitting…' : 'Request Verification'}
          </button>
        )}
      </form>

      {/* Appearance & Dark Mode */}
      {onToggleDarkMode && (
        <div className="surface-sky-card rounded-2xl p-6 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
              {darkMode ? <Moon className="w-4 h-4 text-sky-400" /> : <Sun className="w-4 h-4 text-sky-500" />}
              Appearance Theme
            </h3>
            <p className="text-xs text-[#4b6584]">
              Switch between Sky Blue &amp; White light mode and sleek midnight dark mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
          >
            {darkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>
      )}

      {/* Notification Preferences */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-sky-500" />
            Notification settings
          </h3>
          <button
            type="button"
            disabled={savingNotif}
            onClick={() => void handleSaveNotifSettings()}
            className="btn-sky px-3.5 py-1.5 rounded-xl text-xs font-semibold"
          >
            {savingNotif ? 'Saving…' : 'Save Preferences'}
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {([
            ['likes', 'Likes on posts & reels'],
            ['comments', 'Comments & replies'],
            ['follows', 'New followers'],
            ['mentions', '@Mentions & tags'],
            ['messages', 'Direct & group messages'],
            ['storyReplies', 'Story reactions & replies'],
          ] as Array<[keyof NotificationSettings, string]>).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-sky-50/70 border border-sky-100 cursor-pointer"
            >
              <span className="font-medium text-[#0f2744]">{label}</span>
              <input
                type="checkbox"
                checked={notifSettings[key]}
                onChange={(e) =>
                  setNotifSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                className="w-4 h-4 accent-sky-500"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Restricted Accounts */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-3">
        <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
          <UserX className="w-4 h-4 text-sky-500" />
          Restricted accounts ({restrictedIds.length})
        </h3>
        <p className="text-xs text-[#4b6584]">
          Restricted members are hidden from your feed without sending them a block notice.
        </p>
        {restrictedIds.length === 0 ? (
          <p className="text-xs text-[#4b6584]">No accounts restricted.</p>
        ) : (
          <div className="divide-y divide-sky-100">
            {restrictedIds.map((id) => {
              const p = profiles.find((pr) => pr.uid === id);
              return (
                <div key={id} className="py-2.5 flex items-center justify-between text-sm text-[#0f2744]">
                  <span>{p?.name || id}</span>
                  <button
                    type="button"
                    onClick={() => void handleUnrestrict(id)}
                    className="inline-flex items-center gap-1 text-xs text-sky-600 hover:underline"
                  >
                    Unrestrict
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Blocked Users */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-3">
        <h3 className="font-display font-semibold text-sm text-[#0f2744]">
          Blocked accounts ({blockedIds.length})
        </h3>
        {blockedIds.length === 0 ? (
          <p className="text-xs text-[#4b6584]">You have not blocked anyone.</p>
        ) : (
          <div className="divide-y divide-sky-100">
            {blockedIds.map((id) => {
              const p = profiles.find((pr) => pr.uid === id);
              return (
                <div key={id} className="py-2.5 flex items-center justify-between text-sm text-[#0f2744]">
                  <span>{p?.name || id}</span>
                  <button
                    type="button"
                    onClick={() => void handleUnblock(id)}
                    className="inline-flex items-center gap-1 text-xs text-[#4b6584] hover:text-sky-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Unblock
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Moderation Queue */}
      {isVerifiedAdmin && (
        <div className="surface-sky-card border-sky-300 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-sky-500" />
            <h3 className="font-display font-semibold text-sm text-[#0f2744]">
              Content moderation queue ({reports.length})
            </h3>
          </div>
          {reportsLoading ? (
            <p className="text-xs text-[#4b6584]">Loading submitted reports…</p>
          ) : reports.length === 0 ? (
            <p className="text-xs text-[#4b6584]">No safety reports require review.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl bg-sky-50/55 border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#0f2744]">
                      {rep.targetType} · {rep.reason} · <span className="font-normal text-[#4b6584]">{rep.status}</span>
                    </p>
                    {rep.details && (
                      <p className="text-xs text-[#334e68]">{rep.details}</p>
                    )}
                    <p className="text-[11px] text-[#4b6584]/80">
                      Target: {rep.targetId} · {new Date(rep.createdAtMs).toLocaleDateString()}
                    </p>
                  </div>
                  {rep.status !== 'resolved' && (
                    <div className="flex items-center gap-2 shrink-0">
                      {rep.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => void handleReportStatus(rep.id, 'reviewed')}
                          className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-[#334e68] text-xs font-medium hover:bg-sky-50"
                        >
                          Mark Reviewed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleReportStatus(rep.id, 'resolved')}
                        className="btn-sky px-3 py-1.5 rounded-lg text-xs font-medium"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Activity History */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-3">
        <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
          <Activity className="w-4 h-4 text-sky-500" />
          Account activity history ({activityLogs.length})
        </h3>
        {activityLogs.length === 0 ? (
          <p className="text-xs text-[#4b6584]">Recent posts, profile updates, and safety actions will appear here.</p>
        ) : (
          <div className="divide-y divide-sky-100 max-h-60 overflow-y-auto">
            {activityLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#0f2744]">{log.summary}</span>
                <span className="text-[#64748b] shrink-0 tabular-nums">
                  {new Date(log.createdAtMs).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feed Personalization & Localization */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="font-display font-semibold text-sm text-[#0f2744] dark:text-white inline-flex items-center gap-2">
            <Globe className="w-4 h-4 text-sky-500" />
            Feed personalization &amp; localization
          </h3>
          <p className="text-xs text-[#4b6584] dark:text-slate-300">
            Tune topics, preferred collaborator roles, language, and time zone for your Meridian experience.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium text-[#334e68] dark:text-slate-300 mb-1">Topics (comma separated)</label>
            <input
              value={topicsInput}
              onChange={(e) => setTopicsInput(e.target.value)}
              placeholder="AI, Climate Tech, SaaS, Design"
              className="w-full px-3 py-2 rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            />
          </div>
          <div>
            <label className="block font-medium text-[#334e68] dark:text-slate-300 mb-1">Preferred roles (comma separated)</label>
            <input
              value={rolesInput}
              onChange={(e) => setRolesInput(e.target.value)}
              placeholder="Founder, Developer, Investor"
              className="w-full px-3 py-2 rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            />
          </div>
          <div>
            <label className="block font-medium text-[#334e68] dark:text-slate-300 mb-1">Preferred language</label>
            <select
              value={feedPrefs.language}
              onChange={(e) => setFeedPrefs({ ...feedPrefs, language: e.target.value as FeedPreferences['language'] })}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            >
              <option value="en">English (en)</option>
              <option value="es">Español (es)</option>
              <option value="fr">Français (fr)</option>
              <option value="hi">हिन्दी (hi)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#334e68] dark:text-slate-300 mb-1">Time zone</label>
            <input
              value={feedPrefs.timeZone}
              onChange={(e) => setFeedPrefs({ ...feedPrefs, timeZone: e.target.value })}
              placeholder="UTC"
              className="w-full px-3 py-2 rounded-xl bg-[#f4f9ff] dark:bg-[#17263d] border border-sky-200 dark:border-[#274169] text-[#0f2744] dark:text-white"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingPrefs}
            onClick={async () => {
              setSavingPrefs(true);
              try {
                const payload: FeedPreferences = {
                  topics: topicsInput.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 15),
                  preferredRoles: rolesInput.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
                  language: feedPrefs.language,
                  timeZone: feedPrefs.timeZone.trim() || 'UTC',
                };
                const saved = await saveFeedPreferences(payload);
                setFeedPrefs(saved);
                onFeedPrefsUpdated?.(saved);
                onToast('Personalization preferences saved.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Could not save preferences.');
              } finally {
                setSavingPrefs(false);
              }
            }}
            className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
          >
            {savingPrefs ? 'Saving…' : 'Save Preferences'}
          </button>
        </div>
      </div>

      {/* Data Export & Safe Account Deletion */}
      <div className="surface-sky-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-[#0f2744] inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-sky-500" />
              Export your data
            </h3>
            <p className="text-xs text-[#4b6584]">
              Download a JSON archive of your profile, posts, reels, stories, collections, and activity log.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                const archive = await exportUserData(currentUser.uid);
                const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `meridian-data-${currentUser.handle || 'export'}.json`;
                a.click();
                URL.revokeObjectURL(url);
                onToast('Data archive downloaded.');
              } catch {
                onToast('Could not export account data.');
              } finally {
                setExporting(false);
              }
            }}
            className="btn-sky px-4 py-2 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Preparing…' : 'Download JSON'}
          </button>
        </div>

        <div className="pt-4 border-t border-rose-100 space-y-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-rose-700 inline-flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Delete account data
            </h3>
            <p className="text-xs text-[#4b6584]">
              Removes your profile, posts, reels, stories, and saved settings from Meridian storage. Type{' '}
              <strong className="text-rose-700">DELETE</strong> to confirm.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="flex-1 px-3 py-2 text-xs rounded-xl bg-rose-50/40 border border-rose-200 text-[#0f2744] outline-none focus:border-rose-400"
            />
            <button
              type="button"
              disabled={deletingAccount || deleteConfirmText.trim() !== 'DELETE'}
              onClick={async () => {
                setDeletingAccount(true);
                try {
                  await deleteUserAccount(currentUser.uid);
                  setDeleteConfirmText('');
                  onToast('Account data deleted. Signing out…');
                  await auth.signOut().catch(() => {});
                } catch {
                  onToast('Could not delete account data.');
                } finally {
                  setDeletingAccount(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-40 hover:bg-rose-700 shrink-0"
            >
              {deletingAccount ? 'Deleting…' : 'Delete My Account'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
