import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";

import { getApiErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import Search from "@/components/global/Search";
import CustomAlert from "@/components/global/CustomAlert";
import type { subject } from "@/type";
import { SubjectTable } from "@/components/subjects/SubjectTable";
import { SubjectForm } from "@/components/subjects/SubjectForm";
import { deleteSubject, getSubjects } from "@/services/subjects";

const PAGE_SIZE = "10";
const DEBOUNCE_MS = 500;

export const Subjects = () => {
  const [subjects, setSubjects] = useState<subject[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<subject | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPageNum(1);
    }, DEBOUNCE_MS);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchSubjects = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getSubjects({
        page: pageNum,
        limit: PAGE_SIZE,
        search: debouncedSearch,
      });

      setSubjects(data.subjects || []);
      setTotalPages(data.pagination?.pages || 1);
    } catch (error) {
      toast.error("Failed to load subjects");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, pageNum]);

  useEffect(() => {
    void fetchSubjects();
  }, [fetchSubjects]);

  const handleCreate = () => {
    setEditingSubject(null);
    setIsFormOpen(true);
  };

  const handleEdit = (item: subject) => {
    setEditingSubject(item);
    setIsFormOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeleteId(id);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteSubject(deleteId);
      toast.success("Subject deleted successfully");
      void fetchSubjects();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete subject"));
    } finally {
      setIsDeleteOpen(false);
      setDeleteId(null);
    }
  };
  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Subjects</h1>
          <p className="text-muted-foreground">
            Manage curriculum subjects and codes.
          </p>
        </div>
        <div className="flex gap-3">
          <Search search={search} setSearch={setSearch} title="Subject" />
          <Button onClick={handleCreate}>
            <Plus className="mr-2 h-4 w-4" /> Create Subject
          </Button>
        </div>
      </div>
      <SubjectTable
        data={subjects}
        loading={loading}
        onEdit={handleEdit}
        onDelete={handleDeleteClick}
        page={pageNum}
        setPage={setPageNum}
        totalPages={totalPages}
      />
      <SubjectForm
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        initialData={editingSubject}
        onSuccess={fetchSubjects}
      />
      <CustomAlert
        handleDelete={confirmDelete}
        isOpen={isDeleteOpen}
        setIsOpen={setIsDeleteOpen}
        title="Delete Subject"
        description="Are you sure you want to delete this subject? This action cannot be undone."
      />
    </div>
  );
};
