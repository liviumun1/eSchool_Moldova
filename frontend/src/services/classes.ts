import { api } from "@/lib/api";
import type { Class, paginatedClassesResponse, listQuery } from "@/type";
import { toQueryString } from "./query";

export type ClassPayload = {
  name: string;
  academicYear: string;
  capacity: number;
  classTeacher: string | null;
};

export const getClasses = async (query: listQuery = {}) => {
  const queryString = toQueryString(query);
  const { data } = await api.get<paginatedClassesResponse>(
    `/classes${queryString ? `?${queryString}` : ""}`,
  );
  return data;
};

export const createClass = async (payload: ClassPayload) => {
  const { data } = await api.post<Class>("/classes/create", payload);
  return data;
};

export const updateClass = async (id: string, payload: ClassPayload) => {
  const { data } = await api.patch<Class>(`/classes/update/${id}`, payload);
  return data;
};

export const deleteClass = async (id: string) => {
  const { data } = await api.delete<{ message: string }>(`/classes/delete/${id}`);
  return data;
};
