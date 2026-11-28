import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { PageHeader, Card } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TableActionsCell,
  TableActionsHead,
  TableDeleteButton,
  TableEditButton,
  TableRowActions,
} from "@/components/ui/table-actions";
import {
  ASSIGNABLE_ROUTE_PERMISSIONS,
  ROLE_LABEL_FA,
  ROUTE_PERMISSION_LABELS,
  createDashboardUser,
  deleteDashboardUser,
  fetchDashboardUsers,
  updateDashboardUser,
  type Role,
  type RoutePermission,
} from "@/modules/auth";

type UserRow = {
  id: number;
  username: string;
  role: Role;
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
  isActive: boolean;
};

type FormState = {
  username: string;
  password: string;
  role: Role;
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
  isActive: boolean;
};

const emptyForm = (): FormState => ({
  username: "",
  password: "",
  role: "expert",
  routePermissions: [],
  writePermissions: [],
  isActive: true,
});

export function UserManagementPage() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardUsers();
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load users"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setDialogOpen(true);
  }

  function openEdit(row: UserRow) {
    setEditing(row);
    setForm({
      username: row.username,
      password: "",
      role: row.role,
      routePermissions: [...row.routePermissions],
      writePermissions: [...row.writePermissions],
      isActive: row.isActive,
    });
    setDialogOpen(true);
  }

  function toggleRoute(permission: RoutePermission, checked: boolean) {
    setForm((prev) => {
      const routePermissions = checked
        ? [...new Set([...prev.routePermissions, permission])]
        : prev.routePermissions.filter((p) => p !== permission);
      const writePermissions = prev.writePermissions.filter((p) =>
        routePermissions.includes(p),
      );
      return { ...prev, routePermissions, writePermissions };
    });
  }

  function toggleWrite(permission: RoutePermission, checked: boolean) {
    setForm((prev) => {
      const writePermissions = checked
        ? [...new Set([...prev.writePermissions, permission])]
        : prev.writePermissions.filter((p) => p !== permission);
      return { ...prev, writePermissions };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      if (editing) {
        await updateDashboardUser({
          data: {
            id: editing.id,
            role: form.role,
            routePermissions: form.role === "super_admin" ? [] : form.routePermissions,
            writePermissions: form.role === "super_admin" ? [] : form.writePermissions,
            isActive: form.isActive,
            ...(form.password ? { password: form.password } : {}),
          },
        });
        setSuccess("User updated.");
      } else {
        if (!form.password || form.password.length < 6) {
          throw new Error("Password must be at least 6 characters.");
        }
        await createDashboardUser({
          data: {
            username: form.username.trim(),
            password: form.password,
            role: form.role,
            routePermissions: form.role === "super_admin" ? [] : form.routePermissions,
            writePermissions: form.role === "super_admin" ? [] : form.writePermissions,
          },
        });
        setSuccess("User created.");
      }
      setDialogOpen(false);
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to save user"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(row: UserRow) {
    if (!window.confirm(`Delete user "${row.username}"?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await deleteDashboardUser({ data: { id: row.id } });
      setSuccess("User deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete user"));
    }
  }

  const showPermissions = form.role !== "super_admin";

  return (
    <div dir="ltr" className="text-left">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <PageHeader
          title="User Management"
          subtitle="Create users and set section access and edit permissions"
        />
        <Button onClick={openCreate}>
          <Plus className="mr-1 h-4 w-4" />
          New user
        </Button>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-3 py-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="mb-3 border-emerald-500/40 bg-emerald-500/10 py-2 text-emerald-600 dark:text-emerald-400">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <Card>
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-left">Username</TableHead>
                <TableHead className="text-left">Role</TableHead>
                <TableHead className="text-left">Permissions</TableHead>
                <TableHead className="text-left">Status</TableHead>
                <TableActionsHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.username}</TableCell>
                  <TableCell>{ROLE_LABEL_FA[row.role]}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {row.role === "super_admin" ? (
                        <Badge>All sections</Badge>
                      ) : (
                        row.routePermissions.map((p) => (
                          <Badge key={p} variant="secondary">
                            {ROUTE_PERMISSION_LABELS[p]}
                            {row.writePermissions.includes(p) ? " ✎" : " 👁"}
                          </Badge>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.isActive ? "default" : "outline"}>
                      {row.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableActionsCell>
                    <TableRowActions>
                      <TableEditButton onClick={() => openEdit(row)} />
                      <TableDeleteButton onClick={() => void handleDelete(row)} />
                    </TableRowActions>
                  </TableActionsCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="ltr" className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit user" : "New user"}</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {!editing && (
                <div>
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    dir="ltr"
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    required
                    minLength={3}
                  />
                </div>
              )}

              <div>
                <Label htmlFor="password">
                  {editing ? "New password (optional)" : "Password"}
                </Label>
                <Input
                  id="password"
                  dir="ltr"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  required={!editing}
                  minLength={editing ? undefined : 6}
                />
              </div>

              <div>
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(value) =>
                    setForm((f) => ({ ...f, role: value as Role }))
                  }
                >
                  <SelectTrigger dir="ltr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir="ltr">
                    <SelectItem value="super_admin">{ROLE_LABEL_FA.super_admin}</SelectItem>
                    <SelectItem value="admin">{ROLE_LABEL_FA.admin}</SelectItem>
                    <SelectItem value="expert">{ROLE_LABEL_FA.expert}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {editing && (
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label htmlFor="isActive">Active account</Label>
                  <Switch
                    id="isActive"
                    checked={form.isActive}
                    onCheckedChange={(checked) =>
                      setForm((f) => ({ ...f, isActive: checked }))
                    }
                  />
                </div>
              )}

              {showPermissions && (
                <div className="space-y-3 rounded-lg border p-3">
                  <p className="text-sm font-medium">Section access</p>
                  {ASSIGNABLE_ROUTE_PERMISSIONS.map((permission) => {
                    const hasRoute = form.routePermissions.includes(permission);
                    const hasWrite = form.writePermissions.includes(permission);
                    return (
                      <div
                        key={permission}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`route-${permission}`}
                            checked={hasRoute}
                            onCheckedChange={(checked) =>
                              toggleRoute(permission, checked === true)
                            }
                          />
                          <Label htmlFor={`route-${permission}`} className="cursor-pointer">
                            {ROUTE_PERMISSION_LABELS[permission]}
                          </Label>
                        </div>
                        {hasRoute && (
                          <div className="flex items-center gap-2 text-xs">
                            <Switch
                              id={`write-${permission}`}
                              checked={hasWrite}
                              onCheckedChange={(checked) =>
                                toggleWrite(permission, checked)
                              }
                            />
                            <Label htmlFor={`write-${permission}`} className="cursor-pointer">
                              Edit / delete / add
                            </Label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {form.role === "super_admin" && (
                <p className="text-xs text-muted-foreground">
                  Super admin has access to all sections and edit actions.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
