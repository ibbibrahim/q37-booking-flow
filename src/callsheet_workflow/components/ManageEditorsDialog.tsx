import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, UserPlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { callSheetApi } from '../services/mockCallSheetApi';
import { usersApi } from '@/admin/services/usersApi';
import type { UserDto } from '@/admin/types/user';
import type { CallSheetRequest } from '../types/callsheet';

interface ManageEditorsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  callSheet: CallSheetRequest;
  onSaved: () => void;
}

export const ManageEditorsDialog: React.FC<ManageEditorsDialogProps> = ({
  open,
  onOpenChange,
  callSheet,
  onSaved,
}) => {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const creatorId = callSheet.createdByUser?.id ?? Number(callSheet.createdBy);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setError(null);
    setSelectedIds((callSheet.editors ?? []).map((e) => e.id));
    setLoading(true);
    usersApi
      .getUsers({ roles: 'Callsheet', page: 1, pageSize: 200 })
      .then((res) => setUsers(res.items))
      .catch((err) => {
        console.error('Failed to load users:', err);
        setError('Failed to load users. Please try again.');
      })
      .finally(() => setLoading(false));
  }, [open, callSheet.editors]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users
      .filter((u) => u.id !== creatorId)
      .filter(
        (u) =>
          !term ||
          (u.displayName ?? '').toLowerCase().includes(term) ||
          u.username.toLowerCase().includes(term)
      );
  }, [users, search, creatorId]);

  const toggleUser = (userId: number) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await callSheetApi.setEditors(callSheet.id, selectedIds);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      console.error('Failed to save editors:', err);
      setError('Failed to save editors. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <UserPlus className="h-5 w-5 text-primary" />
            Manage Editors
          </DialogTitle>
          <DialogDescription>
            Editors can update the crew and equipment of "{callSheet.title}". Newly added editors are notified by email.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              disabled={loading || saving}
            />
          </div>

          <div className="max-h-72 overflow-y-auto rounded-md border border-border">
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading users...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">No users found</div>
            ) : (
              filteredUsers.map((u) => (
                <label
                  key={u.id}
                  htmlFor={`editor-${u.id}`}
                  className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2 last:border-b-0 hover:bg-muted/50"
                >
                  <Checkbox
                    id={`editor-${u.id}`}
                    checked={selectedIds.includes(u.id)}
                    onCheckedChange={() => toggleUser(u.id)}
                    disabled={saving}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-card-foreground">
                      {u.displayName || u.username}
                    </div>
                    {u.displayName && (
                      <div className="truncate text-xs text-muted-foreground">{u.username}</div>
                    )}
                  </div>
                </label>
              ))
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving || loading}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Save'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
