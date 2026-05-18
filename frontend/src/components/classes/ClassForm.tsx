import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, type Resolver, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { getApiErrorMessage } from "@/lib/errors";
import { createClass, updateClass, type ClassPayload } from "@/services/classes";
import { getUsers } from "@/services/users";
import { getAcademicYears } from "@/services/academicYears";
import { classFormSchema, type ClassFormValues } from "./schema";

// UI Imports
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import type { Class, user } from "@/type";
import { CustomInput } from "@/components/global/CustomInput";
import { CustomSelect } from "@/components/global/CustomSelect";
import Modal from "@/components/global/Modal";

interface Option {
  _id: string;
  name: string;
}

const getId = (value: { _id?: string } | string | null | undefined) => {
  if (!value) return "";
  return typeof value === "string" ? value : value._id || "";
};

const EMPTY_CLASS: ClassFormValues = {
  name: "",
  capacity: 40,
  academicYear: "",
  classTeacher: "",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: Class | null;
  onSuccess: () => void;
  onCreated?: (created: Class) => void;
}
const ClassForm = ({
  open,
  onOpenChange,
  initialData,
  onSuccess,
  onCreated,
}: Props) => {
  const [teachers, setTeachers] = useState<user[]>([]);
  const [years, setYears] = useState<Option[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const loadOptions = useCallback(async () => {
    setLoadingOptions(true);
    try {
      const [teachersRes, yearsRes] = await Promise.all([
        getUsers({ role: "teacher" }),
        getAcademicYears(),
      ]);
      setTeachers(teachersRes.users || []);
      setYears(yearsRes.years || []);
    } catch {
      toast.error("Failed to load form options");
    } finally {
      setLoadingOptions(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadOptions();
    }
  }, [loadOptions, open]);

  const form = useForm<ClassFormValues>({
    resolver: zodResolver(classFormSchema) as Resolver<ClassFormValues>,
    defaultValues: EMPTY_CLASS,
  });

  useEffect(() => {
    if (initialData) {
      form.reset({
        name: initialData.name,
        capacity: initialData.capacity,
        academicYear: getId(initialData.academicYear),
        classTeacher: getId(initialData.classTeacher),
      });
    } else {
      form.reset(EMPTY_CLASS);
    }
  }, [initialData, form, open]);

  const onSubmit = async (data: ClassFormValues) => {
    try {
      const payload: ClassPayload = {
        name: data.name,
        academicYear: data.academicYear,
        capacity: data.capacity,
        classTeacher:
          data.classTeacher === "unassigned" || data.classTeacher === ""
            ? null
            : data.classTeacher || null,
      };
      if (initialData) {
        await updateClass(initialData._id, payload);
        toast.success("Class updated successfully");
      } else {
        const created = await createClass(payload);
        toast.success("Class created successfully");
        onCreated?.(created);
      }
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to save class"));
    }
  };

  const pending = form.formState.isSubmitting;

  const yearOptions = useMemo(
    () => years.map((year) => ({ label: year.name, value: year._id })),
    [years],
  );
  const teachersOptions = useMemo(
    () => teachers.map((teacher) => ({ label: teacher.name, value: teacher._id })),
    [teachers],
  );
  return (
    <Modal
      open={open}
      setOpen={onOpenChange}
      description={initialData ? "Edit Class" : "Create New Class"}
      title={initialData ? "Edit Class" : "Create New Class"}
    >
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <CustomInput
              control={form.control}
              name="name"
              label="Name"
              placeholder="Grade 1"
              disabled={pending}
            />
            <CustomSelect
              control={form.control}
              name="academicYear"
              label="Year"
              placeholder="Select Year"
              options={yearOptions}
              disabled={pending}
              loading={loadingOptions}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <CustomSelect
              control={form.control}
              name="classTeacher"
              label="Diriginte"
              placeholder="Select diriginte"
              options={teachersOptions}
              disabled={pending}
              loading={loadingOptions}
            />
            <Controller
              name="capacity"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="capacity">Max Capacity</FieldLabel>
                  <Input id="capacity" type="number" {...field} />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
        </FieldGroup>
        <Button
          className="w-full mt-2"
          type="submit"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? "Saving..." : "Save Class"}
        </Button>
      </form>
    </Modal>
  );
};

export default ClassForm;
