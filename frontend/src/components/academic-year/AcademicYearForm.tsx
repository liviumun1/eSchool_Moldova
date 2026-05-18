import { useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { CustomInput } from "@/components/global/CustomInput";
import { getApiErrorMessage } from "@/lib/errors";
import {
  createAcademicYear,
  updateAcademicYear,
} from "@/services/academicYears";
import { formSchema, type FormValues } from "./schema";
import type { academicYear } from "@/type";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: academicYear | null;
  onSuccess: () => void;
}

const getDefaultCalendar = () => {
  const currentYear = new Date().getFullYear();

  return {
    terms: [
      {
        name: "Semester 1",
        startDate: new Date(currentYear, 8, 1),
        endDate: new Date(currentYear, 11, 24),
      },
      {
        name: "Semester 2",
        startDate: new Date(currentYear + 1, 0, 11),
        endDate: new Date(currentYear + 1, 4, 29),
      },
    ],
    holidays: [
      {
        name: "Winter vacation",
        startDate: new Date(currentYear, 11, 25),
        endDate: new Date(currentYear + 1, 0, 10),
        type: "vacation" as const,
      },
    ],
  };
};

const AcademicYearForm = ({
  open,
  onOpenChange,
  initialData,
  onSuccess,
}: Props) => {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      isCurrent: false,
      ...getDefaultCalendar(),
    },
  });
  const dialogTitle = initialData ? "Edit Year" : "New Academic Year";
  const submitLabel = form.formState.isSubmitting ? "Saving..." : "Save Changes";

  const renderDateField = (
    name:
      | "fromYear"
      | "toYear"
      | `terms.${number}.startDate`
      | `terms.${number}.endDate`
      | `holidays.${number}.startDate`
      | `holidays.${number}.endDate`,
    label: string,
    disabledBefore?: Date,
  ) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel>{label}</FieldLabel>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn(
                  "w-full pl-3 text-left font-normal",
                  !field.value && "text-muted-foreground",
                )}
              >
                {field.value ? (
                  format(field.value, "PPP")
                ) : (
                  <span>Pick a date</span>
                )}
                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={field.value}
                onSelect={field.onChange}
                disabled={(date: Date) =>
                  disabledBefore ? date < disabledBefore : false
                }
                autoFocus
              />
            </PopoverContent>
          </Popover>
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  );

  useEffect(() => {
    if (initialData) {
      const defaults = getDefaultCalendar();
      form.reset({
        name: initialData.name,
        fromYear: new Date(initialData.fromYear),
        toYear: new Date(initialData.toYear),
        isCurrent: initialData.isCurrent,
        terms: initialData.terms?.length
          ? initialData.terms.map((term) => ({
              name: term.name,
              startDate: new Date(term.startDate),
              endDate: new Date(term.endDate),
            }))
          : defaults.terms,
        holidays: initialData.holidays?.length
          ? initialData.holidays.map((holiday) => ({
              name: holiday.name,
              startDate: new Date(holiday.startDate),
              endDate: new Date(holiday.endDate),
              type: holiday.type,
            }))
          : defaults.holidays,
      });
    } else {
      form.reset({
        name: "",
        fromYear: undefined,
        toYear: undefined,
        isCurrent: false,
        ...getDefaultCalendar(),
      });
    }
  }, [initialData, form, open]);

  const onSubmit = async (data: FormValues) => {
    try {
      if (initialData) {
        await updateAcademicYear(initialData._id, data);
        toast.success("Academic year updated");
      } else {
        await createAcademicYear(data);
        toast.success("Academic year created");
      }
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to save academic year"));
    }
  };
  const pending = form.formState.isSubmitting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-160">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>
            Set the duration for this session.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup className="space-y-2">
            <CustomInput
              control={form.control}
              name="name"
              label="Year Name"
              placeholder="2026"
              disabled={pending}
            />
            <div className="grid grid-cols-2 gap-4">
              {renderDateField("fromYear", "Start Date")}
              {renderDateField(
                "toYear",
                "End Date",
                form.getValues("fromYear"),
              )}
            </div>
            <div className="space-y-3 rounded-md border p-4">
              <div>
                <h3 className="font-medium">Semesters</h3>
                <p className="text-sm text-muted-foreground">
                  These dates are used by timetable and attendance history.
                </p>
              </div>
              {[0, 1].map((index) => (
                <div key={index} className="grid gap-3 md:grid-cols-3">
                  <CustomInput
                    control={form.control}
                    name={`terms.${index}.name`}
                    label={`Semester ${index + 1}`}
                    placeholder={`Semester ${index + 1}`}
                    disabled={pending}
                  />
                  {renderDateField(
                    `terms.${index}.startDate`,
                    "Start Date",
                  )}
                  {renderDateField(
                    `terms.${index}.endDate`,
                    "End Date",
                    form.getValues(`terms.${index}.startDate`),
                  )}
                </div>
              ))}
            </div>
            <div className="space-y-3 rounded-md border p-4">
              <div>
                <h3 className="font-medium">Winter Vacation</h3>
                <p className="text-sm text-muted-foreground">
                  Timetable history skips this date range.
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <CustomInput
                  control={form.control}
                  name="holidays.0.name"
                  label="Name"
                  placeholder="Winter vacation"
                  disabled={pending}
                />
                {renderDateField("holidays.0.startDate", "Start Date")}
                {renderDateField(
                  "holidays.0.endDate",
                  "End Date",
                  form.getValues("holidays.0.startDate"),
                )}
              </div>
            </div>
            <Controller
              name="isCurrent"
              control={form.control}
              render={({ field: { value, onChange, ...field } }) => (
                <Field>
                  <div className="flex gap-2 rounded-md border p-4">
                    <Checkbox
                      id="isCurrent"
                      checked={value}
                      onCheckedChange={onChange}
                      {...field}
                    />
                    <div className="space-y-1 leading-none">
                      <FieldLabel
                        htmlFor="isCurrent"
                        className="cursor-pointer"
                      >
                        Set as Active
                      </FieldLabel>
                      <p className="text-[0.8rem] text-muted-foreground mt-1">
                        Automatically deactivates others.
                      </p>
                    </div>
                  </div>
                </Field>
              )}
            />
          </FieldGroup>
          <DialogFooter className="mt-6">
            <Button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="w-full"
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AcademicYearForm;
