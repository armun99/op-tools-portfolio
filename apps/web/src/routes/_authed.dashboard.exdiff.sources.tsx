import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { PermissionGate, WritePermissionGate } from "./_authed";
import {
  EXDIFF_PRICE_SOURCES,
  EXDIFF_PRICE_SOURCE_LABELS,
  createExdiffSource,
  deleteExdiffSource,
  fetchExdiffSources,
  updateExdiffSource,
  type ExdiffSourceRow,
} from "@/modules/exdiff";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { EditSourceDialog } from "@/modules/exdiff/components/EditSourceDialog";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

type SourceSortKey = "code-asc" | "code-desc" | "title-asc" | "source-asc";

function symbolLetter(code: string): string {
  const ch = code.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(ch) ? ch : "#";
}

export const Route = createFileRoute("/_authed/dashboard/exdiff/sources")({
  head: () => ({ meta: [{ title: "ExDiff — Sources" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_exdiff_watcher">
      <SourcesPage />
    </PermissionGate>
  );
}

function SourcesPage() {
  const [rows, setRows] = useState<ExdiffSourceRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [letterFilter, setLetterFilter] = useState<string>("ALL");
  const [sortKey, setSortKey] = useState<SourceSortKey>("code-asc");
  const [newId, setNewId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newPriceSource, setNewPriceSource] = useState<string>(EXDIFF_PRICE_SOURCES[0]);
  const [newExchangeCode, setNewExchangeCode] = useState("");
  const [newThreshold, setNewThreshold] = useState("");
  const [newSourcesThreshold, setNewSourcesThreshold] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<ExdiffSourceRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchExdiffSources({ data: {} });
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load sources"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) set.add(symbolLetter(row.code));
    return set;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let next = rows;

    if (letterFilter !== "ALL") {
      next = next.filter((row) => symbolLetter(row.code) === letterFilter);
    }

    if (q) {
      next = next.filter(
        (row) =>
          row.code.toLowerCase().includes(q) ||
          row.title.toLowerCase().includes(q) ||
          row.id.toLowerCase().includes(q) ||
          row.price_source.toLowerCase().includes(q),
      );
    }

    const sorted = [...next];
    sorted.sort((a, b) => {
      switch (sortKey) {
        case "code-desc":
          return b.code.localeCompare(a.code, undefined, { sensitivity: "base" });
        case "title-asc":
          return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        case "source-asc": {
          const bySource = a.price_source.localeCompare(b.price_source, undefined, {
            sensitivity: "base",
          });
          return bySource !== 0
            ? bySource
            : a.code.localeCompare(b.code, undefined, { sensitivity: "base" });
        }
        case "code-asc":
        default:
          return a.code.localeCompare(b.code, undefined, { sensitivity: "base" });
      }
    });
    return sorted;
  }, [rows, searchQuery, letterFilter, sortKey]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await createExdiffSource({
        data: {
          id: newId.trim(),
          title: newTitle.trim(),
          code: newCode.trim().toUpperCase(),
          price_source: newPriceSource as (typeof EXDIFF_PRICE_SOURCES)[number],
          exchange_code: newExchangeCode.trim() || null,
          threshold: newThreshold ? Number(newThreshold) : null,
          sources_threshold: newSourcesThreshold ? Number(newSourcesThreshold) : null,
        },
      });
      setNewId("");
      setNewTitle("");
      setNewCode("");
      setNewExchangeCode("");
      setNewThreshold("");
      setNewSourcesThreshold("");
      setSuccess("Source added successfully.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add source"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate(
    code: string,
    input: {
      id: string;
      title: string;
      price_source: string;
      exchange_code: string;
      threshold: string;
      sources_threshold: string;
    },
  ) {
    setError(null);
    setSuccess(null);
    try {
      await updateExdiffSource({
        data: {
          code,
          id: input.id,
          title: input.title,
          price_source: input.price_source as (typeof EXDIFF_PRICE_SOURCES)[number],
          exchange_code: input.exchange_code || null,
          threshold: input.threshold ? Number(input.threshold) : null,
          sources_threshold: input.sources_threshold
            ? Number(input.sources_threshold)
            : null,
        },
      });
      setSuccess("Source updated.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to update source"));
      throw e;
    }
  }

  async function handleDelete(code: string) {
    if (!window.confirm(`Delete ${code}?`)) return;
    setDeletingCode(code);
    setError(null);
    setSuccess(null);
    try {
      await deleteExdiffSource({ data: { code } });
      setSuccess("Source deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete"));
    } finally {
      setDeletingCode(null);
    }
  }

  return (
    <div dir="ltr" className="text-left">
      <PageHeader
        title="Sources"
        subtitle="Manage price sources — exdiffWatcher database"
      />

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

      <WritePermissionGate permission="route_exdiff_watcher">
        <AddItemPanel
          title="Add new source"
          submitting={submitting}
          onSubmit={handleAdd}
          contentClassName="sm:max-w-lg"
        >
          <Input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            placeholder="Symbol (BTC)"
            dir="ltr"
            className="w-full"
            required
          />
          <Input
            value={newId}
            onChange={(e) => setNewId(e.target.value)}
            placeholder="ID"
            dir="ltr"
            className="w-full"
            required
          />
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Title"
            className="w-full"
            required
          />
          <Select value={newPriceSource} onValueChange={setNewPriceSource}>
            <SelectTrigger dir="ltr" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="ltr">
              {EXDIFF_PRICE_SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {EXDIFF_PRICE_SOURCE_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={newExchangeCode}
            onChange={(e) => setNewExchangeCode(e.target.value)}
            placeholder="exchange_code"
            dir="ltr"
            className="w-full"
          />
          <Input
            value={newThreshold}
            onChange={(e) => setNewThreshold(e.target.value)}
            placeholder="internal variation %"
            dir="ltr"
            type="number"
            step="0.01"
            className="w-full"
          />
          <Input
            value={newSourcesThreshold}
            onChange={(e) => setNewSourcesThreshold(e.target.value)}
            placeholder="external variation %"
            dir="ltr"
            type="number"
            step="0.01"
            className="w-full"
          />
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="space-y-3 p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search…"
              className="h-8 w-48"
            />
            <Select
              value={sortKey}
              onValueChange={(v) => setSortKey(v as SourceSortKey)}
            >
              <SelectTrigger className="h-8 w-[10.5rem]" dir="ltr">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent dir="ltr">
                <SelectItem value="code-asc">Symbol A → Z</SelectItem>
                <SelectItem value="code-desc">Symbol Z → A</SelectItem>
                <SelectItem value="title-asc">Title A → Z</SelectItem>
                <SelectItem value="source-asc">Source A → Z</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={() => void load()}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
            <span className="text-xs text-muted-foreground">
              {filteredRows.length}
              {letterFilter !== "ALL" || searchQuery.trim()
                ? ` of ${rows.length}`
                : ""}{" "}
              items
              {letterFilter !== "ALL" ? ` · ${letterFilter}` : ""}
            </span>
          </div>

          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Filter by first letter"
          >
            <LetterChip
              label="All"
              active={letterFilter === "ALL"}
              onClick={() => setLetterFilter("ALL")}
            />
            {LETTERS.map((letter) => {
              const hasItems = availableLetters.has(letter);
              return (
                <LetterChip
                  key={letter}
                  label={letter}
                  active={letterFilter === letter}
                  disabled={!hasItems}
                  onClick={() => setLetterFilter(letter)}
                />
              );
            })}
            <LetterChip
              label="#"
              active={letterFilter === "#"}
              disabled={!availableLetters.has("#")}
              onClick={() => setLetterFilter("#")}
            />
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredRows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {rows.length === 0 ? "No sources yet." : "No results found."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Symbol</TableHead>
                  <TableHead className="text-left">ID</TableHead>
                  <TableHead className="text-left">Title</TableHead>
                  <TableHead className="text-left">Source</TableHead>
                  <TableHead className="text-left">exchange_code</TableHead>
                  <TableHead className="text-left">internal variation</TableHead>
                  <TableHead className="text-left">external variation</TableHead>
                  <TableActionsHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.code}>
                    <TableCell className="font-medium">{row.code}</TableCell>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      {row.id}
                    </TableCell>
                    <TableCell>{row.title}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {EXDIFF_PRICE_SOURCE_LABELS[
                          row.price_source as keyof typeof EXDIFF_PRICE_SOURCE_LABELS
                        ] ?? row.price_source}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      {row.exchange_code || "—"}
                    </TableCell>
                    <TableCell dir="ltr">{row.threshold ?? "—"}</TableCell>
                    <TableCell dir="ltr">{row.sources_threshold ?? "—"}</TableCell>
                    <TableActionsCell>
                      <WritePermissionGate permission="route_exdiff_watcher">
                        <TableRowActions>
                          <TableEditButton onClick={() => setEditingRow(row)} />
                          <TableDeleteButton
                            loading={deletingCode === row.code}
                            onClick={() => void handleDelete(row.code)}
                          />
                        </TableRowActions>
                      </WritePermissionGate>
                    </TableActionsCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <EditSourceDialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        source={editingRow}
        onSave={async (input) => {
          if (!editingRow) return;
          await handleUpdate(editingRow.code, input);
          setEditingRow(null);
        }}
      />
    </div>
  );
}

function LetterChip({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
        disabled && "cursor-not-allowed opacity-35 hover:bg-muted/60 hover:text-muted-foreground",
      )}
    >
      {label}
    </button>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
