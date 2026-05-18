import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  GraduationCap,
  Loader2,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/hooks/AuthProvider";
import type {
  Class,
  assignment,
  assignmentSubmission,
  classAssignment,
} from "@/type";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

type AssignmentWithMeta = assignment & {
  className?: string;
  childId?: string;
  childName?: string;
};

interface ApiError {
  response?: {
    data?: {
      message?: string;
    };
  };
}

const getErrorMessage = (error: unknown, fallback: string) => {
  const apiError = error as ApiError;
  return apiError.response?.data?.message || fallback;
};

const getClassId = (value: Class | string | null | undefined) => {
  if (!value) return "";
  return typeof value === "string" ? value : value._id;
};

const getClassName = (value: Class | string | null | undefined) => {
  if (!value) return "Class";
  return typeof value === "string" ? "Class" : value.name;
};

const Assignments = () => {
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const isAdmin = user?.role === "admin";
  const isStudent = user?.role === "student";
  const isParent = user?.role === "parent";

  const [assignments, setAssignments] = useState<AssignmentWithMeta[]>([]);
  const [classAssignments, setClassAssignments] = useState<classAssignment[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeAssignment, setActiveAssignment] =
    useState<AssignmentWithMeta | null>(null);
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [submissionsOpen, setSubmissionsOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mySubmissions, setMySubmissions] = useState<
    Record<string, assignmentSubmission | null>
  >({});
  const [submissions, setSubmissions] = useState<assignmentSubmission[]>([]);

  const [form, setForm] = useState({
    title: "",
    description: "",
    classAssignmentId: "",
    dueDate: "",
  });

  const selectedClassAssignment = useMemo(
    () => classAssignments.find((item) => item._id === form.classAssignmentId),
    [classAssignments, form.classAssignmentId],
  );

  const fetchStudentSubmissions = useCallback(
    async (items: AssignmentWithMeta[]) => {
    const entries = await Promise.all(
      items.map(async (item) => {
        try {
          const { data } = await api.get(
            `/submissions/assignment/${item._id}/me`,
          );
          return [item._id, data] as const;
        } catch {
          return [item._id, null] as const;
        }
      }),
    );

    setMySubmissions(Object.fromEntries(entries));
    },
    [],
  );

  const fetchAssignmentsForClass = useCallback(async (classId: string, className?: string) => {
    const { data } = await api.get(`/assignments/class/${classId}`);
    return data.map((item: assignment) => ({
      ...item,
      className,
    }));
  }, []);

  const fetchAssignments = useCallback(async () => {
    if (!user) return;

    try {
      setLoading(true);

      if (isStudent) {
        const classId = getClassId(user.studentClass);

        if (!classId) {
          setAssignments([]);
          return;
        }

        const items = await fetchAssignmentsForClass(
          classId,
          getClassName(user.studentClass),
        );
        setAssignments(items);
        await fetchStudentSubmissions(items);
        return;
      }

      if (isParent) {
        const children = user.children || [];

        const items = (
          await Promise.all(
            children
              .map((child) => ({
                child,
                classId: getClassId(child.studentClass),
                className: getClassName(child.studentClass),
              }))
              .filter((item) => item.classId)
              .map(async ({ child, classId, className }) => {
                const childAssignments = await fetchAssignmentsForClass(
                  classId,
                  className,
                );

                return childAssignments.map((item: AssignmentWithMeta) => ({
                  ...item,
                  childId: child._id,
                  childName: child.name,
                  className,
                }));
              }),
          )
        ).flat();

        setAssignments(items);
        return;
      }

      if (isTeacher) {
        const { data } = await api.get(`/class-assignments/teacher/${user._id}`);
        setClassAssignments(data);

        const classMap = new Map<string, string>();
        data.forEach((item: classAssignment) => {
          classMap.set(item.classId._id, item.classId.name);
        });

        const items = (
          await Promise.all(
            [...classMap.entries()].map(([classId, className]) =>
              fetchAssignmentsForClass(classId, className),
            ),
          )
        ).flat();

        setAssignments(
          items.filter(
            (item) =>
              typeof item.teacherId !== "string" &&
              item.teacherId._id === user._id,
          ),
        );
        return;
      }

      if (isAdmin) {
        const { data } = await api.get("/classes");
        const classItems = data.classes || data;

        const items = (
          await Promise.all(
            classItems.map((item: Class) =>
              fetchAssignmentsForClass(item._id, item.name),
            ),
          )
        ).flat();

        setAssignments(items);
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load assignments"));
    } finally {
      setLoading(false);
    }
  }, [
    fetchAssignmentsForClass,
    fetchStudentSubmissions,
    isAdmin,
    isParent,
    isStudent,
    isTeacher,
    user,
  ]);

  useEffect(() => {
    void Promise.resolve().then(fetchAssignments);
  }, [fetchAssignments]);

  const handleCreate = async () => {
    if (!selectedClassAssignment) {
      toast.error("Select a class and subject");
      return;
    }

    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }

    try {
      await api.post("/assignments", {
        title: form.title,
        description: form.description,
        classId: selectedClassAssignment.classId._id,
        subjectId: selectedClassAssignment.subjectId._id,
        dueDate: form.dueDate || undefined,
      });
      toast.success("Assignment created");
      setCreateOpen(false);
      setForm({ title: "", description: "", classAssignmentId: "", dueDate: "" });
      fetchAssignments();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to create assignment"));
    }
  };

  const handleDelete = async (assignmentId: string) => {
    if (!confirm("Delete this assignment?")) return;

    try {
      await api.delete(`/assignments/${assignmentId}`);
      toast.success("Assignment deleted");
      fetchAssignments();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to delete assignment"));
    }
  };

  const openSubmit = (item: AssignmentWithMeta) => {
    setActiveAssignment(item);
    setAnswer("");
    setSubmissionOpen(true);
  };

  const handleSubmit = async () => {
    if (!activeAssignment) return;

    if (!answer.trim()) {
      toast.error("Answer is required");
      return;
    }

    try {
      setSubmitting(true);
      await api.post(`/submissions/assignment/${activeAssignment._id}`, {
        answer,
      });
      toast.success("Assignment submitted");
      setSubmissionOpen(false);
      fetchAssignments();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Submission failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const openSubmissions = async (item: AssignmentWithMeta) => {
    try {
      setActiveAssignment(item);
      const { data } = await api.get(`/submissions/assignment/${item._id}`);
      setSubmissions(data);
      setSubmissionsOpen(true);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load submissions"));
    }
  };

  const handleGrade = async (submissionId: string, grade: number) => {
    try {
      const { data } = await api.patch(`/submissions/${submissionId}/grade`, {
        grade,
      });
      setSubmissions((current) =>
        current.map((item) => (item._id === submissionId ? data : item)),
      );
      toast.success("Grade saved");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to save grade"));
    }
  };

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Assignments</h1>
          <p className="text-muted-foreground">
            {isStudent
              ? "View tasks, submit work, and track grades."
              : isParent
                ? "View your children's assignments and submitted work."
              : "Create tasks, review submissions, and grade student work."}
          </p>
        </div>
        {isTeacher && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Assignment
          </Button>
        )}
      </div>

      {assignments.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No assignments found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {assignments.map((item) => {
            const studentSubmission = mySubmissions[item._id];
            const isSubmitted = Boolean(studentSubmission);

            return (
              <Card key={item._id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="text-lg leading-tight">
                      {item.title}
                    </CardTitle>
                    {isStudent && (
                      <Badge variant={isSubmitted ? "default" : "secondary"}>
                        {isSubmitted ? "Submitted" : "Open"}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {item.description || "No description"}
                  </p>
                  <div className="grid gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4" />
                      {item.subjectId?.name || "Subject"}
                    </div>
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-4 w-4" />
                      {item.className || getClassName(item.classId)}
                      {isParent && item.childName ? ` - ${item.childName}` : ""}
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4" />
                      {item.dueDate
                        ? new Date(item.dueDate).toLocaleDateString()
                        : "No due date"}
                    </div>
                  </div>
                  {isStudent && isSubmitted && (
                    <div className="rounded-md bg-muted p-3 text-sm">
                      Grade:{" "}
                      <span className="font-semibold">
                        {studentSubmission?.grade ?? "Pending"}
                      </span>
                    </div>
                  )}
                  {isParent && item.childName && (
                    <div className="rounded-md bg-muted p-3 text-sm">
                      Student:{" "}
                      <span className="font-semibold">{item.childName}</span>
                    </div>
                  )}
                </CardContent>
                <CardFooter className="gap-2">
                  {isStudent && (
                    <Button
                      className="w-full"
                      variant={isSubmitted ? "outline" : "default"}
                      disabled={isSubmitted}
                      onClick={() => openSubmit(item)}
                    >
                      <Send className="mr-2 h-4 w-4" />
                      {isSubmitted ? "Submitted" : "Submit"}
                    </Button>
                  )}
                  {(isTeacher || isAdmin) && (
                    <>
                      <Button
                        className="flex-1"
                        variant="outline"
                        onClick={() => openSubmissions(item)}
                      >
                        <ClipboardCheck className="mr-2 h-4 w-4" />
                        Submissions
                      </Button>
                      <Button
                        variant="destructive"
                        size="icon"
                        onClick={() => handleDelete(item._id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Assignment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Class and subject</Label>
              <Select
                value={form.classAssignmentId}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    classAssignmentId: value,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select class and subject" />
                </SelectTrigger>
                <SelectContent>
                  {classAssignments.length === 0 ? (
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      No class assignments available
                    </div>
                  ) : (
                    classAssignments.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.classId.name} - {item.subjectId.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Due date</Label>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    dueDate: event.target.value,
                  }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={submissionOpen} onOpenChange={setSubmissionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{activeAssignment?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {activeAssignment?.description || "No description"}
            </p>
            <Separator />
            <div className="space-y-2">
              <Label>Your answer</Label>
              <Textarea
                className="min-h-40"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmissionOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={submissionsOpen} onOpenChange={setSubmissionsOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{activeAssignment?.title}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
            {submissions.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
                No submissions yet.
              </div>
            ) : (
              submissions.map((submission) => (
                <div key={submission._id} className="rounded-lg border p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="font-medium">
                        {submission.studentId?.name || "Student"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(submission.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        defaultValue={submission.grade ?? ""}
                        className="w-24"
                        onBlur={(event) => {
                          if (!event.target.value) return;
                          handleGrade(
                            submission._id,
                            Number(event.target.value),
                          );
                        }}
                      />
                      <span className="text-sm text-muted-foreground">/10</span>
                    </div>
                  </div>
                  <p className="mt-4 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">
                    {submission.answer}
                  </p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Assignments;
