import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { toast } from "sonner";

import {
  type Class,
  type UserRole,
  type subject,
  type user,
} from "@/type";
import { FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { CustomInput } from "@/components/global/CustomInput";
import { getApiErrorMessage } from "@/lib/errors";
import { getClasses } from "@/services/classes";
import { getSubjects } from "@/services/subjects";
import { getProfile, getUsers, loginUser, registerUser, updateUser } from "@/services/users";
import { CustomSelect } from "@/components/global/CustomSelect";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "@/hooks/AuthProvider";
import { CustomMultiSelect } from "@/components/global/CustomMultiSelect";

export type FormType = "login" | "create" | "update";
interface Props {
  type: FormType;
  initialData?: user | null;
  onSuccess?: () => void;
  role?: UserRole;
}

const createSchema = (type: FormType) => {
  return z
    .object({
      name:
        type === "login"
          ? z.string().optional()
          : z.string().min(2, "Name is required"),
      classId: z.string().optional(),
      subjectIds: z.array(z.string()).optional(),
      parentIds: z.array(z.string()).optional(),
      childIds: z.array(z.string()).optional(),
      email: z.email("Invalid email address"),
      role: z.string().optional(),
      password:
        type === "update"
          ? z
              .string()
              .optional()
              .refine((val) => !val || val.length >= 6, {
                message: "Password must be at least 6 characters",
              })
          : z.string().min(6, "Password must be at least 6 characters"),
      confirmPassword:
        type === "create"
          ? z.string().min(8, {
              message: "Password must be at least 8 characters.",
            })
          : z.string().optional(),
    })
    .superRefine((data, ctx) => {
      if (type === "create" && data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Passwords don't match",
          path: ["confirmPassword"],
        });
      }
    });
};

type FormValues = z.infer<ReturnType<typeof createSchema>>;

const UniversalUserForm = ({ type, initialData, onSuccess, role }: Props) => {
  const isUpdate = type === "update";
  const isLogin = type === "login";
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [subjects, setSubjects] = useState<subject[]>([]);
  const [parents, setParents] = useState<user[]>([]);
  const [students, setStudents] = useState<user[]>([]);

  const form = useForm<FormValues>({
    resolver: zodResolver(createSchema(type)),
    defaultValues: {
      name: "",
      email: "",
      role: role,
      password: "",
      classId: undefined,
      subjectIds: [],
      parentIds: [],
      childIds: [],
    },
  });

  useEffect(() => {
    if (isLogin) return;

    const fetchClasses = async () => {
      try {
        setLoading(true);
        const data = await getClasses();
        setClasses(data.classes);
      } catch (error) {
        toast.error("Failed to load Classes");
      } finally {
        setLoading(false);
      }
    };
    fetchClasses();
  }, [isLogin, type]);

  useEffect(() => {
    if (isLogin) return;

    const fetchSubjects = async () => {
      try {
        setLoadingOptions(true);
        const data = await getSubjects();
        setSubjects(data.subjects);
        setLoadingOptions(false);
      } catch (error) {
        toast.error("Failed to load subjects");
      } finally {
        setLoadingOptions(false);
      }
    };
    fetchSubjects();
  }, [isLogin, type]);

  useEffect(() => {
    if (isLogin) return;

    const fetchRelations = async () => {
      try {
        if (role === "student") {
          const data = await getUsers({ role: "parent", limit: 100 });
          setParents(data.users || []);
        }

        if (role === "parent") {
          const data = await getUsers({ role: "student", limit: 100 });
          setStudents(data.users || []);
        }
      } catch (error) {
        toast.error("Failed to load family options");
      }
    };

    fetchRelations();
  }, [isLogin, role]);

  useEffect(() => {
    if (initialData && isUpdate) {
      const existingClassId =
        typeof initialData.studentClass === "object"
          ? initialData.studentClass?._id
          : initialData.studentClass;

      form.reset({
        name: initialData.name || "",
        email: initialData.email || "",
        role: initialData.role || "student",
        password: "",
        classId: existingClassId || "",
        subjectIds:
          (initialData.teacherSubject || initialData.teacherSubjects)?.map(
            (s) => s._id,
          ) || [],
        parentIds: initialData.parents?.map((parent) => parent._id) || [],
        childIds: initialData.children?.map((child) => child._id) || [],
      });
    }
  }, [isUpdate, initialData, form, classes]);

  async function onSubmit(data: FormValues) {
    try {
      const payload = {
        studentClass: data.classId ? data.classId : undefined,
        teacherSubject: data.subjectIds ? data.subjectIds : [],
        parentIds: data.parentIds || [],
        childIds: data.childIds || [],
        ...data,
      };
      if (isLogin) {
        await loginUser({
          email: data.email,
          password: data.password || "",
        });
        const profile = await getProfile();
        setUser(profile.user);
        toast.success("Logged in successfully");
        navigate("/dashboard");
      } else if (type === "create") {
        await registerUser(payload);
        toast.success("Account created successfully!");
        if (onSuccess) onSuccess();
      } else if (type === "update" && initialData?._id) {
        await updateUser(initialData._id, payload);
        toast.success("User updated successfully");
        if (onSuccess) onSuccess();
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "An error occurred. Please try again."));
    }
  }

  const classOptions = Array.isArray(classes)
    ? classes.map((c) => ({
        label: c.name,
        value: c._id,
      }))
    : [];
  const subjectOptions = Array.isArray(subjects)
    ? subjects.map((s) => ({ label: s.name, value: s._id }))
    : [];
  const parentOptions = Array.isArray(parents)
    ? parents.map((parent) => ({ label: parent.name, value: parent._id }))
    : [];
  const childOptions = Array.isArray(students)
    ? students.map((student) => ({ label: student.name, value: student._id }))
    : [];
  const roleOptions = role ? [{ label: role, value: role }] : [];

  const pending = form.formState.isSubmitting;
  const showRoleSelector = !isLogin;
  const showClassSelector = !isLogin && role === "student";
  const showSubjectSelector = !isLogin && role === "teacher";
  const showParentSelector = !isLogin && role === "student";
  const showChildSelector = !isLogin && role === "parent";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-4 w-full">
          {!isLogin && (
            <CustomInput
              control={form.control}
              name="name"
              label="Full Name"
              placeholder="Jane Doe"
              disabled={pending}
            />
          )}
          {showRoleSelector && (
            <CustomSelect
              control={form.control}
              name="role"
              label="Role"
              placeholder="Select role"
              options={roleOptions}
              disabled={pending}
            />
          )}
          <div className="col-span-2 space-y-2">
            {showClassSelector && (
              <CustomSelect
                control={form.control}
                name="classId"
                label="Class"
                placeholder="Select Class"
                options={classOptions}
                disabled={pending}
                loading={loading}
              />
            )}
            {showParentSelector && (
              <CustomMultiSelect
                control={form.control}
                name="parentIds"
                label="Parents"
                placeholder="Select at least one parent..."
                options={parentOptions}
                disabled={pending}
              />
            )}
            {showChildSelector && (
              <CustomMultiSelect
                control={form.control}
                name="childIds"
                label="Children"
                placeholder="Select children..."
                options={childOptions}
                disabled={pending}
              />
            )}
            {showSubjectSelector && (
              <CustomMultiSelect
                control={form.control}
                name="subjectIds"
                label="Subjects"
                placeholder="Select subjects..."
                options={subjectOptions}
                loading={loadingOptions}
                disabled={pending}
              />
            )}
            <CustomInput
              control={form.control}
              name="email"
              label="Email Address"
              type="email"
              placeholder="m@example.com"
              disabled={pending}
            />
          </div>
          <div className="col-span-2">
            <CustomInput
              control={form.control}
              name="password"
              label="Password"
              type="password"
              placeholder={isUpdate ? "New Password (Optional)" : "Password"}
              disabled={pending}
            />
          </div>
          {type === "create" && (
            <div className="col-span-2">
              <CustomInput
                control={form.control}
                name="confirmPassword"
                label="Confirm Password"
                type="password"
                placeholder={"Confirm Password"}
                disabled={pending}
              />
            </div>
          )}
          <div className="col-span-2 mt-2">
            <Button type="submit" className="w-full" disabled={pending}>
              {pending
                ? "Processing..."
                : type === "login"
                ? "Sign In"
                : type === "create"
                ? "Create Account"
                : "Save Changes"}
            </Button>
          </div>
        </div>
      </FieldGroup>
    </form>
  );
};

export default UniversalUserForm;
