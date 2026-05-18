import { api } from "@/lib/api";
import type { listQuery, paginatedUsersResponse, user } from "@/type";
import { toQueryString } from "./query";

export const getUsers = async (query: listQuery = {}) => {
  const queryString = toQueryString(query);
  const { data } = await api.get<paginatedUsersResponse>(
    `/users${queryString ? `?${queryString}` : ""}`,
  );
  return data;
};

export const getProfile = async () => {
  const { data } = await api.get<{ user: user }>("/users/profile");
  return data;
};

export const loginUser = async (payload: { email: string; password: string }) => {
  const { data } = await api.post<user>("/users/login", payload);
  return data;
};

export const registerUser = async (payload: unknown) => {
  const { data } = await api.post<user>("/users/register", payload);
  return data;
};

export const updateUser = async (id: string, payload: unknown) => {
  const { data } = await api.put<user>(`/users/update/${id}`, payload);
  return data;
};

export const deleteUser = async (id: string) => {
  const { data } = await api.delete<{ message: string }>(`/users/delete/${id}`);
  return data;
};

export const logoutUser = async () => {
  const { data } = await api.post<{ message: string }>("/users/logout");
  return data;
};
