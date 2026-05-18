import { useEffect, useState } from "react";
import { useForm, Controller, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Sparkles, Loader2 } from "lucide-react";
import { getApiErrorMessage } from "@/lib/errors";
import { getClasses } from "@/services/classes";
import { getSubjects } from "@/services/subjects";
import { generateExam } from "@/services/exams";
import { getTeacherClassAssignments } from "@/services/classAssignments";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { useAuth } from "@/hooks/AuthProvider";
import type { Class, classAssignment, subject } from "@/type";

const schema = z.object({
  subject: z.string().min(1, "Subject is required"),
  class: z.string().min(1, "Class is required"),
  topic: z.string().min(3, "Topic is required"),
  difficulty: z.enum(["Easy", "Medium", "Hard"]),
  count: z.coerce.number().min(1).max(20),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const ExamGenerator = ({ open, onOpenChange, onSuccess }: Props) => {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [assignments, setAssignments] = useState<classAssignment[]>([]);
  const [loading, setLoading] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues: {
      topic: "",
      difficulty: "Medium",
      count: 5,
    },
  });

  useEffect(() => {
    if (!open || !user) return;

    const fetchOptions = async () => {
      try {
        if (user.role === "teacher") {
          const teacherAssignments = await getTeacherClassAssignments(user._id);
          const classesById = new Map<string, Class>();
          const subjectsById = new Map<string, subject>();

          teacherAssignments.forEach((assignment) => {
            classesById.set(assignment.classId._id, assignment.classId);
            subjectsById.set(assignment.subjectId._id, assignment.subjectId);
          });

          setAssignments(teacherAssignments);
          setClasses([...classesById.values()]);
          setSubjects([...subjectsById.values()]);
          return;
        }

        const [subjectsData, classesData] = await Promise.all([
          getSubjects(),
          getClasses(),
        ]);
        setAssignments([]);
        setSubjects(subjectsData.subjects);
        setClasses(classesData.classes);
      } catch (error: unknown) {
        toast.error(getApiErrorMessage(error, "Failed to load exam options"));
      }
    };

    void fetchOptions();
  }, [open, user]);

  const selectedClass = form.watch("class");
  const availableSubjects =
    user?.role === "teacher" && selectedClass
      ? subjects.filter((subject) =>
          assignments.some(
            (assignment) =>
              assignment.classId._id === selectedClass &&
              assignment.subjectId._id === subject._id,
          ),
        )
      : subjects;

  useEffect(() => {
    const currentSubject = form.getValues("subject");
    if (
      currentSubject &&
      !availableSubjects.some((subject) => subject._id === currentSubject)
    ) {
      form.setValue("subject", "");
    }
  }, [availableSubjects, form]);

  const onSubmit = async (values: FormValues) => {
    try {
      setLoading(true);

      await generateExam({
        ...values,
        title: `${values.topic} Quiz`,
      });

      toast.success("AI is generating the exam! Check back in a moment.");
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to start generation"));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-125">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            Generate AI Quiz
          </DialogTitle>
          <DialogDescription>
            Describe the topic, and AI will create questions for you.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Controller
                name="subject"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Subject</FieldLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableSubjects.map((s) => (
                          <SelectItem key={s._id} value={s._id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />

              <Controller
                name="class"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Class</FieldLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select..." />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((c) => (
                          <SelectItem key={c._id} value={c._id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            </div>

            <Controller
              name="topic"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>Topic / Concept</FieldLabel>
                  <Input
                    placeholder="e.g. Photosynthesis, WW2, Algebra"
                    {...field}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <Controller
                name="difficulty"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Difficulty</FieldLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Easy">Easy</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Hard">Hard</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />

              <Controller
                name="count"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Question Count</FieldLabel>
                    <Input type="number" {...field} />
                  </Field>
                )}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" /> Generate Questions
                </>
              )}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
};
export default ExamGenerator;
