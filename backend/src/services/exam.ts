import { type Request } from "express";

import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import type { IQuestion } from "../models/exam.ts";

type RequestUser = NonNullable<Request["user"]>;

type IdLike = {
  _id?: { toString: () => string } | string;
  toString?: () => string;
};

type RawQuestion = {
  questionText?: unknown;
  options?: unknown;
  correctAnswer?: unknown;
  points?: unknown;
};

type SubmittedAnswer = {
  questionId?: unknown;
  answer?: unknown;
};

export const getObjectId = (value: unknown) => {
  const candidate = value as IdLike | null | undefined;
  return candidate?._id?.toString?.() || candidate?.toString?.();
};

export const canCreateExamFor = async (
  user: RequestUser,
  classId: string,
  subjectId: string,
) => {
  if (user.role === "admin") {
    return Boolean(
      await Class.exists({
        _id: classId,
        subjects: subjectId,
      }),
    );
  }

  if (user.role !== "teacher") return false;

  return Boolean(
    await ClassAssignment.exists({
      classId,
      subjectId,
      teacherId: user._id,
    }),
  );
};

export const canManageExam = (
  user: RequestUser,
  exam: { teacher?: unknown },
) => user.role === "admin" || getObjectId(exam.teacher) === user._id.toString();

export const normalizeQuestions = (questions: RawQuestion[]) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("At least one question is required");
  }

  return questions.map((question) => {
    const options = Array.isArray(question.options)
      ? question.options.map((option) => String(option).trim()).filter(Boolean)
      : [];
    const correctAnswer = String(question.correctAnswer || "").trim();
    const points = Number(question.points || 1);

    if (!String(question.questionText || "").trim()) {
      throw new Error("Question text is required");
    }

    if (options.length < 2) {
      throw new Error("Each question must have at least two options");
    }

    if (!options.includes(correctAnswer)) {
      throw new Error("Correct answer must match one of the options");
    }

    if (!Number.isFinite(points) || points < 1) {
      throw new Error("Question points must be at least 1");
    }

    return {
      questionText: String(question.questionText).trim(),
      type: "MCQ" as const,
      options,
      correctAnswer,
      points,
    };
  });
};

export const gradeExamAnswers = ({
  questions,
  answers,
}: {
  questions: IQuestion[];
  answers: SubmittedAnswer[];
}) => {
  const answersByQuestion = new Map(
    answers.map((answer) => [
      answer.questionId?.toString(),
      String(answer.answer || "").trim(),
    ]),
  );
  const missingAnswer = questions.some(
    (question) => !answersByQuestion.has(question._id.toString()),
  );

  if (missingAnswer) {
    return {
      ok: false as const,
      message: "All questions must be answered",
    };
  }

  let score = 0;
  const totalPoints = questions.reduce(
    (total, question) => total + Number(question.points || 0),
    0,
  );

  questions.forEach((question) => {
    const submitted = answersByQuestion.get(question._id.toString());
    if (submitted === question.correctAnswer) {
      score += Number(question.points || 0);
    }
  });

  return {
    ok: true as const,
    score,
    totalPoints,
  };
};

