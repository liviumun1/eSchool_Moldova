import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";

import { getApiErrorMessage } from "@/lib/errors";

import { Button } from "@/components/ui/button";
import type { Class } from "@/type";
import Search from "@/components/global/Search";
import CustomAlert from "@/components/global/CustomAlert";
import ClassTable from "@/components/classes/ClassTable";
import ClassForm from "@/components/classes/ClassForm";
import { useAuth } from "@/hooks/AuthProvider";
import ClassAssignmentsDialog from "@/components/classes/ClassAssignmentsDialog";
import { deleteClass, getClasses } from "@/services/classes";

const PAGE_SIZE = "10";
const DEBOUNCE_MS = 500;

const Classes = () => {
  const { user } = useAuth();
  const canManageClasses = user?.role === "admin";
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<Class | null>(null);
  const [assignmentClass, setAssignmentClass] = useState<Class | null>(null);
  const [isAssignmentsOpen, setIsAssignmentsOpen] = useState(false);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPageNum(1);
    }, DEBOUNCE_MS);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchClasses = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getClasses({
        page: pageNum,
        limit: PAGE_SIZE,
        search: debouncedSearch,
      });

      setClasses(data.classes || []);
      setTotalPages(data.pagination?.pages || 1);
    } catch (error) {
      toast.error("Failed to load classes");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, pageNum]);

  useEffect(() => {
    void fetchClasses();
  }, [fetchClasses]);

  const handleCreate = () => {
    setEditingClass(null);
    setIsFormOpen(true);
  };

  const handleEdit = (cls: Class) => {
    setEditingClass(cls);
    setIsFormOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeleteId(id);
    setIsDeleteOpen(true);
  };

  const handleManageAssignments = (cls: Class) => {
    setAssignmentClass(cls);
    setIsAssignmentsOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteClass(deleteId);
      toast.success("Class deleted successfully");
      void fetchClasses();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete class"));
    } finally {
      setIsDeleteOpen(false);
      setDeleteId(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Classes</h1>
          <p className="text-muted-foreground">
            Manage grades, sections, and teacher assignments.
          </p>
        </div>
        <div className="flex gap-2">
          <Search search={search} setSearch={setSearch} title="Classes" />
          {canManageClasses && (
            <Button onClick={handleCreate}>
              <Plus className="mr-2 h-4 w-4" /> Create Class
            </Button>
          )}
        </div>
      </div>
      <ClassTable
        data={classes}
        loading={loading}
        onEdit={handleEdit}
        onDelete={handleDeleteClick}
        onManageAssignments={handleManageAssignments}
        page={pageNum}
        setPage={setPageNum}
        totalPages={totalPages}
        canManage={canManageClasses}
      />
      {canManageClasses && (
        <ClassForm
          open={isFormOpen}
          onOpenChange={setIsFormOpen}
          initialData={editingClass}
          onSuccess={fetchClasses}
          onCreated={(created) => {
            setAssignmentClass(created);
            setIsAssignmentsOpen(true);
          }}
        />
      )}
      {canManageClasses && (
        <ClassAssignmentsDialog
          open={isAssignmentsOpen}
          onOpenChange={setIsAssignmentsOpen}
          cls={assignmentClass}
        />
      )}
      <CustomAlert
        handleDelete={confirmDelete}
        isOpen={isDeleteOpen}
        setIsOpen={setIsDeleteOpen}
        title="Delete Class"
        description="Are you sure you want to delete this class? This action cannot be undone."
      />
    </div>
  );
};

export default Classes;
