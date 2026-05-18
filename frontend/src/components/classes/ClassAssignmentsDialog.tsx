import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";

import type { Class, classAssignment, subject, user } from "@/type";
import {
  createClassAssignment,
  deleteClassAssignment,
  getClassAssignments,
} from "@/services/classAssignments";
import { getUsers } from "@/services/users";
import { getSubjects } from "@/services/subjects";
import { getApiErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cls: Class | null;
}

const ClassAssignmentsDialog = ({ open, onOpenChange, cls }: Props) => {
  const [assignments, setAssignments] = useState<classAssignment[]>([]);
  const [teachers, setTeachers] = useState<user[]>([]);
  const [subjects, setSubjects] = useState<subject[]>([]);
  const [teacherId, setTeacherId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const assignedSubjectIds = useMemo(
    () => new Set(assignments.map((assignment) => assignment.subjectId._id)),
    [assignments],
  );
  const selectedTeacher = useMemo(
    () => teachers.find((teacher) => teacher._id === teacherId),
    [teacherId, teachers],
  );
  const availableSubjects = useMemo(() => {
    if (!selectedTeacher) return [];

    const teacherSubjectIds = new Set(
      (selectedTeacher.teacherSubject || selectedTeacher.teacherSubjects || [])
        .map((item) => item._id)
        .filter(Boolean),
    );

    return subjects.filter(
      (subject) =>
        teacherSubjectIds.has(subject._id) &&
        !assignedSubjectIds.has(subject._id),
    );
  }, [assignedSubjectIds, selectedTeacher, subjects]);

  const fetchData = useCallback(async () => {
    if (!cls) return;

    try {
      setLoading(true);
      const [assignmentsData, teachersData, subjectsData] = await Promise.all([
        getClassAssignments(cls._id),
        getUsers({ role: "teacher", limit: 100 }),
        getSubjects({ limit: 100 }),
      ]);

      setAssignments(assignmentsData);
      setTeachers(teachersData.users || []);
      setSubjects(subjectsData.subjects || []);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to load teacher assignments"));
    } finally {
      setLoading(false);
    }
  }, [cls]);

  useEffect(() => {
    if (open) {
      void Promise.resolve().then(fetchData);
    }
  }, [fetchData, open]);

  const handleTeacherChange = (value: string) => {
    setTeacherId(value);
    setSubjectId("");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTeacherId("");
      setSubjectId("");
    }

    onOpenChange(nextOpen);
  };

  const handleCreate = async () => {
    if (!cls || !teacherId || !subjectId) {
      toast.error("Select teacher and subject");
      return;
    }

    try {
      setSaving(true);
      const data = await createClassAssignment({
        classId: cls._id,
        teacherId,
        subjectId,
      });
      setAssignments((current) => [...current, data]);
      setTeacherId("");
      setSubjectId("");
      toast.success("Teacher assigned");
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to assign teacher"));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (assignmentId: string) => {
    try {
      await deleteClassAssignment(assignmentId);
      setAssignments((current) =>
        current.filter((assignment) => assignment._id !== assignmentId),
      );
      toast.success("Teacher assignment removed");
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to remove assignment"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Teacher Assignments</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <div className="text-sm text-muted-foreground">Class</div>
            <div className="text-lg font-semibold">{cls?.name || "Class"}</div>
            <div className="text-sm text-muted-foreground">
              Diriginte: {cls?.classTeacher?.name || "Unassigned"}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label>Teacher</Label>
              <Select value={teacherId} onValueChange={handleTeacherChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select teacher" />
                </SelectTrigger>
                <SelectContent>
                  {teachers.length === 0 ? (
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      No teachers available
                    </div>
                  ) : (
                    teachers.map((teacher) => (
                      <SelectItem key={teacher._id} value={teacher._id}>
                        {teacher.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Subject</Label>
              <Select
                value={subjectId}
                onValueChange={setSubjectId}
                disabled={!teacherId}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {!teacherId ? (
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      Select a teacher first
                    </div>
                  ) : availableSubjects.length === 0 ? (
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      This teacher has no unassigned subjects for this class
                    </div>
                  ) : (
                    availableSubjects.map((subject) => (
                      <SelectItem key={subject._id} value={subject._id}>
                        {subject.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              onClick={handleCreate}
              disabled={saving || !teacherId || !subjectId}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add
            </Button>
          </div>

          <Separator />

          <div className="space-y-3">
            <div className="text-sm font-medium">Current assignments</div>
            {loading ? (
              <div className="flex items-center justify-center rounded-lg border p-8">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : assignments.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                No teacher assignments yet.
              </div>
            ) : (
              <div className="space-y-2">
                {assignments.map((assignment) => (
                  <div
                    key={assignment._id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserRoundCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {assignment.teacherId.name}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {assignment.teacherId.email}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline">
                        {assignment.subjectId.name}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemove(assignment._id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ClassAssignmentsDialog;
