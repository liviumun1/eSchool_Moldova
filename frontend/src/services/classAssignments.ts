import { api } from "@/lib/api";
import type { classAssignment } from "@/type";

export const getTeacherClassAssignments = async (teacherId: string) => {
  const { data } = await api.get<classAssignment[]>(
    `/class-assignments/teacher/${teacherId}`,
  );
  return data;
};

export const getClassAssignments = async (classId: string) => {
  const { data } = await api.get<classAssignment[]>(
    `/class-assignments/class/${classId}`,
  );
  return data;
};

export const createClassAssignment = async (payload: {
  classId: string;
  teacherId: string;
  subjectId: string;
}) => {
  const { data } = await api.post<classAssignment>("/class-assignments", payload);
  return data;
};

export const deleteClassAssignment = async (assignmentId: string) => {
  const { data } = await api.delete<{ message: string }>(
    `/class-assignments/${assignmentId}`,
  );
  return data;
};
