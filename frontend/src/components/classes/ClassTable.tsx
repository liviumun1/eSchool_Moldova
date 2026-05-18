import {
  MoreHorizontal,
  Loader2,
  Pencil,
  Trash2,
  Users,
  UserRoundCheck,
} from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Class } from "@/type";
import CustomPagination from "@/components/global/CustomPagination";

interface Props {
  data: Class[];
  loading: boolean;
  onEdit: (cls: Class) => void;
  onDelete: (id: string) => void;
  onManageAssignments?: (cls: Class) => void;
  page: number;
  setPage: (page: number) => void;
  totalPages: number;
  canManage?: boolean;
}

const getColumnCount = (canManage: boolean) => (canManage ? 5 : 4);

const TeacherCell = ({ cls }: { cls: Class }) =>
  cls.classTeacher ? (
    <span className="flex items-center gap-2">{cls.classTeacher.name}</span>
  ) : (
    <span className="text-muted-foreground italic">Unassigned</span>
  );

const EnrollmentCell = ({ cls }: { cls: Class }) => (
  <div className="flex items-center gap-1">
    <Users className="h-4 w-4 text-muted-foreground" />
    {cls.studentsCount ?? cls.students?.length ?? 0} / {cls.capacity}
  </div>
);

const ClassActions = ({
  cls,
  onEdit,
  onDelete,
  onManageAssignments,
}: {
  cls: Class;
  onEdit: (cls: Class) => void;
  onDelete: (id: string) => void;
  onManageAssignments?: (cls: Class) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="inline-flex h-8 w-8 items-center justify-center rounded-md p-0 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50">
      <MoreHorizontal className="h-4 w-4" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Actions</DropdownMenuLabel>
      <DropdownMenuItem onClick={() => onEdit(cls)}>
        <Pencil className="mr-2 h-4 w-4" /> Edit Details
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onManageAssignments?.(cls)}>
        <UserRoundCheck className="mr-2 h-4 w-4" />
        Teacher Assignments
      </DropdownMenuItem>
      <DropdownMenuItem
        className="text-red-400 dark:hover:text-red-600 hover:text-red-600"
        onClick={() => onDelete(cls._id)}
      >
        <Trash2 className="mr-2 size-4 text-red-400 dark:hover:text-red-600 hover:text-red-600" />
        Delete Class
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const ClassTable = ({
  data,
  loading,
  onEdit,
  onDelete,
  onManageAssignments,
  page,
  setPage,
  totalPages,
  canManage = false,
}: Props) => {
  const columnCount = getColumnCount(canManage);

  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Class</TableHead>
            <TableHead>Academic Year</TableHead>
            <TableHead>Class Teacher</TableHead>
            <TableHead>Students</TableHead>
            {canManage && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columnCount} className="h-24 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              </TableCell>
            </TableRow>
          ) : data.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columnCount}
                className="h-24 text-center text-muted-foreground"
              >
                No classes found. Add one to get started.
              </TableCell>
            </TableRow>
          ) : (
            data.map((cls) => (
              <TableRow key={cls._id}>
                <TableCell className="font-medium">{cls.name}</TableCell>
                <TableCell>{cls.academicYear?.name || "N/A"}</TableCell>
                <TableCell><TeacherCell cls={cls} /></TableCell>
                <TableCell><EnrollmentCell cls={cls} /></TableCell>
                {canManage && (
                  <TableCell className="text-right">
                    <ClassActions
                      cls={cls}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onManageAssignments={onManageAssignments}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {data.length > 10 && (
        <CustomPagination
          loading={loading}
          page={page}
          setPage={setPage}
          totalPages={totalPages}
        />
      )}
    </div>
  );
};

export default ClassTable;
