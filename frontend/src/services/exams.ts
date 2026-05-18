import { api } from "@/lib/api";
import type { exam, question, Submission } from "@/type";

export type SubmitExamResponse = {
  score: number;
  totalPoints: number;
};

export type ExamStatusResponse = {
  message: string;
  _id: string;
  isActive: boolean;
};

export type GenerateExamPayload = {
  subject: string;
  class: string;
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  count: number;
  title: string;
};

export const getExams = async () => {
  const { data } = await api.get<exam[]>("/exams");
  return data;
};

export const getExam = async (id: string) => {
  const { data } = await api.get<exam>(`/exams/${id}`);
  return data;
};

export const getExamResult = async (id: string) => {
  const { data } = await api.get<Submission>(`/exams/${id}/result`);
  return data;
};

export const submitExam = async (
  id: string,
  answers: { questionId: string; answer: string }[],
) => {
  const { data } = await api.post<SubmitExamResponse>(`/exams/${id}/submit`, {
    answers,
  });
  return data;
};

export const toggleExamStatus = async (id: string) => {
  const { data } = await api.patch<ExamStatusResponse>(`/exams/${id}/status`);
  return data;
};

export const updateExamQuestions = async (id: string, questions: question[]) => {
  const { data } = await api.patch<exam>(`/exams/${id}/questions`, {
    questions,
  });
  return data;
};

export const deleteExam = async (id: string) => {
  const { data } = await api.delete<{ message: string }>(`/exams/${id}`);
  return data;
};

export const generateExam = async (payload: GenerateExamPayload) => {
  const { data } = await api.post<{ message: string; examId: string }>(
    "/exams/generate",
    payload,
  );
  return data;
};
