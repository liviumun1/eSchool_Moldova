import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  GraduationCap,
  Loader2,
  NotebookTabs,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/hooks/AuthProvider";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

interface CatalogUser {
  _id: string;
  name: string;
  email?: string;
}

interface CatalogClass {
  _id: string;
  name: string;
}

interface CatalogSubject {
  _id: string;
  name: string;
  code?: string;
}

interface CatalogAssignment {
  _id: string;
  title: string;
  dueDate?: string;
  classId: CatalogClass | null;
  subjectId: CatalogSubject | null;
  teacherId: CatalogUser | null;
}

interface CatalogEntry {
  _id: string;
  assignmentId: CatalogAssignment | null;
  studentId: CatalogUser | null;
  answer: string;
  grade?: number | null;
  createdAt: string;
}

interface CatalogSummary {
  total: number;
  graded: number;
  pending: number;
  average: number | null;
}

const getErrorMessage = (error: unknown, fallback: string) => {
  const apiError = error as ApiError;
  return apiError.response?.data?.message || fallback;
};

const Catalog = () => {
  const { user } = useAuth();
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [summary, setSummary] = useState<CatalogSummary>({
    total: 0,
    graded: 0,
    pending: 0,
    average: null,
  });
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");

  const isStudent = user?.role === "student";
  const isParent = user?.role === "parent";

  const fetchCatalog = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get("/catalog");
      setEntries(data.entries || []);
      setSummary(
        data.summary || {
          total: 0,
          graded: 0,
          pending: 0,
          average: null,
        },
      );
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load catalog"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchCatalog);
  }, [fetchCatalog]);

  const subjectOptions = useMemo(() => {
    const subjects = new Map<string, string>();
    entries.forEach((entry) => {
      const subject = entry.assignmentId?.subjectId;
      if (!subject) return;
      subjects.set(subject._id, subject.name);
    });

    return [...subjects.entries()].map(([value, label]) => ({ value, label }));
  }, [entries]);

  const classOptions = useMemo(() => {
    const classes = new Map<string, string>();
    entries.forEach((entry) => {
      const cls = entry.assignmentId?.classId;
      if (!cls) return;
      classes.set(cls._id, cls.name);
    });

    return [...classes.entries()].map(([value, label]) => ({ value, label }));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      const assignment = entry.assignmentId;
      if (!assignment) return false;

      const matchesSubject =
        subjectFilter === "all" ||
        assignment.subjectId?._id === subjectFilter;
      const matchesClass =
        classFilter === "all" || assignment.classId?._id === classFilter;

      return matchesSubject && matchesClass;
    });
  }, [classFilter, entries, subjectFilter]);

  const averageLabel = summary.average === null ? "N/A" : summary.average;

  if (loading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Catalog</h1>
          <p className="text-muted-foreground">
            {isStudent
              ? "View your grades by subject and assignment."
              : isParent
                ? "View your children's grades and submitted answers."
              : "Review student grades by class, subject, and assignment."}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={subjectFilter} onValueChange={setSubjectFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All subjects</SelectItem>
              {subjectOptions.map((subject) => (
                <SelectItem key={subject.value} value={subject.value}>
                  {subject.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isStudent && (
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {classOptions.map((cls) => (
                  <SelectItem key={cls.value} value={cls.value}>
                    {cls.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Average</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <NotebookTabs className="h-5 w-5 text-muted-foreground" />
              {averageLabel}/10
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Graded</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <BookOpen className="h-5 w-5 text-muted-foreground" />
              {summary.graded}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Pending</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <GraduationCap className="h-5 w-5 text-muted-foreground" />
              {summary.pending}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Grades</CardTitle>
          <CardDescription>
            {filteredEntries.length} records from submitted assignments
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {!isStudent && <TableHead>Student</TableHead>}
                <TableHead>Subject</TableHead>
                <TableHead>Assignment</TableHead>
                {!isStudent && <TableHead>Answer</TableHead>}
                {!isStudent && <TableHead>Class</TableHead>}
                {isStudent && <TableHead>Teacher</TableHead>}
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Grade</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEntries.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isStudent ? 5 : 7}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No catalog entries found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEntries.map((entry) => (
                  <TableRow key={entry._id}>
                    {!isStudent && (
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <UserRound className="h-4 w-4 text-muted-foreground" />
                          <span>{entry.studentId?.name || "Student"}</span>
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      {entry.assignmentId?.subjectId?.name || "Subject"}
                    </TableCell>
                    <TableCell>
                      {entry.assignmentId?.title || "Assignment"}
                    </TableCell>
                    {!isStudent && (
                      <TableCell className="max-w-xs truncate">
                        {entry.answer}
                      </TableCell>
                    )}
                    {!isStudent && (
                      <TableCell>
                        {entry.assignmentId?.classId?.name || "Class"}
                      </TableCell>
                    )}
                    {isStudent && (
                      <TableCell>
                        {entry.assignmentId?.teacherId?.name || "Teacher"}
                      </TableCell>
                    )}
                    <TableCell>
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {typeof entry.grade === "number" ? (
                        <Badge>{entry.grade}/10</Badge>
                      ) : (
                        <Badge variant="outline">Pending</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default Catalog;
