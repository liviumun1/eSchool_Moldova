import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  Loader2,
  Clock,
  Calendar,
  Award,
  ArrowLeft,
  Save,
  Trash2,
  Plus,
} from "lucide-react";

import { getApiErrorMessage } from "@/lib/errors";
import {
  deleteExam,
  getExam,
  getExamResult,
  submitExam,
  toggleExamStatus,
  updateExamQuestions,
} from "@/services/exams";
import { useAuth } from "@/hooks/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import type { exam, question, Submission } from "@/type";
import ExamRadio from "@/components/lms/ExamRadio";

type EditableQuestion = question & {
  correctAnswer: string;
  points: number;
};

const cloneQuestions = (questions: question[]): EditableQuestion[] =>
  questions.map((question) => ({
    ...question,
    options: [...(question.options || [])],
    correctAnswer: question.correctAnswer || "",
    points: question.points || 1,
  }));

const Exam = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStudent = user?.role === "student";
  const isTeacher = user?.role === "teacher" || user?.role === "admin";

  const [exam, setExam] = useState<exam | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingQuestions, setSavingQuestions] = useState(false);
  const [editableQuestions, setEditableQuestions] = useState<EditableQuestion[]>(
    [],
  );
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submission, setSubmission] = useState<Submission | null>(null);
  const totalPoints = submission && exam
    ? exam.questions.reduce((total, question) => total + (question.points || 0), 0)
    : 0;
  const percentage =
    submission && totalPoints > 0
      ? Math.round((submission.score / totalPoints) * 100)
      : 0;

  const fetchExam = useCallback(async () => {
    if (!id) return;

    setLoading(true);
    try {
      const [{ data: examData }, resultResponse] = await Promise.all([
        getExam(id).then((data) => ({ data })),
        isStudent
          ? getExamResult(id).then((data) => ({ data })).catch(() => null)
          : Promise.resolve(null),
      ]);

      setExam(examData);
      setSubmission(resultResponse?.data || null);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to load exam"));
      navigate("/lms/exams");
    } finally {
      setLoading(false);
    }
  }, [id, isStudent, navigate]);

  useEffect(() => {
    void fetchExam();
  }, [fetchExam]);

  useEffect(() => {
    if (exam && isTeacher) {
      setEditableQuestions(cloneQuestions(exam.questions));
    }
  }, [exam, isTeacher]);

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!exam) {
    navigate("/lms/exams");
    return;
  }

  if (!exam.isActive && !isTeacher) {
    navigate("/lms/exams");
    return;
  }

  const isExpired = exam.isActive && new Date() > new Date(exam.dueDate);
  if ((!exam.isActive || isExpired) && !isTeacher) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center text-center space-y-4">
        <Clock className="h-12 w-12 text-accent-foreground" />
        <h2 className="text-xl font-bold">Exam Unavailable</h2>
        <p className="text-muted-foreground">
          This exam is currently closed or has expired.
        </p>
        <Button onClick={() => navigate("/lms/exams")}>Back to List</Button>
      </div>
    );
  }

  const handleTeacherDelete = async () => {
    if (!confirm("Are you sure you want to delete this exam?")) return;
    try {
      await deleteExam(id || "");
      toast.success("Exam deleted");
      navigate("/lms/exams");
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete"));
    }
  };

  const handleStudentSubmit = async () => {
    if (!exam) return;

    // Validate if all questions answered (Optional)
    if (Object.keys(answers).length < exam.questions.length) {
      toast.error("Please answer all questions before submitting.");
      return;
    }

    try {
      setSubmitting(true);
      // Transform answers map to array for backend
      const payload = Object.entries(answers).map(([qId, ans]) => ({
        questionId: qId,
        answer: ans,
      }));

      const data = await submitExam(id || "", payload);
      toast.success(`Exam submitted! Score: ${data.score}/${data.totalPoints}`);
      navigate("/lms/exams");
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Submission failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    try {
      const data = await toggleExamStatus(id || "");
      toast.success(data.message);
      void fetchExam();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to update status"));
    }
  };

  const updateQuestion = (
    index: number,
    patch: Partial<EditableQuestion>,
  ) => {
    setEditableQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  };

  const updateOption = (questionIndex: number, optionIndex: number, value: string) => {
    setEditableQuestions((current) =>
      current.map((question, currentQuestionIndex) => {
        if (currentQuestionIndex !== questionIndex) return question;

        const options = [...question.options];
        const previousOption = options[optionIndex];
        options[optionIndex] = value;

        return {
          ...question,
          options,
          correctAnswer:
            question.correctAnswer === previousOption ? value : question.correctAnswer,
        };
      }),
    );
  };

  const removeQuestion = (index: number) => {
    setEditableQuestions((current) =>
      current.filter((_, questionIndex) => questionIndex !== index),
    );
  };

  const addQuestion = () => {
    setEditableQuestions((current) => [
      ...current,
      {
        _id: `new-${Date.now()}`,
        questionText: "",
        type: "MCQ",
        options: ["", "", "", ""],
        correctAnswer: "",
        points: 1,
      },
    ]);
  };

  const saveQuestions = async () => {
    if (!id) return;

    try {
      setSavingQuestions(true);
      const data = await updateExamQuestions(id, editableQuestions);
      setExam(data);
      toast.success("Questions saved");
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to save questions"));
    } finally {
      setSavingQuestions(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      {/* Header Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">{exam.title}</h1>
          <Badge variant={exam.isActive ? "default" : "secondary"}>
            {exam.isActive ? "Active" : "Draft"}
          </Badge>
        </div>
        <div className="flex gap-4 text-muted-foreground text-sm">
          <div className="flex items-center gap-1">
            <Clock className="h-4 w-4" /> {exam.duration} Minutes
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="h-4 w-4" /> Due:{" "}
            {new Date(exam.dueDate).toLocaleDateString()}
          </div>
        </div>
      </div>
      {/* to test logout and sign in as student */}
      {/* Teacher Control: Toggle Status */}
      {isTeacher && (
        <>
          <Separator />
          <div className="bg-card p-4 rounded-lg flex items-center justify-between border">
            <div className="text-lg font-semibold">Teacher Controls</div>
            <div className="flex gap-2 ml-2">
              <Button onClick={() => navigate("/lms/exams")}>
                Back to List
              </Button>
              <Button type="button" variant="outline" onClick={addQuestion}>
                <Plus className="mr-2 h-4 w-4" />
                Add Question
              </Button>
              <Button
                variant={exam.isActive ? "destructive" : "default"}
                onClick={handleToggleStatus}
              >
                {exam.isActive ? "Unpublish Exam" : "Publish Exam"}
              </Button>
              <Button onClick={saveQuestions} disabled={savingQuestions}>
                {savingQuestions ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save Questions
              </Button>
              <Button variant="destructive" onClick={handleTeacherDelete}>
                Delete Exam
              </Button>
            </div>
          </div>
          <Separator />
        </>
      )}

      {/* Student Results Section currently false */}
      {isStudent && submission && (
        <>
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-8 space-y-4">
              <div className="h-16 w-16 bg-yellow-100 rounded-full flex items-center justify-center">
                <Award className="h-8 w-8 text-yellow-600" />
              </div>
              <div className="text-center">
                <h1 className="text-3xl font-bold">Exam Results</h1>
                <p className="text-muted-foreground">You scored</p>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-extrabold text-primary">
                  {submission.score}
                </span>
                <span className="text-2xl text-muted-foreground">
                  / {totalPoints}
                </span>
              </div>
              <Badge
                variant={percentage >= 50 ? "default" : "destructive"}
                className="text-lg px-4 py-1"
              >
                {percentage}%
              </Badge>
            </CardContent>
          </Card>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/lms/exams")}
            >
              <ArrowLeft className="h-4 w-4 mr-2" /> Back to Exams
            </Button>
            <h2 className="text-xl font-semibold ml-auto">Review Answers</h2>
          </div>
        </>
      )}

      {/* questions list */}
      <div className="space-y-6">
        {(isTeacher ? editableQuestions : exam.questions).map((q, index) => (
          <Card key={q._id}>
            <CardHeader className="pb-3">
              {isTeacher ? (
                <div className="flex items-start gap-3">
                  <span className="pt-2 text-muted-foreground">{index + 1}.</span>
                  <div className="flex-1 space-y-2">
                    <Label>Question</Label>
                    <Textarea
                      value={q.questionText}
                      onChange={(event) =>
                        updateQuestion(index, {
                          questionText: event.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="w-24 space-y-2">
                    <Label>Points</Label>
                    <Input
                      type="number"
                      min={1}
                      value={q.points}
                      onChange={(event) =>
                        updateQuestion(index, {
                          points: Number(event.target.value),
                        })
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeQuestion(index)}
                    disabled={editableQuestions.length <= 1}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <CardTitle className="text-lg font-medium flex gap-2">
                  <span className="text-muted-foreground">{index + 1}.</span>
                  {q.questionText}
                  <span className="ml-auto text-xs font-normal text-muted-foreground bg-secondary px-2 py-1 rounded">
                    {q.points} pts
                  </span>
                </CardTitle>
              )}
            </CardHeader>
            <CardContent>
              {isTeacher ? (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {q.options.map((opt, i) => (
                      <div key={i} className="space-y-2">
                        <Label>Option {i + 1}</Label>
                        <Input
                          value={opt}
                          onChange={(event) =>
                            updateOption(index, i, event.target.value)
                          }
                        />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <Label>Correct Answer</Label>
                    <Input
                      value={q.correctAnswer}
                      onChange={(event) =>
                        updateQuestion(index, {
                          correctAnswer: event.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              ) : (
                // STUDENT VIEW: Radio Group
                <ExamRadio
                  answers={answers}
                  question={q}
                  setAnswers={setAnswers}
                  submission={submission}
                />
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {/* Footer Actions */}
      <div className="flex justify-end gap-4 pt-4">
        {isStudent && !submission && (
          <Button
            size="lg"
            className="w-full md:w-auto min-w-50"
            onClick={handleStudentSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              "Submit Exam"
            )}
          </Button>
        )}
      </div>
    </div>
  );
};
// show the result since I'm an admin
export default Exam;
