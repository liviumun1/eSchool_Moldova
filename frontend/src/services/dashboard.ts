import { api } from "@/lib/api";
import type { dashboardStats } from "@/type";

export const getDashboardStats = async () => {
  const { data } = await api.get<dashboardStats>("/dashboard/stats");
  return data;
};
