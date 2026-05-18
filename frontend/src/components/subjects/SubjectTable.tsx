import {
  MoreHorizontal,
  Loader2,
  Pencil,
  Trash2,
  BookOpen,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import CustomPagination from "@/components/global/CustomPagination";
import type { subject } from "@/type";

interface Props {
  data: subject[];
  loading: boolean;
  onEdit: (item: subject) => void;
  onDelete: (id: string) => void;
  page: number;
  setPage: (page: number) => void;
  totalPages: number;
}

const COLUMN_COUNT = 5;

const SubjectStatus = ({ active }: { active: boolean }) =>
  active ? (
    <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
      Active
    </Badge>
  ) : (
    <Badge variant="secondary">Archived</Badge>
  );

const TeacherList = ({ teachers }: { teachers?: subject["teacher"] }) => {
  if (!teachers?.length) {
    return <Badge variant="destructive">No teacher</Badge>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {teachers.map((teacher) => (
        <Badge key={teacher._id} variant="outline">
          {teacher.name}
        </Badge>
      ))}
    </div>
  );
};

const SubjectActions = ({
  item,
  onEdit,
  onDelete,
}: {
  item: subject;
  onEdit: (item: subject) => void;
  onDelete: (id: string) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="inline-flex h-8 w-8 items-center justify-center rounded-md p-0 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50">
      <MoreHorizontal className="h-4 w-4" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Actions</DropdownMenuLabel>
      <DropdownMenuItem onClick={() => onEdit(item)}>
        <Pencil className="mr-2 h-4 w-4" /> Edit Details
      </DropdownMenuItem>
      <DropdownMenuItem className="text-red-600" onClick={() => onDelete(item._id)}>
        <Trash2 className="mr-2 h-4 w-4" /> Delete
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

export function SubjectTable({
  data,
  loading,
  onEdit,
  onDelete,
  page,
  setPage,
  totalPages,
}: Props) {
  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>Subject Name</TableHead>
            <TableHead>Teachers</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={COLUMN_COUNT} className="h-24 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              </TableCell>
            </TableRow>
          ) : data.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={COLUMN_COUNT}
                className="h-24 text-center text-muted-foreground"
              >
                No subjects found.
              </TableCell>
            </TableRow>
          ) : (
            data.map((item) => (
              <TableRow key={item._id}>
                <TableCell className="font-mono text-xs">{item.code}</TableCell>
                <TableCell className="font-medium flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                  {item.name}
                </TableCell>
                <TableCell><TeacherList teachers={item.teacher} /></TableCell>
                <TableCell><SubjectStatus active={item.isActive} /></TableCell>
                <TableCell className="text-right">
                  <SubjectActions item={item} onEdit={onEdit} onDelete={onDelete} />
                </TableCell>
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
}
