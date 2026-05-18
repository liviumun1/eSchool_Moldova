import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Loader2,
  MinusCircle,
  Save,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/hooks/AuthProvider";
import type {
  Class,
  attendanceRecord,
  attendanceResponse,
  attendanceStatus,
  classAssignment,
  lessonSession,
  subject,
} from "@/type";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ApiError {
  response?: {
    data?: {
      message?: string;
    };
  };
}

const STATUS_OPTIONS: { label: string; value: attendanceStatus }[] = [
  { label: "Present", value: "present" },
  { label: "Absent", value: "absent" },
  { label: "Late", value: "late" },
  { label: "Excused", value: "excused" },
];

const getErrorMessage = (error: unknown, fallback: string) => {
  const apiError = error as ApiError;
  return apiError.response?.data?.message || fallback;
};

const getToday = () => new Date().toISOString().slice(0, 10);

interface StudentAttendanceSummary {
  total: number;
  rate: number | null;
  counts: {
    present: number;
    late: number;
    absent: number;
    excused: number;
  };
  recent: {
    date: string;
    status: attendanceStatus;
    note?: string;
    classId?: Class;
    subjectId?: subject;
    teacherId?: { _id: string; name: string; email: string };
    lessonSessionId?: lessonSession;
  }[];
}

const statusLabel: Record<attendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
};

const getUserName = (value: lessonSession["teacherId"]) =>
  typeof value === "string" ? "Teacher" : value.name;

const Attendance = () => {
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const isAdmin = user?.role === "admin";
  const canManage = isTeacher || isAdmin;

  const [classAssignments, setClassAssignments] = useState<classAssignment[]>(
    [],
  );
  const [classes, setClasses] = useState<Class[]>([]);
  const [date, setDate] = useState(getToday());
  const [classAssignmentId, setClassAssignmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [records, setRecords] = useState<attendanceRecord[]>([]);
  const [summary, setSummary] = useState<{ total: number; rate: number | null }>(
    { total: 0, rate: null },
  );
  const [lessonSessionInfo, setLessonSessionInfo] =
    useState<lessonSession | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [saving, setSaving] = useState(false);
  const [studentSummary, setStudentSummary] =
    useState<StudentAttendanceSummary | null>(null);
  const [loadingStudentSummary, setLoadingStudentSummary] = useState(false);

  const selectedClassAssignment = useMemo(
    () => classAssignments.find((item) => item._id === classAssignmentId),
    [classAssignments, classAssignmentId],
  );

  const selectedAdminClass = useMemo(
    () => classes.find((item) => item._id === classId),
    [classes, classId],
  );
  const adminSubjects = selectedAdminClass?.subjects || [];

  const effectiveClassId = isTeacher
    ? selectedClassAssignment?.classId._id
    : classId;
  const effectiveSubjectId = isTeacher
    ? selectedClassAssignment?.subjectId._id
    : subjectId;

  const fetchOptions = useCallback(async () => {
    if (!user || !canManage) return;

    try {
      setLoadingOptions(true);

      if (isTeacher) {
        const { data } = await api.get(`/class-assignments/teacher/${user._id}`);
        setClassAssignments(data);
      }

      if (isAdmin) {
        const { data } = await api.get("/classes?limit=100");
        setClasses(data.classes || data);
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load attendance options"));
    } finally {
      setLoadingOptions(false);
    }
  }, [canManage, isAdmin, isTeacher, user]);

  const fetchAttendance = useCallback(async () => {
    if (!effectiveClassId || !effectiveSubjectId || !date) {
      setRecords([]);
      setSummary({ total: 0, rate: null });
      setLessonSessionInfo(null);
      return;
    }

    try {
      setLoadingAttendance(true);
      const { data } = await api.get<attendanceResponse>("/attendance", {
        params: {
          classId: effectiveClassId,
          subjectId: effectiveSubjectId,
          date,
        },
      });
      setRecords(data.records);
      setSummary(data.summary);
      setLessonSessionInfo(data.lessonSession || null);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load attendance"));
      setRecords([]);
      setSummary({ total: 0, rate: null });
      setLessonSessionInfo(null);
    } finally {
      setLoadingAttendance(false);
    }
  }, [date, effectiveClassId, effectiveSubjectId]);

  useEffect(() => {
    void fetchOptions();
  }, [fetchOptions]);

  useEffect(() => {
    void fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    const fetchStudentSummary = async () => {
      if (user?.role !== "student") return;

      try {
        setLoadingStudentSummary(true);
        const { data } =
          await api.get<StudentAttendanceSummary>("/attendance/me/summary");
        setStudentSummary(data);
      } catch (error: unknown) {
        toast.error(getErrorMessage(error, "Failed to load attendance summary"));
      } finally {
        setLoadingStudentSummary(false);
      }
    };

    void fetchStudentSummary();
  }, [user?.role]);

  const updateRecord = (
    studentId: string,
    patch: Partial<Pick<attendanceRecord, "status" | "note">>,
  ) => {
    setRecords((current) =>
      current.map((record) =>
        record.studentId._id === studentId ? { ...record, ...patch } : record,
      ),
    );
  };

  const handleSave = async () => {
    if (!effectiveClassId || !effectiveSubjectId) {
      toast.error("Select class and subject");
      return;
    }

    try {
      setSaving(true);
      const { data } = await api.post("/attendance", {
        classId: effectiveClassId,
        subjectId: effectiveSubjectId,
        date,
        records: records.map((record) => ({
          studentId: record.studentId._id,
          status: record.status,
          note: record.note,
        })),
        startTime: lessonSessionInfo?.startTime,
      });
      setSummary(data.summary);
      setLessonSessionInfo(data.lessonSession || lessonSessionInfo);
      toast.success("Attendance saved");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to save attendance"));
    } finally {
      setSaving(false);
    }
  };

  if (!canManage) {
    return (
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Attendance</h1>
          <p className="text-muted-foreground">
            Track your attendance across recorded lessons.
          </p>
        </div>

        {loadingStudentSummary ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : !studentSummary || studentSummary.total === 0 ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
            No attendance records yet.
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Attendance Rate
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {studentSummary.rate === null
                      ? "N/A"
                      : `${studentSummary.rate}%`}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {studentSummary.total} recorded lessons
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    Present
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {studentSummary.counts.present}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <Clock3 className="h-4 w-4 text-amber-500" />
                    Late
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {studentSummary.counts.late}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <XCircle className="h-4 w-4 text-red-500" />
                    Absent
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {studentSummary.counts.absent}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <MinusCircle className="h-4 w-4 text-muted-foreground" />
                    Excused
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {studentSummary.counts.excused}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Recent Records</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Teacher</TableHead>
                        <TableHead>Note</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {studentSummary.recent.map((record) => (
                        <TableRow
                          key={`${record.date}-${record.subjectId?._id || record.status}`}
                        >
                          <TableCell>
                            {new Date(record.date).toLocaleDateString()}
                            {record.lessonSessionId && (
                              <div className="text-xs text-muted-foreground">
                                {record.lessonSessionId.startTime} -{" "}
                                {record.lessonSessionId.endTime}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {record.subjectId?.name || "Subject"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {statusLabel[record.status]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {record.teacherId?.name || "Teacher"}
                          </TableCell>
                          <TableCell className="max-w-xs truncate">
                            {record.note || "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Attendance</h1>
        <p className="text-muted-foreground">
          Record attendance by class, subject, and date.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck className="h-5 w-5" />
            Attendance Register
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>

            {isTeacher ? (
              <div className="space-y-2 md:col-span-2">
                <Label>Class and subject</Label>
                <Select
                  value={classAssignmentId}
                  onValueChange={setClassAssignmentId}
                  disabled={loadingOptions}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select class and subject" />
                  </SelectTrigger>
                  <SelectContent>
                    {classAssignments.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.classId.name} - {item.subjectId.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label>Class</Label>
                  <Select
                    value={classId}
                    onValueChange={(value) => {
                      setClassId(value);
                      setSubjectId("");
                    }}
                    disabled={loadingOptions}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((item) => (
                        <SelectItem key={item._id} value={item._id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Subject</Label>
                  <Select
                    value={subjectId}
                    onValueChange={setSubjectId}
                    disabled={!classId}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select subject" />
                    </SelectTrigger>
                    <SelectContent>
                      {adminSubjects.map((item: subject) => (
                        <SelectItem key={item._id} value={item._id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{summary.total} students</Badge>
              <Badge variant="outline">
                Rate: {summary.rate === null ? "N/A" : `${summary.rate}%`}
              </Badge>
              {lessonSessionInfo && (
                <Badge variant="outline">
                  {lessonSessionInfo.startTime} - {lessonSessionInfo.endTime} ·{" "}
                  {getUserName(lessonSessionInfo.teacherId)}
                </Badge>
              )}
            </div>
            <Button
              onClick={handleSave}
              disabled={saving || loadingAttendance || records.length === 0}
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save Attendance
            </Button>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingAttendance ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center">
                      <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                    </TableCell>
                  </TableRow>
                ) : records.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={3}
                      className="h-24 text-center text-muted-foreground"
                    >
                      <div>Select a class and subject to load students.</div>
                      <div className="mt-1 text-xs">
                        If the list stays empty, check that this lesson exists
                        in the timetable for the selected date.
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((record) => (
                    <TableRow key={record.studentId._id}>
                      <TableCell>
                        <div className="font-medium">{record.studentId.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {record.studentId.email}
                        </div>
                      </TableCell>
                      <TableCell className="w-48">
                        <Select
                          value={record.status}
                          onValueChange={(value: attendanceStatus) =>
                            updateRecord(record.studentId._id, {
                              status: value,
                            })
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          value={record.note || ""}
                          onChange={(event) =>
                            updateRecord(record.studentId._id, {
                              note: event.target.value,
                            })
                          }
                          placeholder="Optional note"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Attendance;
