import {
  Users,
  BookOpen,
  Clock,
  GraduationCap,
  CalendarDays,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { UserRole, dashboardStats } from "@/type";

interface StatsProps {
  role: UserRole;
  data: dashboardStats;
}

type StatCardConfig = {
  title: string;
  value: string | number;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClassName?: string;
  compact?: boolean;
};

const StatCard = ({
  title,
  value,
  hint,
  icon: Icon,
  iconClassName = "text-muted-foreground",
  compact,
}: StatCardConfig) => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className={`h-4 w-4 ${iconClassName}`} />
    </CardHeader>
    <CardContent>
      <div className={compact ? "text-xl font-bold truncate" : "text-2xl font-bold"}>
        {value}
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </CardContent>
  </Card>
);

const getCardsForRole = (role: UserRole, data: dashboardStats) => {
  const attendanceValue = data.attendanceEnabled
    ? `${data.avgAttendance ?? data.myAttendance ?? 0}%`
    : "N/A";

  const cardsByRole: Record<string, StatCardConfig[]> = {
    admin: [
      {
        title: "Total Students",
        value: data.totalStudents || 0,
        hint: "Enrolled learners",
        icon: Users,
      },
      {
        title: "Total Teachers",
        value: data.totalTeachers || 0,
        hint: "Active staff",
        icon: GraduationCap,
      },
      {
        title: "Avg Attendance",
        value: attendanceValue,
        hint: data.attendanceEnabled ? "Today's metrics" : "Not tracked yet",
        icon: Clock,
      },
      {
        title: "Active Exams",
        value: data.activeExams || 0,
        hint: "Currently ongoing",
        icon: BookOpen,
      },
    ],
    teacher: [
      {
        title: "My Classes",
        value: data.myClassesCount || 0,
        hint: "Assigned sections",
        icon: Users,
      },
      {
        title: "Pending Grading",
        value: data.pendingGrading || 0,
        hint: "Submissions to review",
        icon: AlertCircle,
        iconClassName: "text-orange-500",
      },
      {
        title: "Next Class",
        value: data.nextClass || "No classes",
        hint: data.nextClassTime || "Enjoy your day!",
        icon: Clock,
        compact: true,
      },
    ],
  };

  return (
    cardsByRole[role] || [
      {
        title: "Attendance",
        value: attendanceValue,
        hint: data.attendanceEnabled ? "This semester" : "Not tracked yet",
        icon: Clock,
      },
      {
        title: "Assignments",
        value: data.pendingAssignments || 0,
        hint: "Due this week",
        icon: BookOpen,
      },
      {
        title: "Next Exam",
        value: data.nextExam || "None",
        hint: data.nextExamDate || "Keep studying!",
        icon: CalendarDays,
        compact: true,
      },
    ]
  );
};

export function DashboardStats({ role, data }: StatsProps) {
  return (
    <>
      {getCardsForRole(role, data).map((card) => (
        <StatCard key={card.title} {...card} />
      ))}
    </>
  );
}
