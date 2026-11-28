import { useCallback, useRef, useState } from "react";
import { Alert, Button, Card, PageHeader, Spinner } from "@/components/ui";
import type { ProcessUploadResult } from "../types";

function generateSessionId() {
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".json"];

export function ConflictUploadPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [showProgress, setShowProgress] = useState(false);
  const [result, setResult] = useState<ProcessUploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const validateFile = useCallback((file: File) => {
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError("Only .xlsx, .xls, and .json files are allowed.");
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Maximum file size is 10 MB.");
      return false;
    }
    return true;
  }, []);

  function handleFileSelect(file: File) {
    setError(null);
    setResult(null);
    if (!validateFile(file)) return;
    setSelectedFile(file);
  }

  function startProgressTracking(sessionId: string) {
    setShowProgress(true);
    setProgress(0);
    setProgressMessage("Starting process...");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    void (async () => {
      try {
        const connectionId = Date.now();
        const response = await fetch(
          `/api/conflict-system/progress/${sessionId}?connectionId=${connectionId}`,
          { signal: controller.signal, credentials: "include" },
        );
        if (!response.ok || !response.body) return;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const data = JSON.parse(line.slice(6)) as {
                progress?: number;
                message?: string;
                completed?: boolean;
              };
              if (data.progress !== undefined) setProgress(data.progress);
              if (data.message) setProgressMessage(data.message);
              if (data.completed) {
                setTimeout(() => setShowProgress(false), 1500);
              }
            } catch {
              // ignore malformed SSE chunks
            }
          }
        }
      } catch {
        // SSE optional — upload response still drives UI
      }
    })();
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please select a file.");
      return;
    }

    const sessionId = generateSessionId();
    setLoading(true);
    setError(null);
    setResult(null);
    startProgressTracking(sessionId);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("sessionId", sessionId);

    try {
      const response = await fetch("/api/conflict-system/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const data = (await response.json()) as ProcessUploadResult & { error?: string };

      if (!response.ok) {
        throw new Error(data.error || data.message || "Failed to process file");
      }

      setResult(data);
      setProgress(100);
      setProgressMessage("Processing completed");
      setShowProgress(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Server connection error");
      setShowProgress(false);
    } finally {
      setLoading(false);
      abortRef.current?.abort();
    }
  }

  function handleReset() {
    setSelectedFile(null);
    setResult(null);
    setError(null);
    setShowProgress(false);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const networkBreakdown = result?.networkCounts
    ? Object.entries(result.networkCounts)
        .map(([network, count]) => `${count} ${network.toUpperCase()}`)
        .join(", ")
    : null;

  return (
    <div dir="ltr" className="mx-auto max-w-3xl text-left">
      <PageHeader
        title="Crypto Conflict System"
        subtitle="Upload failed transaction files (.xlsx / .json) for blockchain verification"
      />

      <Card
        className={`mb-6 border-2 border-dashed transition-colors ${
          dragOver ? "border-primary/60 bg-primary/5" : "border-white/15"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) handleFileSelect(file);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelect(file);
          }}
        />

        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="text-4xl">📄</div>
          <p className="text-sm text-muted-foreground">
            Drag and drop a file here, or use the button below
          </p>
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            Choose file
          </Button>
          {selectedFile && (
            <p className="text-sm font-medium text-foreground">
              {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
            </p>
          )}
        </div>
      </Card>

      <div className="mb-6 flex flex-wrap gap-3">
        <Button onClick={handleUpload} loading={loading} disabled={!selectedFile}>
          {loading ? "Processing..." : "Verify transactions"}
        </Button>
        <Button type="button" variant="outline" onClick={handleReset} disabled={loading}>
          Reset
        </Button>
      </div>

      {showProgress && (
        <Card className="mb-6">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Processing progress</span>
            <span className="text-primary">{progress}%</span>
          </div>
          <div className="mb-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {loading && <Spinner className="h-4 w-4" />}
            {progressMessage}
          </p>
        </Card>
      )}

      {error && (
        <Alert kind="error" >
          <span>{error}</span>
        </Alert>
      )}

      {result && (
        <div className="mt-6 space-y-4">
          <Alert kind={result.criticalDiscrepancies ? "warning" : result.success ? "success" : "info"}>
            <span>{result.message}</span>
          </Alert>

          {result.criticalDiscrepancies && result.criticalDiscrepancies.count > 0 && (
            <Card className="border-destructive/40 bg-destructive/10">
              <h3 className="mb-2 font-semibold text-destructive">
                Warning: {result.criticalDiscrepancies.count} transactions marked failed in your
                system succeeded on-chain!
              </h3>
              {result.discrepancyDetails && result.discrepancyDetails.length > 0 && (
                <ul className="space-y-1 text-sm text-foreground">
                  {result.discrepancyDetails.slice(0, 10).map((item) => (
                    <li key={`${item.hash}-${item.index}`}>
                      {item.index}. {item.network} — {item.hash}
                    </li>
                  ))}
                  {result.discrepancyDetails.length > 10 && (
                    <li className="text-muted-foreground">
                      and {result.discrepancyDetails.length - 10} more in the Excel report...
                    </li>
                  )}
                </ul>
              )}
            </Card>
          )}

          {result.unverifiedTransactions && result.unverifiedTransactions.count > 0 && (
            <Card className="border-amber-500/40 bg-amber-500/10">
              <h3 className="mb-2 font-semibold text-amber-700 dark:text-amber-400">
                {result.unverifiedTransactions.count} transactions could not be verified
              </h3>
              <p className="mb-2 text-sm text-muted-foreground">
                After 3 attempts, blockchain lookup failed for these transactions. Details are in the
                &quot;Unverified Transactions&quot; sheet of the Excel report.
              </p>
              {result.unverifiedDetails && result.unverifiedDetails.length > 0 && (
                <ul className="space-y-1 text-sm text-foreground">
                  {result.unverifiedDetails.slice(0, 10).map((item) => (
                    <li key={`${item.hash}-${item.index}`}>
                      {item.index}. {item.network} — {item.hash}
                      <span className="block text-xs text-muted-foreground">{item.reason}</span>
                    </li>
                  ))}
                  {result.unverifiedDetails.length > 10 && (
                    <li className="text-muted-foreground">
                      and {result.unverifiedDetails.length - 10} more in the Excel report...
                    </li>
                  )}
                </ul>
              )}
            </Card>
          )}

          {result.downloadPath && result.unifiedFilename && (
            <Card>
              <h3 className="mb-3 font-semibold">Download report</h3>
              <p className="mb-4 text-sm text-muted-foreground">
                {networkBreakdown
                  ? `Networks: ${networkBreakdown}`
                  : `Total: ${result.totalCount ?? 0} transactions`}
              </p>
              <a
                href={result.downloadPath}
                download={result.unifiedFilename}
                className={`inline-flex items-center rounded-xl px-5 py-3 text-sm font-semibold transition hover:opacity-90 ${
                  result.criticalDiscrepancies
                    ? "bg-destructive text-destructive-foreground"
                    : "btn-primary"
                }`}
              >
                {result.criticalDiscrepancies
                  ? "Download critical report"
                  : "Download verification report"}
              </a>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
