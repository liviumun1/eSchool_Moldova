import { api } from "@/lib/api";
import type { listQuery, paginatedSubjectsResponse, subject } from "@/type";
import { toQueryString } from "./query";

export type SubjectPayload = {
  name: string;
  code: string;
  teacher: string[];
  isActive: boolean;
};

export const getSubjects = async (query: listQuery = {}) => {
  const queryString = toQueryString(query);
  const { data } = await api.get<paginatedSubjectsResponse>(
    `/subjects${queryString ? `?${queryString}` : ""}`,
  );
  return data;
};

export const createSubject = async (payload: SubjectPayload) => {
  const { data } = await api.post<subject>("/subjects/create", payload);
  return data;
};

export const updateSubject = async (id: string, payload: SubjectPayload) => {
  const { data } = await api.patch<subject>(`/subjects/update/${id}`, payload);
  return data;
};

export const deleteSubject = async (id: string) => {
  const { data } = await api.delete<{ message: string }>(`/subjects/delete/${id}`);
  return data;
};
