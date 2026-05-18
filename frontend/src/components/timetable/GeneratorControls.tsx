import { useState, useEffect, useMemo } from "react";
import { CalendarDays, Save, Sparkles, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import type { academicYear, Class } from "@/type";
import { useAuth } from "@/hooks/AuthProvider";

export interface GenSettings {
  startTime: string;
  endTime: string;
  periods: number;
  lessonDuration: number;
  shortBreakDuration: number;
  lunchBreakDuration: number;
  lunchAfterPeriod: number;
}

interface Props {
  onGenerate: (
    classId: string,
    yearId: string,
    settings: GenSettings
  ) => Promise<void>;
  onClassChange: (classId: string) => void;
  isGenerating: boolean;
  selectedClass: string;
  setSelectedClass: (classId: string) => void;
}
const GeneratorControls = ({
  onGenerate,
  onClassChange,
  isGenerating,
  selectedClass,
  setSelectedClass,
}: Props) => {
  const { user } = useAuth();
  const hideGenerate = user?.role !== "admin";
  const [classes, setClasses] = useState<Class[]>([]);
  const [years, setYears] = useState<academicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [loadingData, setLoadingData] = useState(false);
  // Time Settings
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("14:00");
  const [periods, setPeriods] = useState("5");
  const [lessonDuration, setLessonDuration] = useState("45");
  const [shortBreakDuration, setShortBreakDuration] = useState("10");
  const [lunchBreakDuration, setLunchBreakDuration] = useState("30");
  const [lunchAfterPeriod, setLunchAfterPeriod] = useState("4");
  const [savingStructure, setSavingStructure] = useState(false);
  const [structureDirty, setStructureDirty] = useState(false);
  const selectedYearData = useMemo(
    () => years.find((year) => year._id === selectedYear),
    [selectedYear, years],
  );

  const updateStructureField = (
    setter: (value: string) => void,
    value: string,
  ) => {
    setter(value);
    setStructureDirty(true);
  };

  const applyYearStructure = (year?: academicYear) => {
    const structure = year?.timetableStructure;
    setStartTime(structure?.startTime || "08:00");
    setEndTime(structure?.endTime || "14:00");
    setPeriods(String(structure?.periods || 5));
    setLessonDuration(String(structure?.lessonDuration || 45));
    setShortBreakDuration(String(structure?.shortBreakDuration || 10));
    setLunchBreakDuration(String(structure?.lunchBreakDuration || 30));
    setLunchAfterPeriod(String(structure?.lunchAfterPeriod || 4));
    setStructureDirty(false);
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoadingData(true);
      try {
        const [clsRes, yearRes] = await Promise.all([
          api.get("/classes"),
          api.get("/academic-years"), // Get all years so we can see history if needed
        ]);
        setClasses(clsRes.data.classes);
        setYears(yearRes.data.years);

        // Auto-select current year
        const current = Array.isArray(yearRes.data.years)
          ? yearRes.data.years.find((y: academicYear) => y.isCurrent)
          : undefined;

        if (current?._id) {
          setSelectedYear(current._id);
          applyYearStructure(current);
        }
      } catch {
        toast.error("Failed to load selection data");
      } finally {
        setLoadingData(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    if (selectedYearData) applyYearStructure(selectedYearData);
  }, [selectedYearData?._id]);

  const handleGenerateClick = () => {
    if (!selectedClass || !selectedYear) {
      toast.error("Please select both a Class and Academic Year");
      return;
    }
    if (structureDirty) {
      toast.error("Save the school structure before generating");
      return;
    }
    onGenerate(selectedClass, selectedYear, {
      startTime,
      endTime,
      periods: parseInt(periods, 10) || 5,
      lessonDuration: parseInt(lessonDuration, 10) || 45,
      shortBreakDuration: parseInt(shortBreakDuration, 10) || 10,
      lunchBreakDuration: parseInt(lunchBreakDuration, 10) || 30,
      lunchAfterPeriod: parseInt(lunchAfterPeriod, 10) || 4,
    });
  };

  const handleClassSelect = (val: string) => {
    setSelectedClass(val);
    onClassChange(val);
  };

  const handleSaveStructure = async () => {
    if (!selectedYear) {
      toast.error("Select an academic year first");
      return;
    }

    try {
      setSavingStructure(true);
      const payload = {
        timetableStructure: {
          startTime,
          endTime,
          periods: parseInt(periods, 10) || 5,
          lessonDuration: parseInt(lessonDuration, 10) || 45,
          shortBreakDuration: parseInt(shortBreakDuration, 10) || 10,
          lunchBreakDuration: parseInt(lunchBreakDuration, 10) || 30,
          lunchAfterPeriod: parseInt(lunchAfterPeriod, 10) || 4,
        },
      };
      const { data } = await api.patch(
        `/academic-years/update/${selectedYear}`,
        payload,
      );

      setYears((current) =>
        current.map((year) => (year._id === data._id ? data : year)),
      );
      setStructureDirty(false);
      toast.success("School timetable structure saved");
    } catch {
      toast.error("Failed to save school structure");
    } finally {
      setSavingStructure(false);
    }
  };

  const formatDate = (value?: Date | string) =>
    value ? new Date(value).toLocaleDateString() : "-";

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>
              {hideGenerate ? "View Timetable" : "Timetable Controls"}
            </CardTitle>
            <CardDescription>
              {hideGenerate
                ? "Select a class to view its schedule"
                : "Manage the school structure and generate schedules"}
            </CardDescription>
          </div>
          {isGenerating && (
            <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 px-3 py-1 rounded-full animate-pulse">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI is thinking...</span>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Academic Year</Label>
            <Select
              value={selectedYear}
              onValueChange={setSelectedYear}
              disabled={loadingData}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Year" />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y._id} value={y._id}>
                    {y.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <Select
              value={selectedClass}
              onValueChange={handleClassSelect}
              disabled={loadingData}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Class" />
              </SelectTrigger>
              <SelectContent>
                {classes.length === 0 ? (
                  <div className="px-2 py-3 text-sm text-muted-foreground">
                    No classes available
                  </div>
                ) : (
                  classes.map((c) => (
                    <SelectItem key={c._id} value={c._id}>
                      {c.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
        {!hideGenerate && (
          <>
            <div className="flex items-center gap-2 border-t pt-4 text-sm font-medium">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              School day structure
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) =>
                    updateStructureField(setStartTime, e.target.value)
                  }
                  disabled={isGenerating}
                />
              </div>
              <div className="space-y-2">
                <Label>End Time</Label>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) =>
                    updateStructureField(setEndTime, e.target.value)
                  }
                  disabled={isGenerating}
                />
              </div>
              <div className="space-y-2">
                <Label>Periods / Day</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={periods}
                  onChange={(e) =>
                    updateStructureField(setPeriods, e.target.value)
                  }
                  disabled={isGenerating}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Lesson Minutes</Label>
                <Input
                  type="number"
                  min={20}
                  max={90}
                  value={lessonDuration}
                  onChange={(e) =>
                    updateStructureField(setLessonDuration, e.target.value)
                  }
                  disabled={isGenerating}
                />
              </div>
              <div className="space-y-2">
                <Label>Short Break</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={shortBreakDuration}
                  onChange={(e) =>
                    updateStructureField(
                      setShortBreakDuration,
                      e.target.value,
                    )
                  }
                  disabled={isGenerating}
                />
              </div>
              <div className="space-y-2">
                <Label>Lunch Break</Label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={lunchBreakDuration}
                  onChange={(e) =>
                    updateStructureField(
                      setLunchBreakDuration,
                      e.target.value,
                    )
                  }
                  disabled={isGenerating}
                />
              </div>
              <div className="space-y-2">
                <Label>Lunch After</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={lunchAfterPeriod}
                  onChange={(e) =>
                    updateStructureField(setLunchAfterPeriod, e.target.value)
                  }
                  disabled={isGenerating}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/20 p-3">
              <div className="text-sm text-muted-foreground">
                {selectedYearData?.terms?.length ? (
                  <>
                    {selectedYearData.terms.map((term) => (
                      <span key={term.name} className="mr-4 inline-block">
                        {term.name}: {formatDate(term.startDate)} -{" "}
                        {formatDate(term.endDate)}
                      </span>
                    ))}
                  </>
                ) : (
                  "Semesters are not configured for this year yet."
                )}
                {selectedYearData?.holidays?.length ? (
                  <div className="mt-1">
                    {selectedYearData.holidays.map((holiday) => (
                      <span key={holiday.name} className="mr-4 inline-block">
                        {holiday.name}: {formatDate(holiday.startDate)} -{" "}
                        {formatDate(holiday.endDate)}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <Button
                type="button"
                variant={structureDirty ? "default" : "outline"}
                onClick={handleSaveStructure}
                disabled={savingStructure || isGenerating || !selectedYear}
              >
                {savingStructure ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save structure
              </Button>
            </div>

            <Button
              className="w-full mt-2"
              onClick={handleGenerateClick}
              disabled={isGenerating || !selectedClass || !selectedYear}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Optimizing
                  Schedule...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" /> Generate with AI
                </>
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default GeneratorControls;
