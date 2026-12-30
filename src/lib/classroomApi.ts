import { getWorkspaceAccessToken, setWorkspaceAccessToken } from './firebase';

const CLASSROOM_BASE = 'https://classroom.googleapis.com/v1';

export class ClassroomAuthError extends Error {
  status: number;
  constructor(message = 'Google Classroom authorization expired or missing.', status = 401) {
    super(message);
    this.name = 'ClassroomAuthError';
    this.status = status;
  }
}

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
  ownerId?: string;
  creationTime?: string;
  updateTime?: string;
  enrollmentCode?: string;
  courseState?: 'ACTIVE' | 'ARCHIVED' | 'PROVISIONED' | 'DECLINED' | 'SUSPENDED';
  alternateLink?: string;
  teacherGroupEmail?: string;
  courseGroupEmail?: string;
}

export interface ClassroomAnnouncement {
  id: string;
  courseId: string;
  text: string;
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  creatorUserId?: string;
}

export interface ClassroomCourseWork {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  workType?: 'ASSIGNMENT' | 'SHORT_ANSWER_QUESTION' | 'MULTIPLE_CHOICE_QUESTION';
  maxPoints?: number;
  dueDate?: { year: number; month: number; day: number };
  dueTime?: { hours?: number; minutes?: number };
  topicId?: string;
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
}

export interface ClassroomMaterialItem {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  state?: 'PUBLISHED' | 'DRAFT' | 'DELETED';
  topicId?: string;
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
}

export interface ClassroomTopic {
  courseId: string;
  topicId: string;
  name: string;
  updateTime?: string;
}

export interface ClassroomUserProfile {
  id: string;
  name?: {
    givenName?: string;
    familyName?: string;
    fullName?: string;
  };
  emailAddress?: string;
  photoUrl?: string;
}

export interface ClassroomRosterMember {
  courseId: string;
  userId: string;
  profile?: ClassroomUserProfile;
}

export interface ClassroomSubmission {
  id: string;
  courseId: string;
  courseWorkId: string;
  userId: string;
  state?: 'NEW' | 'CREATED' | 'TURNED_IN' | 'RETURNED' | 'RECLAIMED_BY_STUDENT';
  late?: boolean;
  assignedGrade?: number;
  draftGrade?: number;
  alternateLink?: string;
  updateTime?: string;
}

async function classroomFetch<T>(
  path: string,
  options: RequestInit = {},
  explicitToken?: string | null
): Promise<T> {
  const token = explicitToken ?? getWorkspaceAccessToken();
  if (!token) {
    throw new ClassroomAuthError('Sign in with Google to access Google Classroom.', 401);
  }

  const res = await fetch(`${CLASSROOM_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    setWorkspaceAccessToken(null);
    throw new ClassroomAuthError('Your Google Classroom session expired. Please sign in again.', 401);
  }

  if (!res.ok) {
    let message = `Classroom API error (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export async function listCourses(
  courseStates?: Array<'ACTIVE' | 'ARCHIVED' | 'PROVISIONED'>
): Promise<ClassroomCourse[]> {
  const params = new URLSearchParams({ pageSize: '50' });
  if (courseStates?.length) {
    for (const s of courseStates) params.append('courseStates', s);
  }
  const data = await classroomFetch<{ courses?: ClassroomCourse[] }>(`/courses?${params.toString()}`);
  return data.courses || [];
}

export async function createCourse(input: {
  name: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
}): Promise<ClassroomCourse> {
  return classroomFetch<ClassroomCourse>('/courses', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name.trim(),
      section: input.section?.trim() || undefined,
      descriptionHeading: input.descriptionHeading?.trim() || undefined,
      description: input.description?.trim() || undefined,
      room: input.room?.trim() || undefined,
      ownerId: 'me',
      courseState: 'PROVISIONED',
    }),
  });
}

export async function updateCourseState(
  courseId: string,
  courseState: 'ACTIVE' | 'ARCHIVED'
): Promise<ClassroomCourse> {
  return classroomFetch<ClassroomCourse>(
    `/courses/${encodeURIComponent(courseId)}?updateMask=courseState`,
    {
      method: 'PATCH',
      body: JSON.stringify({ courseState }),
    }
  );
}

export async function deleteCourse(courseId: string): Promise<void> {
  await classroomFetch<Record<string, never>>(`/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });
}

export async function listAnnouncements(courseId: string): Promise<ClassroomAnnouncement[]> {
  const data = await classroomFetch<{ announcements?: ClassroomAnnouncement[] }>(
    `/courses/${encodeURIComponent(courseId)}/announcements?pageSize=30`
  );
  return data.announcements || [];
}

export async function createAnnouncement(
  courseId: string,
  text: string
): Promise<ClassroomAnnouncement> {
  return classroomFetch<ClassroomAnnouncement>(
    `/courses/${encodeURIComponent(courseId)}/announcements`,
    {
      method: 'POST',
      body: JSON.stringify({ text: text.trim(), state: 'PUBLISHED' }),
    }
  );
}

export async function deleteAnnouncement(courseId: string, announcementId: string): Promise<void> {
  await classroomFetch<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'DELETE' }
  );
}

export async function listTopics(courseId: string): Promise<ClassroomTopic[]> {
  const data = await classroomFetch<{ topic?: ClassroomTopic[] }>(
    `/courses/${encodeURIComponent(courseId)}/topics?pageSize=50`
  );
  return data.topic || [];
}

export async function createTopic(courseId: string, name: string): Promise<ClassroomTopic> {
  return classroomFetch<ClassroomTopic>(`/courses/${encodeURIComponent(courseId)}/topics`, {
    method: 'POST',
    body: JSON.stringify({ name: name.trim() }),
  });
}

export async function listCourseWork(courseId: string): Promise<ClassroomCourseWork[]> {
  const data = await classroomFetch<{ courseWork?: ClassroomCourseWork[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=50`
  );
  return data.courseWork || [];
}

export async function createCourseWork(
  courseId: string,
  input: {
    title: string;
    description?: string;
    maxPoints?: number;
    dueDateIso?: string;
    topicId?: string;
    workType?: 'ASSIGNMENT' | 'SHORT_ANSWER_QUESTION';
  }
): Promise<ClassroomCourseWork> {
  let dueDate: { year: number; month: number; day: number } | undefined;
  let dueTime: { hours: number; minutes: number } | undefined;
  if (input.dueDateIso) {
    const [y, m, d] = input.dueDateIso.split('-').map(Number);
    if (y && m && d) {
      dueDate = { year: y, month: m, day: d };
      dueTime = { hours: 23, minutes: 59 };
    }
  }
  return classroomFetch<ClassroomCourseWork>(
    `/courses/${encodeURIComponent(courseId)}/courseWork`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
        workType: input.workType || 'ASSIGNMENT',
        state: 'PUBLISHED',
        maxPoints: typeof input.maxPoints === 'number' && !Number.isNaN(input.maxPoints) ? input.maxPoints : undefined,
        dueDate,
        dueTime,
        topicId: input.topicId || undefined,
      }),
    }
  );
}

export async function deleteCourseWork(courseId: string, courseWorkId: string): Promise<void> {
  await classroomFetch<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}`,
    { method: 'DELETE' }
  );
}

export async function listCourseWorkMaterials(
  courseId: string
): Promise<ClassroomMaterialItem[]> {
  const data = await classroomFetch<{ courseWorkMaterial?: ClassroomMaterialItem[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials?pageSize=50`
  );
  return data.courseWorkMaterial || [];
}

export async function createCourseWorkMaterial(
  courseId: string,
  input: { title: string; description?: string; topicId?: string }
): Promise<ClassroomMaterialItem> {
  return classroomFetch<ClassroomMaterialItem>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
        state: 'PUBLISHED',
        topicId: input.topicId || undefined,
      }),
    }
  );
}

export async function deleteCourseWorkMaterial(
  courseId: string,
  materialId: string
): Promise<void> {
  await classroomFetch<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/courseWorkMaterials/${encodeURIComponent(materialId)}`,
    { method: 'DELETE' }
  );
}

export async function listStudentSubmissions(
  courseId: string,
  courseWorkId: string
): Promise<ClassroomSubmission[]> {
  const data = await classroomFetch<{ studentSubmissions?: ClassroomSubmission[] }>(
    `/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(
      courseWorkId
    )}/studentSubmissions?pageSize=50`
  );
  return data.studentSubmissions || [];
}

export async function listTeachers(courseId: string): Promise<ClassroomRosterMember[]> {
  const data = await classroomFetch<{ teachers?: ClassroomRosterMember[] }>(
    `/courses/${encodeURIComponent(courseId)}/teachers?pageSize=50`
  );
  return data.teachers || [];
}

export async function listStudents(courseId: string): Promise<ClassroomRosterMember[]> {
  const data = await classroomFetch<{ students?: ClassroomRosterMember[] }>(
    `/courses/${encodeURIComponent(courseId)}/students?pageSize=100`
  );
  return data.students || [];
}

export async function addRosterMember(
  courseId: string,
  role: 'student' | 'teacher',
  userIdOrEmail: string
): Promise<ClassroomRosterMember> {
  const endpoint = role === 'teacher' ? 'teachers' : 'students';
  return classroomFetch<ClassroomRosterMember>(
    `/courses/${encodeURIComponent(courseId)}/${endpoint}`,
    {
      method: 'POST',
      body: JSON.stringify({ userId: userIdOrEmail.trim() }),
    }
  );
}

export async function removeRosterMember(
  courseId: string,
  role: 'student' | 'teacher',
  userId: string
): Promise<void> {
  const endpoint = role === 'teacher' ? 'teachers' : 'students';
  await classroomFetch<Record<string, never>>(
    `/courses/${encodeURIComponent(courseId)}/${endpoint}/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}
