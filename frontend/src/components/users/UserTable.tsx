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
import {
  MoreHorizontal,
  Pencil,
  Trash2,
  Loader2,
  UserIcon,
} from "lucide-react";
import type { user } from "@/type";
import CustomPagination from "@/components/global/CustomPagination";

interface Props {
  role: string;
  loading: boolean;
  setDeleteId: (id: string) => void;
  setIsDeleteOpen: (open: boolean) => void;
  setEditingUser: (user: user | null) => void;
  setIsFormOpen: (open: boolean) => void;
  users: user[];
  pageNum: number;
  setPageNum: (page: number) => void;
  totalPages: number;
}

const mutedText = "text-muted-foreground italic text-sm";

const getStudentClassName = (studentClass: user["studentClass"]) => {
  if (!studentClass || typeof studentClass === "string") return "";
  return studentClass.name;
};

const SubjectBadges = ({ item }: { item: user }) => {
  const subjects = item.teacherSubject || item.teacherSubjects || [];

  if (!subjects.length) {
    return <span className={mutedText}>Unassigned</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {subjects.map((subject) => (
        <Badge variant="outline" key={subject._id}>
          {subject.name}
        </Badge>
      ))}
    </div>
  );
};

const StudentClassBadge = ({ item }: { item: user }) => {
  const className = getStudentClassName(item.studentClass);

  return className ? (
    <Badge variant="outline">{className}</Badge>
  ) : (
    <span className={mutedText}>Unassigned</span>
  );
};

const PersonBadges = ({
  people,
  emptyLabel,
}: {
  people?: { _id: string; name: string }[];
  emptyLabel: string;
}) => {
  if (!people?.length) {
    return <span className={mutedText}>{emptyLabel}</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {people.map((person) => (
        <Badge variant="outline" key={person._id}>
          {person.name}
        </Badge>
      ))}
    </div>
  );
};

const UserActions = ({
  item,
  onEdit,
  onDelete,
}: {
  item: user;
  onEdit: (item: user) => void;
  onDelete: (id: string) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="inline-flex h-8 w-8 items-center justify-center rounded-md p-0 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50">
      <MoreHorizontal className="h-4 w-4" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuLabel>Actions</DropdownMenuLabel>
      <DropdownMenuItem onClick={() => onEdit(item)}>
        <Pencil className="mr-2 h-4 w-4" /> Edit
      </DropdownMenuItem>
      <DropdownMenuItem className="text-red-600" onClick={() => onDelete(item._id)}>
        <Trash2 className="mr-2 h-4 w-4" /> Delete
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const UserTable = ({
  role,
  loading,
  setDeleteId,
  setIsDeleteOpen,
  setEditingUser,
  setIsFormOpen,
  pageNum,
  setPageNum,
  users,
  totalPages,
}: Props) => {
  const columnCount =
    3 +
    (role === "teacher" ? 1 : 0) +
    (role === "student" ? 2 : 0) +
    (role === "parent" ? 1 : 0);

  const handleEdit = (user: user) => {
    setEditingUser(user);
    setIsFormOpen(true);
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
    setIsDeleteOpen(true);
  };

  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            {role === "teacher" && <TableHead>Subjects</TableHead>}
            {role === "student" && <TableHead>Class</TableHead>}
            {role === "student" && <TableHead>Parents</TableHead>}
            {role === "parent" && <TableHead>Children</TableHead>}
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columnCount} className="h-24 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              </TableCell>
            </TableRow>
          ) : users.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columnCount}
                className="h-24 text-center text-muted-foreground"
              >
                No {role}s found.
              </TableCell>
            </TableRow>
          ) : (
            users.map((user) => (
              <TableRow key={user._id}>
                <TableCell className="font-medium flex items-center gap-2">
                  <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center">
                    <UserIcon className="h-4 w-4 text-slate-500" />
                  </div>
                  {user.name}
                </TableCell>
                <TableCell>{user.email}</TableCell>
                {role === "teacher" && (
                  <TableCell>
                    <SubjectBadges item={user} />
                  </TableCell>
                )}
                {role === "student" && (
                  <TableCell>
                    <StudentClassBadge item={user} />
                  </TableCell>
                )}
                {role === "student" && (
                  <TableCell>
                    <PersonBadges people={user.parents} emptyLabel="No parent" />
                  </TableCell>
                )}
                {role === "parent" && (
                  <TableCell>
                    <PersonBadges people={user.children} emptyLabel="No children" />
                  </TableCell>
                )}
                <TableCell className="text-right">
                  <UserActions
                    item={user}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                  />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {users.length > 10 && (
        <CustomPagination
          loading={loading}
          page={pageNum}
          setPage={setPageNum}
          totalPages={totalPages}
        />
      )}
    </div>
  );
};

export default UserTable;
