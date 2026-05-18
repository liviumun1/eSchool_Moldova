import { api } from "@/lib/api";
import type {
  academicYear,
  listQuery,
  paginatedAcademicYearsResponse,
} from "@/type";
import { toQueryString } from "./query";

export const getAcademicYears = async (query: listQuery = {}) => {
  const queryString = toQueryString(query);
  const { data } = await api.get<paginatedAcademicYearsResponse>(
    `/academic-years${queryString ? `?${queryString}` : ""}`,
  );
  return data;
};

export const getCurrentAcademicYear = async () => {
  const { data } = await api.get<academicYear>("/academic-years/current");
  return data;
};

export const createAcademicYear = async (payload: unknown) => {
  const { data } = await api.post<academicYear>("/academic-years/create", payload);
  return data;
};

export const updateAcademicYear = async (id: string, payload: unknown) => {
  const { data } = await api.patch<academicYear>(
    `/academic-years/update/${id}`,
    payload,
  );
  return data;
};

export const deleteAcademicYear = async (id: string) => {
  const { data } = await api.delete<{ message: string }>(
    `/academic-years/delete/${id}`,
  );
  return data;
};
