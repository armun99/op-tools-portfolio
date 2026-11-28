import { useState } from "react";
import { toast } from "sonner";
import { Alert, Button, Card, Input, PageHeader, Spinner } from "@/components/ui";
import { compareCurrencyStatus } from "../api/functions";
import { EXCHANGE_DEPOSIT_EXCHANGES, EXCHANGE_DEPOSIT_LABELS } from "../constants";
import type { CurrencyInfoResult, ExchangeId } from "../types";
import { ComparisonMatrix } from "./ComparisonMatrix";

type ProgressState = "pending" | "success" | "error";

export function CompareCheckForm() {
  const [currency, setCurrency] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<Record<ExchangeId, { state: ProgressState; message: string }>>(
    () =>
      Object.fromEntries(
        EXCHANGE_DEPOSIT_EXCHANGES.map((ex) => [
          ex,
          { state: "pending" as const, message: `Checking ${EXCHANGE_DEPOSIT_LABELS[ex]}...` },
        ]),
      ) as Record<ExchangeId, { state: ProgressState; message: string }>,
  );
  const [summary, setSummary] = useState<{
    totalExchanges: number;
    availableExchanges: number;
    totalNetworks: number;
    activeNetworks: number;
  } | null>(null);
  const [results, setResults] = useState<
    Array<{ exchange: ExchangeId; networks?: CurrencyInfoResult["networks"]; error?: string }>
  >([]);
  const [showResults, setShowResults] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetProgress() {
    setProgress(
      Object.fromEntries(
        EXCHANGE_DEPOSIT_EXCHANGES.map((ex) => [
          ex,
          { state: "pending" as const, message: `Checking ${EXCHANGE_DEPOSIT_LABELS[ex]}...` },
        ]),
      ) as Record<ExchangeId, { state: ProgressState; message: string }>,
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const symbol = currency.trim().toUpperCase();
    if (!symbol) {
      toast.error("Enter a currency symbol");
      return;
    }

    setLoading(true);
    setShowResults(false);
    setSummary(null);
    setError(null);
    resetProgress();

    try {
      const data = await compareCurrencyStatus({ data: { currency: symbol } });

      if (!data || data.success !== true) {
        throw new Error("Invalid response from server");
      }

      const mapped: typeof results = [];

      if (data.results) {
        for (const result of data.results) {
          const ex = result.exchange;
          setProgress((prev) => ({
            ...prev,
            [ex]: {
              state: "success",
              message: `${EXCHANGE_DEPOSIT_LABELS[ex]}: ${result.networks?.length ?? 0} networks`,
            },
          }));
          mapped.push({ exchange: ex, networks: result.networks });
        }
      }

      if (data.errors) {
        for (const err of data.errors) {
          const ex = err.exchange as ExchangeId;
          const msg = String(err.error || err.detail || err.message || "Unknown error");

          setProgress((prev) => ({
            ...prev,
            [ex]: { state: "error", message: `${EXCHANGE_DEPOSIT_LABELS[ex]}: ${msg}` },
          }));
          mapped.push({ exchange: ex, error: msg });
        }
      }

      for (const ex of EXCHANGE_DEPOSIT_EXCHANGES) {
        if (!mapped.some((r) => r.exchange === ex)) {
          setProgress((prev) => ({
            ...prev,
            [ex]: { state: "error", message: `${EXCHANGE_DEPOSIT_LABELS[ex]}: No response` },
          }));
          mapped.push({ exchange: ex, error: "No response received" });
        }
      }

      let availableExchanges = 0;
      let totalNetworks = 0;
      let activeNetworks = 0;
      for (const r of mapped) {
        if (r.networks && r.networks.length > 0) {
          availableExchanges++;
          totalNetworks += r.networks.length;
          activeNetworks += r.networks.filter((n) => n.depositEnable && n.withdrawEnable).length;
        }
      }

      setSummary({
        totalExchanges: EXCHANGE_DEPOSIT_EXCHANGES.length,
        availableExchanges,
        totalNetworks,
        activeNetworks,
      });
      setResults(mapped);
      setShowResults(true);
    } catch (e) {
      const message = getErrorMessage(e, "Server connection error");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setCurrency("");
    setSummary(null);
    setResults([]);
    setShowResults(false);
    setError(null);
    resetProgress();
  }

  return (
    <div dir="ltr" className="text-left">
      <PageHeader
        title="Compare mode"
        subtitle="Check whether a currency is open or closed across exchanges"
      />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      <Card className="mb-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Currency</label>
            <Input
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              placeholder="e.g. BTC, ETH, USDT, SHIB"
              required
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              Check all exchanges
            </Button>
            <Button type="button" variant="outline" onClick={handleReset}>
              Reset
            </Button>
          </div>
        </form>

        {loading && (
          <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
            <p className="text-sm text-muted-foreground">Checking...</p>
            {EXCHANGE_DEPOSIT_EXCHANGES.map((ex) => {
              const item = progress[ex];
              return (
                <div key={ex} className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                  {item.state === "pending" && <Spinner className="h-4 w-4" />}
                  {item.state === "success" && <span className="text-success">OK</span>}
                  {item.state === "error" && <span className="text-destructive">ERR</span>}
                  <span>{item.message}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Total exchanges", value: summary.totalExchanges },
            { label: "Currency listed", value: summary.availableExchanges },
            { label: "Total networks", value: summary.totalNetworks },
            { label: "Active networks", value: summary.activeNetworks },
          ].map((stat) => (
            <Card key={stat.label} className="text-center">
              <div className="text-2xl font-bold text-primary">{stat.value}</div>
              <div className="text-sm text-muted-foreground">{stat.label}</div>
            </Card>
          ))}
        </div>
      )}

      {showResults && results.length > 0 && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">Comparison results</h2>
          {summary && summary.availableExchanges > 0 && summary.availableExchanges < EXCHANGE_DEPOSIT_EXCHANGES.length && (
            <Alert kind="warning">
              <span>Some exchanges did not respond; showing partial results.</span>
            </Alert>
          )}
          <div className="mt-4">
            <ComparisonMatrix results={results} />
          </div>
        </Card>
      )}
    </div>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
