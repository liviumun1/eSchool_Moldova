import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Download,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/hooks/AuthProvider";
import type { Class, classAssignment, studyMaterial, subject } from "@/type";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";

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

const formatFileSize = (size: number) => {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const getFileIcon = (mimeType: string) => {
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
    return FileSpreadsheet;
  }
  if (mimeType.includes("zip") || mimeType.includes("rar")) return FileArchive;
  return FileText;
};

const StudyMaterials = () => {
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";
  const isAdmin = user?.role === "admin";
  const canUpload = isTeacher || isAdmin;

  const [materials, setMaterials] = useState<studyMaterial[]>([]);
  const [classAssignments, setClassAssignments] = useState<classAssignment[]>(
    [],
  );
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    classAssignmentId: "",
    classId: "",
    subjectId: "",
    file: null as File | null,
  });

  const selectedClassAssignment = useMemo(
    () => classAssignments.find((item) => item._id === form.classAssignmentId),
    [classAssignments, form.classAssignmentId],
  );

  const selectedAdminClass = useMemo(
    () => classes.find((item) => item._id === form.classId),
    [classes, form.classId],
  );

  const adminSubjects = selectedAdminClass?.subjects || [];

  const fetchMaterials = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get("/study-materials");
      setMaterials(data);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load study materials"));
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUploadOptions = useCallback(async () => {
    if (!user || !canUpload) return;

    try {
      if (isTeacher) {
        const { data } = await api.get(`/class-assignments/teacher/${user._id}`);
        setClassAssignments(data);
      }

      if (isAdmin) {
        const { data } = await api.get("/classes?limit=100");
        setClasses(data.classes || data);
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to load upload options"));
    }
  }, [canUpload, isAdmin, isTeacher, user]);

  useEffect(() => {
    void Promise.all([fetchMaterials(), fetchUploadOptions()]);
  }, [fetchMaterials, fetchUploadOptions]);

  const resetForm = () => {
    setForm({
      title: "",
      description: "",
      classAssignmentId: "",
      classId: "",
      subjectId: "",
      file: null,
    });
  };

  const handleUpload = async () => {
    const classId = isTeacher
      ? selectedClassAssignment?.classId._id
      : form.classId;
    const subjectId = isTeacher
      ? selectedClassAssignment?.subjectId._id
      : form.subjectId;

    if (!form.title.trim() || !classId || !subjectId || !form.file) {
      toast.error("Title, class, subject and file are required");
      return;
    }

    const body = new FormData();
    body.append("title", form.title.trim());
    body.append("description", form.description.trim());
    body.append("classId", classId);
    body.append("subjectId", subjectId);
    body.append("file", form.file);

    try {
      setSubmitting(true);
      await api.post("/study-materials", body, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Study material uploaded");
      setUploadOpen(false);
      resetForm();
      await fetchMaterials();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to upload material"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (material: studyMaterial) => {
    try {
      const { data } = await api.get(
        `/study-materials/${material._id}/download`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = material.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to download material"));
    }
  };

  const handleDelete = async (materialId: string) => {
    if (!confirm("Delete this study material?")) return;

    try {
      await api.delete(`/study-materials/${materialId}`);
      toast.success("Study material deleted");
      await fetchMaterials();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to delete material"));
    }
  };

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
          <h1 className="text-3xl font-bold tracking-tight">
            Study Materials
          </h1>
          <p className="text-muted-foreground">
            {canUpload
              ? "Upload files for the classes and subjects you teach."
              : "Download resources shared for your classes and subjects."}
          </p>
        </div>
        {canUpload && (
          <Button onClick={() => setUploadOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Upload Material
          </Button>
        )}
      </div>

      {materials.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No study materials found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {materials.map((material) => {
            const Icon = getFileIcon(material.mimeType);

            return (
              <Card key={material._id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div className="rounded-md border p-2">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="break-words text-lg leading-tight">
                        {material.title}
                      </CardTitle>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {material.originalName}
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {material.description || "No description"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{material.classId?.name}</Badge>
                    <Badge variant="outline">
                      {material.subjectId?.name || "Subject"}
                    </Badge>
                  </div>
                  <div className="grid gap-1 text-sm text-muted-foreground">
                    <div>Teacher: {material.teacherId?.name || "Teacher"}</div>
                    <div>Size: {formatFileSize(material.size)}</div>
                    <div>
                      Uploaded:{" "}
                      {new Date(material.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="gap-2">
                  <Button
                    className="flex-1"
                    variant="outline"
                    onClick={() => handleDownload(material)}
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </Button>
                  {canUpload && (
                    <Button
                      variant="destructive"
                      size="icon"
                      onClick={() => handleDelete(material._id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Study Material</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {isTeacher ? (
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
            ) : (
              <>
                <div className="space-y-2">
                  <Label>Class</Label>
                  <Select
                    value={form.classId}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        classId: value,
                        subjectId: "",
                      }))
                    }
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
                    value={form.subjectId}
                    onValueChange={(value) =>
                      setForm((current) => ({ ...current, subjectId: value }))
                    }
                    disabled={!form.classId}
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
              <Label>File</Label>
              <Input
                type="file"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    file: event.target.files?.[0] || null,
                  }))
                }
              />
              <div className="text-xs text-muted-foreground">
                Max 50 MB. PDF, images, Word, Excel, PowerPoint, archives and
                other study files are accepted.
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setUploadOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={submitting}>
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StudyMaterials;
