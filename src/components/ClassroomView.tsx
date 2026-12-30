import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  FolderPlus,
  GraduationCap,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addRosterMember,
  ClassroomAnnouncement,
  ClassroomAuthError,
  ClassroomCourse,
  ClassroomCourseWork,
  ClassroomMaterialItem,
  ClassroomRosterMember,
  ClassroomSubmission,
  ClassroomTopic,
  createAnnouncement,
  createCourse,
  createCourseWork,
  createCourseWorkMaterial,
  createTopic,
  deleteAnnouncement,
  deleteCourse,
  deleteCourseWork,
  deleteCourseWorkMaterial,
  listAnnouncements,
  listCourses,
  listCourseWork,
  listCourseWorkMaterials,
  listStudents,
  listStudentSubmissions,
  listTeachers,
  listTopics,
  removeRosterMember,
  updateCourseState,
} from '../lib/classroomApi';
import {
  signInWithGoogleWorkspace,
  subscribeWorkspaceAccessToken,
} from '../lib/firebase';

interface ClassroomViewProps {
  authReady: boolean;
  hasSignedInUser: boolean;
  onToast: (msg: string) => void;
}

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  execute: () => Promise<void>;
}

type CourseTab = 'stream' | 'classwork' | 'people';

function formatDueDate(due?: { year: number; month: number; day: number }): string {
  if (!due) return 'No due date';
  const d = new Date(due.year, due.month - 1, due.day);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatIsoShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function submissionLabel(state?: ClassroomSubmission['state']): string {
  switch (state) {
    case 'TURNED_IN':
      return 'Turned in';
    case 'RETURNED':
      return 'Graded / Returned';
    case 'RECLAIMED_BY_STUDENT':
      return 'Reclaimed';
    case 'CREATED':
      return 'In progress';
    default:
      return 'Assigned';
  }
}

export function ClassroomView({
  authReady,
  hasSignedInUser,
  onToast,
}: ClassroomViewProps) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseFilter, setCourseFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [activeTab, setActiveTab] = useState<CourseTab>('stream');

  // Selected course live data
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [materials, setMaterials] = useState<ClassroomMaterialItem[]>([]);
  const [topics, setTopics] = useState<ClassroomTopic[]>([]);
  const [teachers, setTeachers] = useState<ClassroomRosterMember[]>([]);
  const [students, setStudents] = useState<ClassroomRosterMember[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ALL');

  // Expanded submissions per assignment
  const [submissionsByWork, setSubmissionsByWork] = useState<Record<string, ClassroomSubmission[]>>({});
  const [loadingWorkId, setLoadingWorkId] = useState<string | null>(null);

  // Forms / composer modals
  const [newCourseOpen, setNewCourseOpen] = useState(false);
  const [courseName, setCourseName] = useState('');
  const [courseSection, setCourseSection] = useState('');
  const [courseRoom, setCourseRoom] = useState('');
  const [courseDesc, setCourseDesc] = useState('');

  const [announcementText, setAnnouncementText] = useState('');

  const [newWorkOpen, setNewWorkOpen] = useState(false);
  const [workKind, setWorkKind] = useState<'assignment' | 'material' | 'topic'>('assignment');
  const [workTitle, setWorkTitle] = useState('');
  const [workDesc, setWorkDesc] = useState('');
  const [workPoints, setWorkPoints] = useState('100');
  const [workDueDate, setWorkDueDate] = useState('');
  const [workTopicId, setWorkTopicId] = useState('');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteRole, setInviteRole] = useState<'student' | 'teacher'>('student');
  const [inviteEmail, setInviteEmail] = useState('');

  // Mandatory explicit confirmation dialog for every Classroom mutation
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token) => {
      setAccessToken(token);
    });
  }, []);

  const isCheckingAuth = !authReady;
  const needsAuth = !accessToken;

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ClassroomAuthError) {
        setAuthNotice(err.message);
        setErrorBanner(null);
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMessage;
      setErrorBanner(msg);
      onToast(msg);
    },
    [onToast]
  );

  const loadCoursesData = useCallback(async () => {
    if (!accessToken) return;
    setCoursesLoading(true);
    setErrorBanner(null);
    try {
      const states =
        courseFilter === 'ALL'
          ? (['ACTIVE', 'ARCHIVED', 'PROVISIONED'] as Array<'ACTIVE' | 'ARCHIVED' | 'PROVISIONED'>)
          : courseFilter === 'ARCHIVED'
          ? (['ARCHIVED'] as Array<'ARCHIVED'>)
          : (['ACTIVE', 'PROVISIONED'] as Array<'ACTIVE' | 'PROVISIONED'>);
      const list = await listCourses(states);
      setCourses(list);
      setSelectedCourseId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id || '';
      });
    } catch (err) {
      handleApiError(err, 'Could not load Google Classroom courses.');
    } finally {
      setCoursesLoading(false);
    }
  }, [accessToken, courseFilter, handleApiError]);

  useEffect(() => {
    if (accessToken) {
      void loadCoursesData();
    } else {
      setCourses([]);
      setSelectedCourseId('');
    }
  }, [accessToken, loadCoursesData]);

  const loadSelectedCourseDetails = useCallback(
    async (courseId: string) => {
      if (!accessToken || !courseId) return;
      setDetailsLoading(true);
      setErrorBanner(null);
      setSubmissionsByWork({});
      try {
        const [ann, work, mats, topList, teachList, studList] = await Promise.all([
          listAnnouncements(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
          listCourseWork(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
          listCourseWorkMaterials(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
          listTopics(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
          listTeachers(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
          listStudents(courseId).catch((e) => {
            if (e instanceof ClassroomAuthError) throw e;
            return [];
          }),
        ]);
        setAnnouncements(ann);
        setCourseWork(work);
        setMaterials(mats);
        setTopics(topList);
        setTeachers(teachList);
        setStudents(studList);
        setSelectedTopicId('ALL');
      } catch (err) {
        handleApiError(err, 'Could not load course details.');
      } finally {
        setDetailsLoading(false);
      }
    },
    [accessToken, handleApiError]
  );

  useEffect(() => {
    if (selectedCourseId && accessToken) {
      void loadSelectedCourseDetails(selectedCourseId);
    } else {
      setAnnouncements([]);
      setCourseWork([]);
      setMaterials([]);
      setTopics([]);
      setTeachers([]);
      setStudents([]);
    }
  }, [selectedCourseId, accessToken, loadSelectedCourseDetails]);

  const handleGoogleConnect = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setErrorBanner(null);
    try {
      const result = await signInWithGoogleWorkspace();
      if (!result.accessToken) {
        setAuthNotice(
          'Google sign-in succeeded, but Classroom permissions were not granted. Please allow Classroom access when signing in.'
        );
      } else {
        onToast('Connected to Google Classroom.');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        setAuthNotice(
          'Sign-in was cancelled or pop-ups were blocked. Please allow pop-ups and try again.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      handleApiError(err, 'Google Classroom request failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const toggleAssignmentSubmissions = async (courseId: string, workId: string) => {
    if (submissionsByWork[workId]) {
      setSubmissionsByWork((prev) => {
        const next = { ...prev };
        delete next[workId];
        return next;
      });
      return;
    }
    setLoadingWorkId(workId);
    try {
      const subs = await listStudentSubmissions(courseId, workId);
      setSubmissionsByWork((prev) => ({ ...prev, [workId]: subs }));
    } catch (err) {
      handleApiError(err, 'Unable to inspect submissions for this item.');
    } finally {
      setLoadingWorkId(null);
    }
  };

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.section || '').toLowerCase().includes(q) ||
        (c.room || '').toLowerCase().includes(q)
    );
  }, [courses, courseSearch]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const topicMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of topics) m.set(t.topicId, t.name);
    return m;
  }, [topics]);

  const visibleWork = useMemo(() => {
    if (selectedTopicId === 'ALL') return courseWork;
    return courseWork.filter((w) => w.topicId === selectedTopicId);
  }, [courseWork, selectedTopicId]);

  const visibleMaterials = useMemo(() => {
    if (selectedTopicId === 'ALL') return materials;
    return materials.filter((m) => m.topicId === selectedTopicId);
  }, [materials, selectedTopicId]);

  // 1. Auth loading spinner
  if (isCheckingAuth) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="surface-sky-card rounded-2xl p-6 animate-pulse space-y-3">
          <div className="h-6 w-48 rounded-lg bg-sky-100" />
          <div className="h-4 w-72 rounded-lg bg-sky-50" />
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-sky-card rounded-2xl p-5 h-36 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  // 2. Signed-out / Missing token connect screen (no fake Workspace data!)
  if (needsAuth) {
    return (
      <div className="max-w-3xl mx-auto py-8">
        <div className="surface-sky-card rounded-3xl p-8 sm:p-10 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center text-white shadow-md">
            <GraduationCap className="w-8 h-8" />
          </div>

          <div className="space-y-2 max-w-xl mx-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
              <Sparkles className="w-3.5 h-3.5 text-sky-500" />
              Google Workspace Integration
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0f2744]">
              Connect Google Classroom
            </h2>
            <p className="text-sm text-[#4b6584] leading-relaxed">
              {hasSignedInUser
                ? 'Authorize Google Classroom access for this session to view and manage your live courses, assignments, announcements, classwork materials, and rosters.'
                : 'Sign in with your Google account to unlock your live Google Classroom courses, stream announcements, coursework, grades, and class rosters right inside Meridian.'}
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto">
            {[
              {
                icon: BookOpen,
                title: 'Live Courses & Stream',
                desc: 'Browse active or archived classes, post stream updates, and inspect announcements.',
              },
              {
                icon: ClipboardList,
                title: 'Coursework & Submissions',
                desc: 'Create assignments, organize topics, share materials, and review submissions.',
              },
              {
                icon: Users,
                title: 'Rosters & Collaboration',
                desc: 'View teachers and students in each class and manage enrollment safely.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="p-4 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-1.5"
              >
                <Icon className="w-4 h-4 text-sky-600" />
                <p className="text-xs font-semibold text-[#0f2744]">{title}</p>
                <p className="text-[11px] text-[#4b6584] leading-snug">{desc}</p>
              </div>
            ))}
          </div>

          {authNotice && (
            <div className="max-w-lg mx-auto rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
              {authNotice}
            </div>
          )}

          <div className="pt-1 flex flex-col items-center gap-2.5">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void handleGoogleConnect()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    xmlnsXlink="http://www.w3.org/1999/xlink"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn ? 'Connecting…' : 'Sign in with Google'}
                </span>
                <span style={{ display: 'none' }}>Sign in with Google</span>
              </div>
            </button>
            <p className="text-[11px] text-[#4b6584]">
              Your Classroom token stays in memory for this session only and clears on sign-out.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header Toolbar */}
      <div className="surface-sky-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center text-white shadow-sm shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#0f2744]">
              Google Classroom
            </h2>
            <p className="text-xs text-[#4b6584]">
              Manage courses, announcements, assignments, materials, and class rosters.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-sky-50 border border-sky-200 p-0.5 text-xs">
            {(['ACTIVE', 'ARCHIVED', 'ALL'] as const).map((stateKey) => (
              <button
                key={stateKey}
                type="button"
                onClick={() => setCourseFilter(stateKey)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  courseFilter === stateKey
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-[#4b6584] hover:text-[#0f2744]'
                }`}
              >
                {stateKey === 'ALL' ? 'All' : stateKey === 'ACTIVE' ? 'Active' : 'Archived'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadCoursesData()}
            disabled={coursesLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-500 ${coursesLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setNewCourseOpen(true)}
            className="btn-sky inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            New Course
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Grid: Left Courses List + Right Active Course Detail */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Courses Column */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-sky-200">
            <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <input
              type="text"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Filter courses by name or room…"
              className="w-full bg-transparent text-xs text-[#0f2744] focus:outline-none"
            />
          </div>

          {coursesLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="surface-sky-card rounded-2xl p-4 h-24 animate-pulse" />
              ))}
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="surface-sky-card rounded-2xl p-6 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-sky-400 mx-auto" />
              <p className="text-sm font-semibold text-[#0f2744]">No courses found</p>
              <p className="text-xs text-[#4b6584]">
                {courseSearch
                  ? 'Try clearing your filter or switching course status.'
                  : 'Create a course or join one in Google Classroom to see it here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[68vh] overflow-y-auto pr-0.5">
              {filteredCourses.map((course) => {
                const active = course.id === selectedCourseId;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => setSelectedCourseId(course.id)}
                    className={`w-full text-left rounded-2xl p-4 transition-all border ${
                      active
                        ? 'bg-sky-50/90 border-sky-400 shadow-sm'
                        : 'bg-white border-sky-100 hover:border-sky-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display font-semibold text-sm text-[#0f2744] truncate">
                          {course.name}
                        </p>
                        {(course.section || course.room) && (
                          <p className="text-xs text-[#4b6584] truncate mt-0.5">
                            {[course.section, course.room ? `Room ${course.room}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          course.courseState === 'ARCHIVED'
                            ? 'bg-slate-100 text-slate-600'
                            : course.courseState === 'PROVISIONED'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {course.courseState || 'ACTIVE'}
                      </span>
                    </div>
                    {course.enrollmentCode && (
                      <p className="mt-2 text-[11px] font-mono text-[#4b6584]">
                        Code: {course.enrollmentCode}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Course Detail Panel */}
        <div className="lg:col-span-8">
          {!selectedCourse ? (
            <div className="surface-sky-card rounded-2xl p-10 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-sky-400 mx-auto" />
              <p className="font-display font-semibold text-base text-[#0f2744]">
                Select a course
              </p>
              <p className="text-xs text-[#4b6584]">
                Choose a course on the left to browse announcements, classwork, submissions, and people.
              </p>
            </div>
          ) : (
            <div className="surface-sky-card rounded-2xl overflow-hidden">
              {/* Course Hero Banner */}
              <div className="p-6 bg-gradient-to-r from-sky-500 via-sky-600 to-blue-600 text-white space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-display font-bold text-xl text-white truncate">
                      {selectedCourse.name}
                    </h3>
                    <p className="text-xs text-sky-100">
                      {[
                        selectedCourse.section,
                        selectedCourse.room ? `Room ${selectedCourse.room}` : '',
                        selectedCourse.descriptionHeading,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Google Classroom Course'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCourse.enrollmentCode && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(selectedCourse.enrollmentCode || '');
                          onToast('Copied class code.');
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-mono transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                        {selectedCourse.enrollmentCode}
                      </button>
                    )}
                    {selectedCourse.alternateLink && (
                      <a
                        href={selectedCourse.alternateLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const targetState =
                          selectedCourse.courseState === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
                        setPendingConfirm({
                          title:
                            targetState === 'ARCHIVED'
                              ? `Archive "${selectedCourse.name}"?`
                              : `Restore "${selectedCourse.name}" to Active?`,
                          description:
                            targetState === 'ARCHIVED'
                              ? 'Archiving moves this course out of your active classes list in Google Classroom.'
                              : 'Restoring returns this course to your active classes list in Google Classroom.',
                          confirmLabel: targetState === 'ARCHIVED' ? 'Archive Course' : 'Restore Course',
                          execute: async () => {
                            await updateCourseState(selectedCourse.id, targetState);
                            onToast(
                              targetState === 'ARCHIVED'
                                ? 'Course archived.'
                                : 'Course restored to active.'
                            );
                            await loadCoursesData();
                          },
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors"
                    >
                      <Archive className="w-3 h-3" />
                      {selectedCourse.courseState === 'ARCHIVED' ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingConfirm({
                          title: `Permanently delete "${selectedCourse.name}"?`,
                          description:
                            'This will permanently delete this course, along with its coursework and announcements in Google Classroom. This cannot be undone.',
                          confirmLabel: 'Delete Course',
                          destructive: true,
                          execute: async () => {
                            await deleteCourse(selectedCourse.id);
                            onToast('Course deleted.');
                            await loadCoursesData();
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-600 text-xs font-medium transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </div>
                </div>

                {selectedCourse.description && (
                  <p className="text-xs text-sky-50/90 leading-relaxed">
                    {selectedCourse.description}
                  </p>
                )}
              </div>

              {/* Sub-navigation Tabs */}
              <div className="px-5 border-b border-sky-100 flex items-center justify-between gap-2 bg-sky-50/40">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['stream', 'Stream', Megaphone, announcements.length],
                      ['classwork', 'Classwork', ClipboardList, courseWork.length + materials.length],
                      ['people', 'People', Users, teachers.length + students.length],
                    ] as const
                  ).map(([tabId, label, Icon, count]) => (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setActiveTab(tabId)}
                      className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors ${
                        activeTab === tabId
                          ? 'border-sky-500 text-sky-700'
                          : 'border-transparent text-[#4b6584] hover:text-[#0f2744]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-sky-100 text-sky-700 tabular-nums">
                        {count}
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadSelectedCourseDetails(selectedCourse.id)}
                  disabled={detailsLoading}
                  className="text-xs text-sky-600 hover:text-sky-700 inline-flex items-center gap-1 py-2"
                >
                  <RefreshCw className={`w-3 h-3 ${detailsLoading ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              </div>

              {/* Tab Content */}
              <div className="p-5 space-y-5">
                {detailsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-20 rounded-xl bg-sky-50/80 animate-pulse" />
                    ))}
                  </div>
                ) : activeTab === 'stream' ? (
                  <div className="space-y-4">
                    {/* Post Announcement */}
                    <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-3">
                      <textarea
                        rows={2}
                        value={announcementText}
                        onChange={(e) => setAnnouncementText(e.target.value)}
                        placeholder={`Announce something to ${selectedCourse.name}…`}
                        className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-xs text-[#0f2744] focus:outline-none focus:border-sky-400"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!announcementText.trim()}
                          onClick={() => {
                            const txt = announcementText.trim();
                            setPendingConfirm({
                              title: 'Post announcement to Google Classroom?',
                              description: `Publish this announcement to "${selectedCourse.name}": "${txt.slice(0, 120)}${txt.length > 120 ? '…' : ''}"`,
                              confirmLabel: 'Publish Announcement',
                              execute: async () => {
                                const created = await createAnnouncement(selectedCourse.id, txt);
                                setAnnouncements((prev) => [created, ...prev]);
                                setAnnouncementText('');
                                onToast('Announcement posted to Classroom.');
                              },
                            });
                          }}
                          className="btn-sky px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
                        >
                          Post Announcement
                        </button>
                      </div>
                    </div>

                    {announcements.length === 0 ? (
                      <div className="py-10 text-center space-y-1.5">
                        <Megaphone className="w-7 h-7 text-sky-300 mx-auto" />
                        <p className="text-sm font-semibold text-[#0f2744]">No announcements yet</p>
                        <p className="text-xs text-[#4b6584]">
                          Share updates, reminders, or welcome notes with your class above.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {announcements.map((ann) => (
                          <div
                            key={ann.id}
                            className="p-4 rounded-2xl border border-sky-100 bg-white space-y-2"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2 text-[11px] text-[#4b6584]">
                                <Megaphone className="w-3.5 h-3.5 text-sky-500" />
                                <span>{formatIsoShort(ann.updateTime || ann.creationTime) || 'Published'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {ann.alternateLink && (
                                  <a
                                    href={ann.alternateLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-sky-600 hover:underline inline-flex items-center gap-0.5"
                                  >
                                    View
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingConfirm({
                                      title: 'Delete this announcement?',
                                      description: `Remove announcement "${ann.text.slice(0, 90)}${ann.text.length > 90 ? '…' : ''}" from Google Classroom?`,
                                      confirmLabel: 'Delete Announcement',
                                      destructive: true,
                                      execute: async () => {
                                        await deleteAnnouncement(selectedCourse.id, ann.id);
                                        setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
                                        onToast('Announcement deleted.');
                                      },
                                    })
                                  }
                                  className="text-[#4b6584] hover:text-rose-600 transition-colors"
                                  title="Delete announcement"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs sm:text-sm text-[#0f2744] whitespace-pre-wrap leading-relaxed">
                              {ann.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTab === 'classwork' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTopicId('ALL')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                            selectedTopicId === 'ALL'
                              ? 'bg-sky-50 text-sky-700 border-sky-300'
                              : 'bg-white text-[#4b6584] border-sky-100'
                          }`}
                        >
                          All Topics
                        </button>
                        {topics.map((t) => (
                          <button
                            key={t.topicId}
                            type="button"
                            onClick={() => setSelectedTopicId(t.topicId)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                              selectedTopicId === t.topicId
                                ? 'bg-sky-50 text-sky-700 border-sky-300'
                                : 'bg-white text-[#4b6584] border-sky-100'
                            }`}
                          >
                            <Tag className="w-3 h-3" />
                            {t.name}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setWorkKind('topic');
                            setWorkTitle('');
                            setNewWorkOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50"
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-sky-500" />
                          Topic
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkKind('material');
                            setWorkTitle('');
                            setWorkDesc('');
                            setNewWorkOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-sky-200 bg-white text-xs font-medium text-[#0f2744] hover:bg-sky-50"
                        >
                          <FileText className="w-3.5 h-3.5 text-sky-500" />
                          Material
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkKind('assignment');
                            setWorkTitle('');
                            setWorkDesc('');
                            setNewWorkOpen(true);
                          }}
                          className="btn-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Assignment
                        </button>
                      </div>
                    </div>

                    {visibleWork.length === 0 && visibleMaterials.length === 0 ? (
                      <div className="py-10 text-center space-y-1.5">
                        <ClipboardList className="w-7 h-7 text-sky-300 mx-auto" />
                        <p className="text-sm font-semibold text-[#0f2744]">No classwork posted</p>
                        <p className="text-xs text-[#4b6584]">
                          Create assignments, study materials, or topics for this course.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {visibleWork.map((item) => {
                          const subs = submissionsByWork[item.id];
                          return (
                            <div
                              key={item.id}
                              className="p-4 rounded-2xl border border-sky-100 bg-white space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-semibold">
                                      <ClipboardList className="w-3 h-3" />
                                      Assignment
                                    </span>
                                    {item.topicId && topicMap.get(item.topicId) && (
                                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#4b6584] text-[10px] font-medium">
                                        {topicMap.get(item.topicId)}
                                      </span>
                                    )}
                                    {typeof item.maxPoints === 'number' && (
                                      <span className="text-[11px] font-semibold text-[#0f2744]">
                                        {item.maxPoints} pts
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="font-display font-semibold text-sm text-[#0f2744]">
                                    {item.title}
                                  </h4>
                                  {item.description && (
                                    <p className="text-xs text-[#4b6584] leading-relaxed">
                                      {item.description}
                                    </p>
                                  )}
                                  <p className="inline-flex items-center gap-1 text-[11px] text-[#4b6584]">
                                    <Calendar className="w-3 h-3 text-sky-500" />
                                    Due: {formatDueDate(item.dueDate)}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void toggleAssignmentSubmissions(selectedCourse.id, item.id)
                                    }
                                    className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50/70 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
                                  >
                                    {loadingWorkId === item.id
                                      ? 'Loading…'
                                      : subs
                                      ? 'Hide Submissions'
                                      : 'Submissions'}
                                  </button>
                                  {item.alternateLink && (
                                    <a
                                      href={item.alternateLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1.5 rounded-lg hover:bg-sky-50 text-sky-600"
                                      title="Open in Classroom"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingConfirm({
                                        title: `Delete assignment "${item.title}"?`,
                                        description:
                                          'This permanently deletes the coursework item and student submission records from Google Classroom.',
                                        confirmLabel: 'Delete Assignment',
                                        destructive: true,
                                        execute: async () => {
                                          await deleteCourseWork(selectedCourse.id, item.id);
                                          setCourseWork((prev) =>
                                            prev.filter((w) => w.id !== item.id)
                                          );
                                          onToast('Assignment deleted.');
                                        },
                                      })
                                    }
                                    className="p-1.5 rounded-lg hover:bg-rose-50 text-[#4b6584] hover:text-rose-600"
                                    title="Delete assignment"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {subs && (
                                <div className="pt-2.5 border-t border-sky-100 space-y-1.5">
                                  <p className="text-[11px] font-semibold text-[#0f2744]">
                                    Submissions ({subs.length})
                                  </p>
                                  {subs.length === 0 ? (
                                    <p className="text-xs text-[#4b6584]">
                                      No student submissions recorded yet.
                                    </p>
                                  ) : (
                                    <div className="grid sm:grid-cols-2 gap-2">
                                      {subs.map((sub) => (
                                        <div
                                          key={sub.id}
                                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/60 border border-sky-100 text-xs"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                            <span className="truncate font-medium text-[#0f2744]">
                                              {submissionLabel(sub.state)}
                                              {sub.late ? ' (Late)' : ''}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0">
                                            {typeof sub.assignedGrade === 'number' && (
                                              <span className="font-semibold text-sky-700">
                                                {sub.assignedGrade}
                                                {item.maxPoints ? `/${item.maxPoints}` : ''}
                                              </span>
                                            )}
                                            {sub.alternateLink && (
                                              <a
                                                href={sub.alternateLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-sky-600 hover:underline"
                                              >
                                                <ExternalLink className="w-3 h-3" />
                                              </a>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {visibleMaterials.map((mat) => (
                          <div
                            key={mat.id}
                            className="p-4 rounded-2xl border border-sky-100 bg-white flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                  <FileText className="w-3 h-3" />
                                  Material
                                </span>
                                {mat.topicId && topicMap.get(mat.topicId) && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#4b6584] text-[10px] font-medium">
                                    {topicMap.get(mat.topicId)}
                                  </span>
                                )}
                              </div>
                              <h4 className="font-display font-semibold text-sm text-[#0f2744]">
                                {mat.title}
                              </h4>
                              {mat.description && (
                                <p className="text-xs text-[#4b6584]">{mat.description}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {mat.alternateLink && (
                                <a
                                  href={mat.alternateLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg hover:bg-sky-50 text-sky-600"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    title: `Delete material "${mat.title}"?`,
                                    description:
                                      'This permanently removes the reference material from Google Classroom.',
                                    confirmLabel: 'Delete Material',
                                    destructive: true,
                                    execute: async () => {
                                      await deleteCourseWorkMaterial(selectedCourse.id, mat.id);
                                      setMaterials((prev) => prev.filter((m) => m.id !== mat.id));
                                      onToast('Material deleted.');
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-[#4b6584] hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* People Roster Tab */
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-[#4b6584]">
                        Teachers ({teachers.length}) &amp; Students ({students.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setInviteEmail('');
                          setInviteRole('student');
                          setInviteOpen(true);
                        }}
                        className="btn-sky inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add Member
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="font-display font-semibold text-xs uppercase tracking-wider text-sky-700">
                        Teachers
                      </h4>
                      {teachers.length === 0 ? (
                        <p className="text-xs text-[#4b6584]">No teachers listed.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {teachers.map((t) => {
                            const fullName = t.profile?.name?.fullName || t.userId;
                            const photo = t.profile?.photoUrl
                              ? t.profile.photoUrl.startsWith('//')
                                ? `https:${t.profile.photoUrl}`
                                : t.profile.photoUrl
                              : '';
                            return (
                              <div
                                key={t.userId}
                                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-sky-100 bg-white"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {photo ? (
                                    <img
                                      src={photo}
                                      alt={fullName}
                                      className="w-8 h-8 rounded-full object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-bold shrink-0">
                                      {fullName.slice(0, 1).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#0f2744] truncate">
                                      {fullName}
                                    </p>
                                    {t.profile?.emailAddress && (
                                      <p className="text-[11px] text-[#4b6584] truncate">
                                        {t.profile.emailAddress}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingConfirm({
                                      title: `Remove teacher ${fullName}?`,
                                      description: `Remove ${fullName} as a teacher from "${selectedCourse.name}"?`,
                                      confirmLabel: 'Remove Teacher',
                                      destructive: true,
                                      execute: async () => {
                                        await removeRosterMember(
                                          selectedCourse.id,
                                          'teacher',
                                          t.userId
                                        );
                                        setTeachers((prev) =>
                                          prev.filter((item) => item.userId !== t.userId)
                                        );
                                        onToast('Teacher removed from course.');
                                      },
                                    })
                                  }
                                  className="text-[#4b6584] hover:text-rose-600 p-1"
                                  title="Remove teacher"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="font-display font-semibold text-xs uppercase tracking-wider text-sky-700">
                        Students
                      </h4>
                      {students.length === 0 ? (
                        <p className="text-xs text-[#4b6584]">No students enrolled yet.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {students.map((s) => {
                            const fullName = s.profile?.name?.fullName || s.userId;
                            const photo = s.profile?.photoUrl
                              ? s.profile.photoUrl.startsWith('//')
                                ? `https:${s.profile.photoUrl}`
                                : s.profile.photoUrl
                              : '';
                            return (
                              <div
                                key={s.userId}
                                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-sky-100 bg-white"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {photo ? (
                                    <img
                                      src={photo}
                                      alt={fullName}
                                      className="w-8 h-8 rounded-full object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-bold shrink-0">
                                      {fullName.slice(0, 1).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#0f2744] truncate">
                                      {fullName}
                                    </p>
                                    {s.profile?.emailAddress && (
                                      <p className="text-[11px] text-[#4b6584] truncate">
                                        {s.profile.emailAddress}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingConfirm({
                                      title: `Remove student ${fullName}?`,
                                      description: `Unenroll ${fullName} from "${selectedCourse.name}" in Google Classroom?`,
                                      confirmLabel: 'Remove Student',
                                      destructive: true,
                                      execute: async () => {
                                        await removeRosterMember(
                                          selectedCourse.id,
                                          'student',
                                          s.userId
                                        );
                                        setStudents((prev) =>
                                          prev.filter((item) => item.userId !== s.userId)
                                        );
                                        onToast('Student removed from course.');
                                      },
                                    })
                                  }
                                  className="text-[#4b6584] hover:text-rose-600 p-1"
                                  title="Remove student"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Course Modal */}
      {newCourseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/30 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-sky-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0f2744]">
                Create Google Classroom Course
              </h3>
              <button type="button" onClick={() => setNewCourseOpen(false)}>
                <X className="w-4 h-4 text-[#4b6584]" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Course name (required)"
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={courseSection}
                  onChange={(e) => setCourseSection(e.target.value)}
                  placeholder="Section (e.g. Cohort A)"
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                />
                <input
                  type="text"
                  value={courseRoom}
                  onChange={(e) => setCourseRoom(e.target.value)}
                  placeholder="Room (optional)"
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                />
              </div>
              <textarea
                rows={3}
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                placeholder="Course description (optional)"
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewCourseOpen(false)}
                className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-medium text-[#4b6584]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!courseName.trim()}
                onClick={() => {
                  const payload = {
                    name: courseName.trim(),
                    section: courseSection.trim(),
                    room: courseRoom.trim(),
                    description: courseDesc.trim(),
                  };
                  setNewCourseOpen(false);
                  setPendingConfirm({
                    title: `Create course "${payload.name}"?`,
                    description:
                      'This creates a new course in your Google Classroom account.',
                    confirmLabel: 'Create Course',
                    execute: async () => {
                      const created = await createCourse(payload);
                      setCourseName('');
                      setCourseSection('');
                      setCourseRoom('');
                      setCourseDesc('');
                      setCourses((prev) => [created, ...prev]);
                      setSelectedCourseId(created.id);
                      onToast(`Created "${created.name}".`);
                    },
                  });
                }}
                className="btn-sky px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Assignment / Material / Topic Modal */}
      {newWorkOpen && selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/30 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-sky-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0f2744]">
                {workKind === 'topic'
                  ? 'Add Topic'
                  : workKind === 'material'
                  ? 'Post Classwork Material'
                  : 'Create Assignment'}
              </h3>
              <button type="button" onClick={() => setNewWorkOpen(false)}>
                <X className="w-4 h-4 text-[#4b6584]" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                value={workTitle}
                onChange={(e) => setWorkTitle(e.target.value)}
                placeholder={workKind === 'topic' ? 'Topic name' : 'Title'}
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
              />
              {workKind !== 'topic' && (
                <>
                  <textarea
                    rows={3}
                    value={workDesc}
                    onChange={(e) => setWorkDesc(e.target.value)}
                    placeholder="Instructions or notes (optional)"
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                  />
                  {topics.length > 0 && (
                    <select
                      value={workTopicId}
                      onChange={(e) => setWorkTopicId(e.target.value)}
                      className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                    >
                      <option value="">No topic</option>
                      {topics.map((t) => (
                        <option key={t.topicId} value={t.topicId}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
              {workKind === 'assignment' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={workPoints}
                    onChange={(e) => setWorkPoints(e.target.value)}
                    placeholder="Max points"
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="date"
                    value={workDueDate}
                    onChange={(e) => setWorkDueDate(e.target.value)}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewWorkOpen(false)}
                className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-medium text-[#4b6584]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!workTitle.trim()}
                onClick={() => {
                  const title = workTitle.trim();
                  const desc = workDesc.trim();
                  const pts = workPoints ? Number(workPoints) : undefined;
                  const due = workDueDate;
                  const topicId = workTopicId || undefined;
                  const kind = workKind;
                  setNewWorkOpen(false);
                  setPendingConfirm({
                    title:
                      kind === 'topic'
                        ? `Create topic "${title}"?`
                        : kind === 'material'
                        ? `Publish material "${title}"?`
                        : `Publish assignment "${title}"?`,
                    description: `This will add "${title}" to "${selectedCourse.name}" in Google Classroom.`,
                    confirmLabel:
                      kind === 'topic'
                        ? 'Create Topic'
                        : kind === 'material'
                        ? 'Publish Material'
                        : 'Publish Assignment',
                    execute: async () => {
                      if (kind === 'topic') {
                        const created = await createTopic(selectedCourse.id, title);
                        setTopics((prev) => [...prev, created]);
                        onToast('Topic created.');
                      } else if (kind === 'material') {
                        const created = await createCourseWorkMaterial(selectedCourse.id, {
                          title,
                          description: desc,
                          topicId,
                        });
                        setMaterials((prev) => [created, ...prev]);
                        onToast('Material published.');
                      } else {
                        const created = await createCourseWork(selectedCourse.id, {
                          title,
                          description: desc,
                          maxPoints: pts,
                          dueDateIso: due,
                          topicId,
                        });
                        setCourseWork((prev) => [created, ...prev]);
                        onToast('Assignment published.');
                      }
                      setWorkTitle('');
                      setWorkDesc('');
                      setWorkDueDate('');
                      setWorkTopicId('');
                    },
                  });
                }}
                className="btn-sky px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite / Add Member Modal */}
      {inviteOpen && selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/30 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-sky-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#0f2744]">
                Add Member to Course
              </h3>
              <button type="button" onClick={() => setInviteOpen(false)}>
                <X className="w-4 h-4 text-[#4b6584]" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'student' | 'teacher')}
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
              >
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
              </select>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Member email address"
                className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-medium text-[#4b6584]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!inviteEmail.trim()}
                onClick={() => {
                  const email = inviteEmail.trim();
                  const role = inviteRole;
                  setInviteOpen(false);
                  setPendingConfirm({
                    title: `Add ${role} to "${selectedCourse.name}"?`,
                    description: `Add ${email} as a ${role} in Google Classroom.`,
                    confirmLabel: `Add ${role === 'teacher' ? 'Teacher' : 'Student'}`,
                    execute: async () => {
                      const added = await addRosterMember(selectedCourse.id, role, email);
                      if (role === 'teacher') {
                        setTeachers((prev) => [...prev, added]);
                      } else {
                        setStudents((prev) => [...prev, added]);
                      }
                      setInviteEmail('');
                      onToast(`Added ${email} as ${role}.`);
                    },
                  });
                }}
                className="btn-sky px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Dialog before any Google Classroom Write/Update/Delete */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/35 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-sky-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.destructive
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-sky-50 text-sky-600'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-[#0f2744]">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-[#4b6584] leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-xl border border-sky-200 text-xs font-medium text-[#4b6584] hover:bg-sky-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmedAction()}
                className={`px-4 py-2 rounded-xl text-xs font-medium text-white transition-colors disabled:opacity-50 ${
                  pendingConfirm.destructive
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'btn-sky'
                }`}
              >
                {confirmBusy ? 'Applying…' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
