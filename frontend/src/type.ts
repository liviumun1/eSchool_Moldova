export type UserRole = "admin" | "teacher" | "student" | "parent";

export interface dashboardStats {
  totalStudents?: number;
  totalTeachers?: number;
  activeExams?: number;
  avgAttendance?: number | null;
  attendanceEnabled?: boolean;
  recentActivity?: string[];
  myClassesCount?: number;
  pendingGrading?: number;
  nextClass?: string;
  nextClassTime?: string;
  myAttendance?: number | null;
  pendingAssignments?: number;
  nextExam?: string;
  nextExamDate?: string;
}

export interface pagination {
  total: number;
  page: number;
  pages: number;
  limit: number;
}

export interface paginatedUsersResponse {
  users: user[];
  pagination: pagination;
}

export interface paginatedClassesResponse {
  classes: classListItem[];
  pagination: pagination;
}

export interface paginatedSubjectsResponse {
  subjects: subjectListItem[];
  pagination: pagination;
}

export interface paginatedAcademicYearsResponse {
  years: academicYear[];
  pagination: pagination;
}

export interface classAssignmentResponse {
  assignments?: classAssignment[];
}

export type listQuery = {
  page?: number | string;
  limit?: number | string;
  search?: string;
  role?: UserRole | "all";
};

export type userSummary = user;
export type subjectListItem = subject;
export type classListItem = Class;

export interface user {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  studentClass?: Class | string | null;
  teacherSubject?: subject[];
  teacherSubjects?: subject[];
  parents?: user[];
  children?: user[];
}

export interface academicYear {
  _id: string;
  name: string; // "2024-2025"
  fromYear: Date; // "2024-09-01"
  toYear: Date; // "2025-06-30"
  isCurrent: boolean; // true/false
  timetableStructure?: {
    startTime: string;
    endTime: string;
    periods: number;
    lessonDuration: number;
    shortBreakDuration: number;
    lunchBreakDuration: number;
    lunchAfterPeriod: number;
  };
  terms?: {
    name: string;
    startDate: Date | string;
    endDate: Date | string;
  }[];
  holidays?: {
    name: string;
    startDate: Date | string;
    endDate: Date | string;
    type: "holiday" | "vacation" | "short_day" | "remote_day";
  }[];
}

export interface Class {
  _id: string;
  name: string; // e.g., "Grade 10"
  academicYear: academicYear; // Link to "2024-2025"
  classTeacher: user; // The main teacher in charge
  subjects: subject[]; // List of subjects taught in this class
  students: user[]; // List of students enrolled
  studentsCount?: number; // Number of students assigned to this class
  capacity: number; // Max students allowed (optional)
}

export interface subject {
  _id: string;
  name: string; // "Mathematics"
  code: string; // "MATH101"
  teacher?: user[]; // Default teacher for this subject
  isActive: boolean; // Indicates if the subject is currently active
}

export interface question {
  _id: string;
  questionText: string;
  type: string;
  options: string[]; // Array of strings e.g. ["A", "B", "C", "D"]
  correctAnswer: string; // Hidden from students in default queries
  points: number;
}

export interface exam {
  _id: string;
  title: string;
  subject: subject | string | null;
  class: Class | string | null;
  teacher: user | string | null;
  duration: number; // in minutes
  questions: question[];
  dueDate: Date;
  isActive: boolean;
}

export interface Submission {
  _id: string;
  score: number;
  exam: exam; // The populated exam with answers
  answers: { questionId: string; answer: string }[];
}

export interface classAssignment {
  _id: string;
  classId: Class;
  subjectId: subject;
  teacherId: user;
}

export interface assignment {
  _id: string;
  title: string;
  description?: string;
  classId: Class | string;
  subjectId: subject;
  teacherId: user;
  dueDate?: Date | string;
  createdAt: Date | string;
}

export interface assignmentSubmission {
  _id: string;
  assignmentId: assignment | string;
  studentId: user;
  answer: string;
  grade?: number | null;
  createdAt: Date | string;
}

export interface studyMaterial {
  _id: string;
  title: string;
  description?: string;
  classId: Class;
  subjectId: subject;
  teacherId: user;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: Date | string;
}

export type attendanceStatus = "present" | "absent" | "late" | "excused";

export interface attendanceRecord {
  studentId: user;
  status: attendanceStatus;
  note?: string;
}

export interface lessonSession {
  _id: string;
  classId: Class | string;
  subjectId: subject | string;
  teacherId: user | string;
  date: Date | string;
  day: string;
  startTime: string;
  endTime: string;
  status: "scheduled" | "completed" | "cancelled";
  meetingProvider?: "google-meet" | "custom";
  meetingUrl?: string;
  meetingCode?: string;
  meetingGeneratedAt?: Date | string;
}

export interface attendanceResponse {
  attendance?: unknown;
  lessonSession?: lessonSession | null;
  classId: string;
  subjectId: string;
  date: Date | string;
  records: attendanceRecord[];
  summary: {
    total: number;
    rate: number | null;
  };
}

export interface period {
  _id?: string;
  type?: "lesson" | "break" | "lunch";
  title?: string;
  subject?: { _id: string; name: string; code: string };
  teacher?: { _id: string; name: string };
  class?: { _id: string; name: string };
  startTime: string; // e.g., "08:00"
  endTime: string; // e.g., "08:45"
}

export interface schedule {
  day: string; // "Monday", "Tuesday", etc.
  periods: period[];
}
