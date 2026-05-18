import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Clock, GraduationCap, Plus, UserRound } from "lucide-react";
import type { period, schedule } from "@/type";

interface Props {
  schedule: schedule[];
  isLoading: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  canEdit?: boolean;
  onEditPeriod?: (day: string, period: period) => void;
  onCreatePeriod?: (day: string, startTime: string, endTime: string) => void;
  onAddLesson?: () => void;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const getTodayName = () =>
  new Date().toLocaleDateString("en-US", { weekday: "long" });

const timeToMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  if (
    hours === undefined ||
    minutes === undefined ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes)
  ) {
    return 0;
  }

  return hours * 60 + minutes;
};

const minutesToTime = (value: number) => {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}`;
};

const getDefaultEndTime = (startTime: string, slots: string[]) => {
  const currentIndex = slots.indexOf(startTime);
  const nextSlot = slots[currentIndex + 1];

  if (nextSlot) return nextSlot;

  return minutesToTime(timeToMinutes(startTime) + 45);
};

const TimetableGrid = ({
  schedule,
  isLoading,
  emptyTitle = "No timetable available",
  emptyDescription = "Select a class to view the weekly schedule.",
  canEdit = false,
  onEditPeriod,
  onCreatePeriod,
  onAddLesson,
}: Props) => {
  const today = getTodayName();
  const displaySchedule = useMemo(() => {
    return (schedule || []).map((day) => {
      const periods = [...(day.periods || [])].sort((a, b) =>
        a.startTime.localeCompare(b.startTime),
      );

      return {
        ...day,
        periods,
      };
    });
  }, [schedule]);

  const timeSlots = useMemo(() => {
    const times = new Set<string>();

    displaySchedule.forEach((day) => {
      day.periods.forEach((item) => {
        if (item.startTime) times.add(item.startTime);
      });
    });

    return Array.from(times).sort();
  }, [displaySchedule]);

  const periodByDayAndTime = useMemo(() => {
    const map = new Map<string, period>();

    displaySchedule.forEach((day) => {
      day.periods.forEach((item) => {
        map.set(`${day.day}-${item.startTime}`, item);
      });
    });

    return map;
  }, [displaySchedule]);

  const getRowLabel = (startTime: string) => {
    for (const day of displaySchedule) {
      const found = day.periods.find((item) => item.startTime === startTime);
      if (found) return `${found.startTime} - ${found.endTime}`;
    }

    return startTime;
  };

  const getRowType = (startTime: string) => {
    for (const day of displaySchedule) {
      const found = day.periods.find((item) => item.startTime === startTime);
      if (found?.type === "break" || found?.type === "lunch") {
        return found.type;
      }
    }

    return "lesson";
  };

  if (isLoading) {
    return (
      <div className="flex h-125 w-full items-center justify-center rounded-lg border bg-card">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading schedule...</p>
        </div>
      </div>
    );
  }

  if (displaySchedule.length === 0 || timeSlots.length === 0) {
    return (
      <div className="flex h-100 w-full flex-col items-center justify-center rounded-lg border border-dashed bg-card">
        <Clock className="mb-3 h-10 w-10 text-muted-foreground" />
        <h3 className="text-lg font-semibold">{emptyTitle}</h3>
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-full overflow-x-auto rounded-lg border bg-card">
      <div className="flex w-full min-w-190 flex-col">
        <div className="flex border-b bg-muted/40">
          <div className="flex w-28 shrink-0 items-center justify-center border-r p-3 text-sm font-medium text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>Time</span>
              {canEdit && onAddLesson && (
                <button
                  type="button"
                  onClick={onAddLesson}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border bg-background text-foreground transition hover:bg-accent hover:text-accent-foreground"
                  title="Add lesson"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          {DAYS.map((day) => (
            <div
              key={day}
              className="min-w-0 flex-1 border-r p-3 text-center last:border-r-0"
            >
              <div className="font-semibold">{day}</div>
              {day === today && (
                <div className="mt-1 text-xs text-primary">Today</div>
              )}
            </div>
          ))}
        </div>

        {timeSlots.map((time) => {
          const rowType = getRowType(time);
          const isRestRow = rowType === "break" || rowType === "lunch";

          return (
            <div
              className={`flex border-b last:border-b-0 ${
                isRestRow ? "min-h-18" : "min-h-30"
              }`}
              key={time}
            >
              <div className="flex w-28 shrink-0 items-center justify-center border-r bg-muted/30 p-2 text-center text-xs font-medium text-muted-foreground">
                {getRowLabel(time)}
              </div>
              {DAYS.map((day) => {
                const item = periodByDayAndTime.get(`${day}-${time}`);

                return (
                  <div
                    key={`${day}-${time}`}
                    className="min-w-0 flex-1 border-r p-2 last:border-r-0"
                  >
                    {item?.type === "break" || item?.type === "lunch" ? (
                      <button
                        type="button"
                        className="flex h-full w-full items-center justify-center rounded-md border border-dashed bg-muted/30 p-3 transition hover:border-primary/60 hover:bg-muted/40 disabled:cursor-default disabled:hover:border-dashed disabled:hover:bg-muted/30"
                        disabled={!canEdit || !onEditPeriod}
                        onClick={() => onEditPeriod?.(day, item)}
                        title={canEdit ? "Edit break" : undefined}
                      >
                        <div className="text-center">
                          <Clock className="mx-auto mb-2 h-4 w-4 text-muted-foreground" />
                          <div className="text-sm font-medium">
                            {item.title ||
                              (item.type === "lunch"
                                ? "Lunch break"
                                : "Break")}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.startTime} - {item.endTime}
                          </div>
                        </div>
                      </button>
                    ) : item && item.subject && item.teacher ? (
                      <button
                        type="button"
                        className="flex h-full w-full flex-col justify-between gap-3 rounded-md border border-l-4 border-l-primary bg-background p-3 text-left shadow-sm transition hover:border-primary/60 hover:shadow-md disabled:cursor-default disabled:hover:border-l-primary"
                        disabled={!canEdit || !onEditPeriod}
                        onClick={() => onEditPeriod?.(day, item)}
                        title={canEdit ? "Edit lesson" : undefined}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <Badge variant="outline" className="text-[10px]">
                              {item.subject?.code || "SUBJ"}
                            </Badge>
                            {item.class && (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                {item.class.name}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-start gap-2">
                            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <h4 className="line-clamp-2 text-sm font-semibold leading-tight">
                              {item.subject?.name}
                            </h4>
                          </div>
                        </div>

                        <div className="space-y-1 border-t border-dashed pt-2 text-xs text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <UserRound className="h-3.5 w-3.5 shrink-0" />
                            <span
                              className="truncate"
                              title={item.teacher?.name}
                            >
                              {item.teacher?.name}
                            </span>
                          </div>
                          {item.class && (
                            <div className="flex items-center gap-2">
                              <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                              <span>{item.class.name}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="flex h-full w-full items-center justify-center rounded-md border border-dashed bg-muted/20 transition hover:border-primary/60 hover:bg-muted/40 disabled:cursor-default disabled:hover:border-dashed disabled:hover:bg-muted/20"
                        disabled={!canEdit || !onCreatePeriod}
                        onClick={() =>
                          onCreatePeriod?.(
                            day,
                            time,
                            item?.endTime || getDefaultEndTime(time, timeSlots),
                          )
                        }
                        title={canEdit ? "Add lesson" : undefined}
                      >
                        <span className="text-xs font-medium text-muted-foreground">
                          Free period
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TimetableGrid;
