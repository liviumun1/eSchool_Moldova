import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/AuthProvider";
import { getApiErrorMessage } from "@/lib/errors";
import { useNavigate } from "react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, FileText, CheckCircle2 } from "lucide-react";

import { DashboardStats } from "@/components/dashboard/dashboard-stats";
import type { dashboardStats, UserRole } from "@/type";
import { getDashboardStats } from "@/services/dashboard";

const dashboardActions = {
  admin: { label: "Manage Students", path: "/users/students" },
  teacher: { label: "Create Exam", path: "/lms/exams" },
} as const;

const quickLinks = [
  { label: "View Timetable", path: "/timetable", icon: Calendar },
  { label: "Study Materials", path: "/lms/materials", icon: FileText },
  {
    label: "Academic Settings",
    path: "/settings/academic-years",
    icon: Calendar,
    roles: ["admin"],
  },
];

const DEFAULT_ROLE: UserRole = "student";

const DashboardSkeleton = () => (
  <div className="p-8 space-y-6">
    <div className="flex items-center justify-between">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-10 w-32" />
    </div>
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((item) => (
        <Skeleton key={item} className="h-32" />
      ))}
    </div>
    <div className="grid gap-4 md:grid-cols-7">
      <Skeleton className="col-span-4 h-100" />
      <Skeleton className="col-span-3 h-100" />
    </div>
  </div>
);

const RecentActivity = ({ items = [] }: { items?: string[] }) => (
  <Card>
    <CardHeader>
      <div>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>Latest updates from the school system.</CardDescription>
      </div>
    </CardHeader>
    <CardContent>
      <div className="space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          items.map((activity, index) => (
            <div
              key={`${activity}-${index}`}
              className="flex items-start border-b pb-4 last:border-0 last:pb-0"
            >
              <CheckCircle2 className="mr-2 mt-1 h-4 w-4 text-blue-500" />
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">{activity}</p>
                <p className="text-xs text-muted-foreground">Just now</p>
              </div>
            </div>
          ))
        )}
      </div>
    </CardContent>
  </Card>
);

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statsData, setStatsData] = useState<dashboardStats>({});
  const action =
    user?.role === "admin" || user?.role === "teacher"
      ? dashboardActions[user.role]
      : null;

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        setErrorMessage("");
        setStatsData(await getDashboardStats());
      } catch (error) {
        setErrorMessage(getApiErrorMessage(error, "Failed to load dashboard"));
      } finally {
        setLoading(false);
      }
    };

    if (user) fetchDashboardData();
  }, [user]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="flex-1 space-y-6 p-8 pt-6">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground">
            Welcome back, {user?.name}! Here is your daily academic overview.
          </p>
          {errorMessage && (
            <p className="mt-2 text-sm text-destructive">{errorMessage}</p>
          )}
        </div>
        <div className="flex items-center space-x-2">
          {action && (
            <Button onClick={() => navigate(action.path)}>{action.label}</Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <DashboardStats role={user?.role || DEFAULT_ROLE} data={statsData} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <div className="col-span-4 space-y-4">
          {user?.role === "admin" && (
            <RecentActivity items={statsData.recentActivity} />
          )}
        </div>

        <div className="col-span-3 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Quick Links</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {quickLinks
                .filter((item) => !item.roles || item.roles.includes(user?.role || DEFAULT_ROLE))
                .map((item) => (
                <Button
                  key={item.path}
                  variant="outline"
                  className="justify-start"
                  onClick={() => navigate(item.path)}
                >
                  <item.icon className="mr-2 h-4 w-4" /> {item.label}
                </Button>
                ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
