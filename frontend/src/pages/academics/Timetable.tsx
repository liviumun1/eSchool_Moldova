import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/hooks/AuthProvider";
import type { classAssignment, lessonSession, period, schedule } from "@/type";
import GeneratorControls, {
  type GenSettings,
} from "@/components/timetable/GeneratorControls";
import TimetableGrid from "@/components/timetable/TimetableGrid";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BookOpen,
  CalendarCheck,
  GraduationCap,
  Loader2,
} from "lucide-react";

interface ApiError {
  response?: {
    data?: {
      message?: string;
    };
    status?: number;
  };
}

const getErrorMessage = (error: unknown, fallback: string) => {
  const apiError = error as ApiError;
  return apiError.response?.data?.message || fallback;
};

const getStudentClassId = (studentClass: unknown) => {
  if (!studentClass) return "";
  return typeof studentClass === "string"
    ? studentClass
    : (studentClass as { _id?: string })._id || "";
};

const getStudentClassName = (studentClass: unknown) => {
  if (!studentClass || typeof studentClass === "string") return "Class";
  return (studentClass as { name?: string }).name || "Class";
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const SELECTED_CLASS_KEY = "selectedTimetableClass";
const isRestPeriod = (item?: period | null) =>
  item?.type === "break" || item?.type === "lunch";

const getEntityName = (
  value:
    | string
    | { name?: string; code?: string; email?: string; _id?: string }
    | undefined,
  fallback: string,
) => (typeof value === "string" ? fallback : value?.name || fallback);

const getEntityCode = (
  value: string | { code?: string } | undefined,
  fallback: string,
) => (typeof value === "string" ? fallback : value?.code || fallback);

const Timetable = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isStudent = user?.role === "student";
  const isTeacher = user?.role === "teacher";
  const isParent = user?.role === "parent";

  const [scheduleData, setScheduleData] = useState<schedule[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedClass, setSelectedClass] = useState("");
  const [classAssignments, setClassAssignments] = useState<classAssignment[]>(
    [],
  );
  const [editOpen, setEditOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<{
    day: string;
    period: period | null;
  } | null>(null);
  const [editForm, setEditForm] = useState({
    day: "",
    classAssignmentId: "",
    startTime: "",
    endTime: "",
  });
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [deletingPeriod, setDeletingPeriod] = useState(false);
  const [lessonSessions, setLessonSessions] = useState<lessonSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const fetchTimetable = useCallback(async (classId: string) => {
    if (!classId) return;

    try {
      setLoadingSchedule(true);
      const { data } = await api.get(`/timetables/${classId}`);
      setScheduleData(data.schedule || []);
    } catch (error: unknown) {
      const apiError = error as ApiError;

      if (apiError.response?.status === 404) {
        setScheduleData([]);
        if (!isAdmin) {
          toast("No schedule found for this class");
        }
      } else {
        toast.error(getErrorMessage(error, "Failed to load timetable"));
      }
    } finally {
      setLoadingSchedule(false);
    }
  }, [isAdmin]);

  const fetchTeacherTimetable = useCallback(async () => {
    try {
      setLoadingSchedule(true);
      const { data } = await api.get("/timetables/teacher/me");
      setScheduleData(data.schedule || []);
      setSelectedClass("");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load teacher timetable"));
    } finally {
      setLoadingSchedule(false);
    }
  }, []);

  const fetchLessonSessions = useCallback(async (classId: string) => {
    if (!classId) {
      setLessonSessions([]);
      return;
    }

    try {
      setLoadingSessions(true);
      const { data } = await api.get(`/timetables/sessions/${classId}`, {
        params: { limit: 80 },
      });
      setLessonSessions(data.sessions || []);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load lesson history"));
      setLessonSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    if (selectedClass) {
      void Promise.resolve().then(() => fetchTimetable(selectedClass));
      void Promise.resolve().then(() => fetchLessonSessions(selectedClass));
    }
  }, [fetchLessonSessions, fetchTimetable, selectedClass]);

  useEffect(() => {
    if (!isStudent) return;

    const classId = getStudentClassId(user?.studentClass);
    if (classId) {
      void Promise.resolve().then(() => {
        setSelectedClass(classId);
      });
    }
  }, [isStudent, user?.studentClass]);

  useEffect(() => {
    if (!isTeacher) return;
    void Promise.resolve().then(fetchTeacherTimetable);
  }, [fetchTeacherTimetable, isTeacher]);

  useEffect(() => {
    if (!isAdmin || selectedClass) return;

    const savedClass = localStorage.getItem(SELECTED_CLASS_KEY);
    if (savedClass) setSelectedClass(savedClass);
  }, [isAdmin, selectedClass]);

  useEffect(() => {
    if (!isAdmin) return;

    if (selectedClass) {
      localStorage.setItem(SELECTED_CLASS_KEY, selectedClass);
    } else {
      localStorage.removeItem(SELECTED_CLASS_KEY);
    }
  }, [isAdmin, selectedClass]);

  useEffect(() => {
    const fetchAssignments = async () => {
      if (!isAdmin || !selectedClass) {
        setClassAssignments([]);
        return;
      }

      try {
        const { data } = await api.get(
          `/class-assignments/class/${selectedClass}`,
        );
        setClassAssignments(data);
      } catch (error: unknown) {
        toast.error(getErrorMessage(error, "Failed to load class assignments"));
      }
    };

    void fetchAssignments();
  }, [isAdmin, selectedClass]);

  const handleGenerate = async (
    selectedClass: string,
    yearId: string,
    settings: GenSettings,
  ) => {
    try {
      setIsGenerating(true);
      const { data } = await api.post("/timetables/generate", {
        classId: selectedClass,
        academicYearId: yearId,
        settings,
      });

      toast.success(data.message || "AI Generation Started");

      setTimeout(() => {
        void fetchTimetable(selectedClass);
        setIsGenerating(false);
        toast.success("Schedule refreshed!");
      }, 5000);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Generation failed"));
      setIsGenerating(false);
    }
  };

  const handleEditPeriod = (day: string, item: period) => {
    const assignment = isRestPeriod(item)
      ? null
      : classAssignments.find(
          (classAssignment) =>
            classAssignment.subjectId._id === item.subject?._id &&
            classAssignment.teacherId._id === item.teacher?._id,
        );

    setEditingPeriod({ day, period: item });
    setEditForm({
      day,
      classAssignmentId: assignment?._id || item.type || "",
      startTime: item.startTime,
      endTime: item.endTime,
    });
    setEditOpen(true);
  };

  const handleCreatePeriod = (
    day: string,
    startTime: string,
    endTime: string,
  ) => {
    setEditingPeriod({ day, period: null });
    setEditForm({
      day,
      classAssignmentId: "",
      startTime,
      endTime,
    });
    setEditOpen(true);
  };

  const handleAddLessonClick = () => {
    if (!selectedClass) {
      toast.error("Select a class first");
      return;
    }

    handleCreatePeriod("Monday", "08:00", "08:45");
  };

  const handleSavePeriod = async () => {
    if (!selectedClass || !editingPeriod) return;

    const editingRestPeriod = isRestPeriod(editingPeriod.period);
    const assignment = editingRestPeriod
      ? null
      : classAssignments.find((item) => item._id === editForm.classAssignmentId);

    if (!editingRestPeriod && !assignment) {
      toast.error("Select teacher and subject");
      return;
    }

    try {
      setSavingPeriod(true);
      const payload = editingRestPeriod
        ? {
            day: editForm.day,
            type: editForm.classAssignmentId,
            startTime: editForm.startTime,
            endTime: editForm.endTime,
          }
        : {
            day: editForm.day,
            type: "lesson",
            subjectId: assignment?.subjectId._id,
            teacherId: assignment?.teacherId._id,
            startTime: editForm.startTime,
            endTime: editForm.endTime,
          };
      const { data } = editingPeriod.period?._id
        ? await api.patch(
            `/timetables/${selectedClass}/periods/${editingPeriod.period._id}`,
            payload,
          )
        : await api.post(`/timetables/${selectedClass}/periods`, payload);
      setScheduleData(data.schedule || []);
      void fetchLessonSessions(selectedClass);
      setEditOpen(false);
      setEditingPeriod(null);
      toast.success(
        editingRestPeriod
          ? "Break updated"
          : editingPeriod.period
            ? "Lesson updated"
            : "Lesson added",
      );
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to update lesson"));
    } finally {
      setSavingPeriod(false);
    }
  };

  const handleDeletePeriod = async () => {
    const periodId = editingPeriod?.period?._id;
    if (!selectedClass || !periodId) return;
    if (!confirm("Delete this lesson from the timetable?")) return;

    try {
      setDeletingPeriod(true);
      const { data } = await api.delete(
        `/timetables/${selectedClass}/periods/${periodId}`,
      );
      setScheduleData(data.schedule || []);
      void fetchLessonSessions(selectedClass);
      setEditOpen(false);
      setEditingPeriod(null);
      toast.success("Lesson deleted");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to delete lesson"));
    } finally {
      setDeletingPeriod(false);
    }
  };

  return (
    <div className="space-y-6 p-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {isAdmin ? "Timetable Management" : "Timetable"}
        </h1>
        <p className="text-muted-foreground">
          {isStudent
            ? "View your weekly class schedule."
            : isParent
              ? "View your children's weekly schedules."
              : isTeacher
                ? "View schedules for your assigned classes."
                : "View or manage weekly schedules."}
        </p>
      </div>

      {isParent && (
        <div className="max-w-sm space-y-2">
          <Label>Child</Label>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select child" />
            </SelectTrigger>
            <SelectContent>
              {(user?.children || []).length === 0 ? (
                <div className="px-2 py-3 text-sm text-muted-foreground">
                  No children assigned
                </div>
              ) : (
                (user?.children || [])
                  .filter((child) => child.studentClass)
                  .map((child) => {
                    const classId = getStudentClassId(child.studentClass);
                    const className = getStudentClassName(child.studentClass);

                    return (
                      <SelectItem key={child._id} value={classId}>
                        {child.name} - {className}
                      </SelectItem>
                    );
                  })
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      {isTeacher && (
        <div className="space-y-3">
          <Button
            type="button"
            variant={!selectedClass ? "default" : "outline"}
            onClick={() => void fetchTeacherTimetable()}
          >
            My schedule
          </Button>
        </div>
      )}

      {isAdmin && (
        <div className="space-y-3">
          <GeneratorControls
            onGenerate={handleGenerate}
            onClassChange={fetchTimetable}
            isGenerating={isGenerating}
            selectedClass={selectedClass}
            setSelectedClass={setSelectedClass}
          />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <BookOpen className="h-4 w-4 text-muted-foreground" />
              Lessons
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {scheduleData.reduce(
                (total, day) =>
                  total +
                  day.periods.filter(
                    (period) =>
                      period.type !== "break" && period.type !== "lunch",
                  ).length,
                0,
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <GraduationCap className="h-4 w-4 text-muted-foreground" />
              Active Days
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{scheduleData.length}</div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="plan" className="space-y-4">
        <TabsList>
          <TabsTrigger value="plan">Weekly plan</TabsTrigger>
          <TabsTrigger value="history">Lesson history</TabsTrigger>
        </TabsList>

        <TabsContent value="plan" className="space-y-4">
          <TimetableGrid
            schedule={scheduleData}
            isLoading={loadingSchedule}
            canEdit={isAdmin && Boolean(selectedClass)}
            onEditPeriod={handleEditPeriod}
            onCreatePeriod={handleCreatePeriod}
            onAddLesson={handleAddLessonClick}
            emptyTitle={
              isTeacher && !selectedClass
                ? "No lessons assigned yet"
                : "No timetable available"
            }
            emptyDescription={
              isTeacher && !selectedClass
                ? "Once your classes are generated, your lessons will appear here."
                : "Select a class or generate a timetable to view the schedule."
            }
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarCheck className="h-5 w-5 text-muted-foreground" />
                Lesson history
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!selectedClass && !isStudent && !isParent ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                  Select a class to view concrete lesson sessions.
                </div>
              ) : loadingSessions ? (
                <div className="flex h-32 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : lessonSessions.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                  No past lesson sessions for this class yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {lessonSessions.map((session) => (
                    <div
                      key={session._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">
                            {getEntityCode(session.subjectId, "SUBJ")}
                          </Badge>
                          <span className="font-medium">
                            {getEntityName(session.subjectId, "Subject")}
                          </span>
                          <Badge variant="secondary">{session.status}</Badge>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {new Date(session.date).toLocaleDateString()} -{" "}
                          {session.day} - {session.startTime} -{" "}
                          {session.endTime}
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {getEntityName(session.teacherId, "Teacher")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isRestPeriod(editingPeriod?.period)
                ? "Edit Break"
                : editingPeriod?.period
                  ? "Edit Lesson"
                  : "Add Lesson"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Day</Label>
              <Select
                value={editForm.day}
                onValueChange={(value) =>
                  setEditForm((current) => ({
                    ...current,
                    day: value,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select day" />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map((day) => (
                    <SelectItem key={day} value={day}>
                      {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>
                {isRestPeriod(editingPeriod?.period)
                  ? "Break type"
                  : "Teacher and subject"}
              </Label>
              <Select
                value={editForm.classAssignmentId}
                onValueChange={(value) =>
                  setEditForm((current) => ({
                    ...current,
                    classAssignmentId: value,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={
                      isRestPeriod(editingPeriod?.period)
                        ? "Select break type"
                        : "Select teacher and subject"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {isRestPeriod(editingPeriod?.period) ? (
                    <>
                      <SelectItem value="break">Break</SelectItem>
                      <SelectItem value="lunch">Lunch break</SelectItem>
                    </>
                  ) : classAssignments.length === 0 ? (
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      No teacher assignments available
                    </div>
                  ) : (
                    classAssignments.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.subjectId.name} - {item.teacherId.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Start time</Label>
                <Input
                  type="time"
                  value={editForm.startTime}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      startTime: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>End time</Label>
                <Input
                  type="time"
                  value={editForm.endTime}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      endTime: event.target.value,
                    }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={handleDeletePeriod}
              disabled={
                deletingPeriod || savingPeriod || !editingPeriod?.period?._id
              }
            >
              {deletingPeriod
                ? "Deleting..."
                : isRestPeriod(editingPeriod?.period)
                  ? "Delete break"
                  : "Delete lesson"}
            </Button>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSavePeriod} disabled={savingPeriod}>
              {savingPeriod ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Timetable;
