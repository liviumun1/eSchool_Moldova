import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clipboard,
  Copy,
  Loader2,
  MonitorUp,
  RefreshCw,
  Video,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { getClasses } from "@/services/classes";
import { useAuth } from "@/hooks/AuthProvider";
import type { Class, lessonSession } from "@/type";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ApiError {
  response?: {
    data?: {
      message?: string;
    };
    status?: number;
  };
}

type OnlineLesson = lessonSession & {
  meetingUrl?: string;
  meetingCode?: string;
  meetingProvider?: "google-meet" | "custom";
  meetingGeneratedAt?: Date | string;
};

type VirtualStatus = "live" | "upcoming" | "finished";

const DAYS_TO_GENERATE = 14;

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

const getAcademicYearId = (value: Class["academicYear"]) =>
  typeof value === "string" ? value : value?._id;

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

const getVirtualStatus = (
  dateValue: Date | string,
  startTime: string,
  endTime: string,
): VirtualStatus => {
  const date = new Date(dateValue);
  const now = new Date();
  const start = new Date(date);
  const end = new Date(date);
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);

  start.setHours(startHour || 0, startMinute || 0, 0, 0);
  end.setHours(endHour || 0, endMinute || 0, 0, 0);

  if (now >= start && now <= end) return "live";
  if (now > end) return "finished";
  return "upcoming";
};

const OnlineLessons = () => {
  const { user, year } = useAuth();
  const isAdmin = user?.role === "admin";
  const isTeacher = user?.role === "teacher";
  const isStudent = user?.role === "student";
  const isParent = user?.role === "parent";

  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [lessons, setLessons] = useState<OnlineLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const fetchOnlineLessons = useCallback(async (classId?: string) => {
    try {
      setLoading(true);
      const { data } = await api.get("/online-lessons", {
        params: {
          days: DAYS_TO_GENERATE,
          ...(classId ? { classId } : {}),
        },
      });
      setLessons(data.lessons || []);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load online lessons"));
      setLessons([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!user) return;

      if (isTeacher) {
        await fetchOnlineLessons();
        return;
      }

      if (isStudent) {
        const classId = getStudentClassId(user.studentClass);
        setSelectedClass(classId);
        await fetchOnlineLessons(classId);
        return;
      }

      if (isAdmin) {
        try {
          setLoading(true);
          const data = await getClasses({ limit: "100" });
          const classItems = (data.classes || []).filter(
            (item) => !year?._id || getAcademicYearId(item.academicYear) === year._id,
          );
          setClasses(classItems);

          if (classItems[0]) {
            setSelectedClass(classItems[0]._id);
            await fetchOnlineLessons(classItems[0]._id);
          } else {
            setLessons([]);
          }
        } catch (error: unknown) {
          toast.error(getErrorMessage(error, "Failed to load classes"));
        } finally {
          setLoading(false);
        }
        return;
      }

      if (isParent) {
        setLoading(false);
      }
    };

    void load();
  }, [fetchOnlineLessons, isAdmin, isParent, isStudent, isTeacher, user, year]);

  const activeLesson = useMemo(
    () =>
      lessons.find(
        (lesson) =>
          getVirtualStatus(lesson.date, lesson.startTime, lesson.endTime) ===
          "live",
      ) ||
      lessons.find((lesson) => lesson.meetingUrl) ||
      lessons[0] ||
      null,
    [lessons],
  );

  const generatedCount = lessons.filter((lesson) => lesson.meetingUrl).length;

  const handleAdminClassChange = async (classId: string) => {
    setSelectedClass(classId);
    await fetchOnlineLessons(classId);
  };

  const handleParentChildChange = async (classId: string) => {
    setSelectedClass(classId);
    await fetchOnlineLessons(classId);
  };

  const generateMeetLinks = async () => {
    try {
      setGenerating(true);
      const { data } = await api.post("/online-lessons/generate", {
        classId: selectedClass || undefined,
        days: DAYS_TO_GENERATE,
      });
      setLessons(data.lessons || []);
      if ((data.lessons || []).length === 0) {
        toast.error("No timetable lessons were found for online generation");
        return;
      }

      toast.success(
        Number(data.generated) > 0
          ? `${data.generated} Google Meet links generated`
          : "All Google Meet links were already generated",
      );
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to generate Meet links"));
    } finally {
      setGenerating(false);
    }
  };

  const copyMeetLink = async (url?: string) => {
    if (!url) return;

    try {
      await navigator.clipboard.writeText(url);
      toast.success("Meet link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const openMeet = (url?: string) => {
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Online Lessons</h1>
          <p className="text-muted-foreground">
            Google Meet links are stored on lesson sessions generated from the
            timetable.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {isAdmin && (
            <Select value={selectedClass} onValueChange={handleAdminClassChange}>
              <SelectTrigger className="w-full sm:w-56">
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
          )}
          {isParent && (
            <Select value={selectedClass} onValueChange={handleParentChildChange}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="Select child" />
              </SelectTrigger>
              <SelectContent>
                {(user?.children || [])
                  .filter((child) => child.studentClass)
                  .map((child) => {
                    const classId = getStudentClassId(child.studentClass);
                    return (
                      <SelectItem key={child._id} value={classId}>
                        {child.name} - {getStudentClassName(child.studentClass)}
                      </SelectItem>
                    );
                  })}
              </SelectContent>
            </Select>
          )}
          {(isAdmin || isTeacher) && (
            <Button onClick={generateMeetLinks} disabled={generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              Generate Meet Links
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex h-[70vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : lessons.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No timetable lessons available for online generation.
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(340px,0.6fr)]">
            <Card className="overflow-hidden">
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle className="flex items-center gap-2">
                    <Video className="h-5 w-5 text-primary" />
                    Google Meet Room
                  </CardTitle>
                  <Badge
                    variant={
                      activeLesson &&
                      getVirtualStatus(
                        activeLesson.date,
                        activeLesson.startTime,
                        activeLesson.endTime,
                      ) === "live"
                        ? "default"
                        : "secondary"
                    }
                  >
                    {activeLesson?.meetingUrl ? "Generated" : "Not generated"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 p-4">
                <div className="grid min-h-[360px] gap-4 lg:grid-cols-[minmax(0,1fr)_180px]">
                  <div className="flex min-h-72 flex-col justify-between rounded-lg border bg-muted/40 p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm text-muted-foreground">
                          {getEntityName(activeLesson?.classId, "Class")}
                        </div>
                        <h2 className="mt-1 text-2xl font-semibold">
                          {getEntityName(activeLesson?.subjectId, "Subject")}
                        </h2>
                      </div>
                      <MonitorUp className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border bg-background text-2xl font-semibold">
                      {getEntityCode(activeLesson?.subjectId, "SB").slice(0, 2)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">
                        {getEntityName(activeLesson?.teacherId, "Teacher")}
                      </span>
                      <span className="font-medium">
                        {activeLesson?.startTime} - {activeLesson?.endTime}
                      </span>
                    </div>
                  </div>
                  <div className="grid gap-3">
                    {["Teacher", "Student 1", "Student 2"].map((name) => (
                      <div
                        key={name}
                        className="flex min-h-24 items-center justify-center rounded-lg border bg-card text-sm font-medium"
                      >
                        {name}
                      </div>
                    ))}
                  </div>
                </div>
                <Separator />
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {activeLesson?.meetingUrl || "Generate a link first"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      The meeting URL is now saved on the backend lesson session.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={!activeLesson?.meetingUrl}
                      onClick={() => copyMeetLink(activeLesson?.meetingUrl)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      disabled={!activeLesson?.meetingUrl}
                      onClick={() => openMeet(activeLesson?.meetingUrl)}
                    >
                      <Video className="mr-2 h-4 w-4" />
                      Join
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    Scheduled Lessons
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{lessons.length}</div>
                  <p className="text-sm text-muted-foreground">
                    Materialized from the next two weeks of timetable data
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    Generated Links
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{generatedCount}</div>
                  <p className="text-sm text-muted-foreground">
                    Persisted Google Meet URLs available to this user
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {lessons.map((lesson) => {
              const virtualStatus = getVirtualStatus(
                lesson.date,
                lesson.startTime,
                lesson.endTime,
              );

              return (
                <Card key={lesson._id}>
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">
                            {getEntityCode(lesson.subjectId, "SUBJ")}
                          </Badge>
                          <Badge
                            variant={
                              virtualStatus === "live"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {virtualStatus}
                          </Badge>
                          <Badge
                            variant={lesson.meetingUrl ? "default" : "outline"}
                          >
                            {lesson.meetingUrl ? "Meet ready" : "No link"}
                          </Badge>
                        </div>
                        <div>
                          <h3 className="truncate text-lg font-semibold">
                            {getEntityName(lesson.subjectId, "Subject")}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {getEntityName(lesson.classId, "Class")} -{" "}
                            {getEntityName(lesson.teacherId, "Teacher")}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                          <span>
                            {new Date(lesson.date).toLocaleDateString()} -{" "}
                            {lesson.day}
                          </span>
                          <span>
                            {lesson.startTime} - {lesson.endTime}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          disabled={!lesson.meetingUrl}
                          onClick={() => copyMeetLink(lesson.meetingUrl)}
                        >
                          <Clipboard className="h-4 w-4" />
                        </Button>
                        <Button
                          disabled={!lesson.meetingUrl}
                          onClick={() => openMeet(lesson.meetingUrl)}
                        >
                          <Video className="mr-2 h-4 w-4" />
                          Join Lesson
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default OnlineLessons;
