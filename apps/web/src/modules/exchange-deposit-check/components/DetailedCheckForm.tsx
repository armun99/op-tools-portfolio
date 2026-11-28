import { useState } from "react";
import { toast } from "sonner";
import { Alert, Button, Card, Input, PageHeader } from "@/components/ui";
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
import { checkCurrencyStatus } from "../api/functions";
import { EXCHANGE_DEPOSIT_EXCHANGES, EXCHANGE_DEPOSIT_LABELS } from "../constants";
import type { CurrencyInfoResult } from "../types";
import { DepositStatusBadge } from "./StatusBadge";

export function DetailedCheckForm() {
  const [exchange, setExchange] = useState<string>(EXCHANGE_DEPOSIT_EXCHANGES[0]);
  const [currency, setCurrency] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CurrencyInfoResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const symbol = currency.trim().toUpperCase();
    if (!symbol) {
      toast.error("Enter a currency symbol");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await checkCurrencyStatus({
        data: { exchange: exchange as (typeof EXCHANGE_DEPOSIT_EXCHANGES)[number], currency: symbol },
      });
      if (data.success) {
        setResult(data);
      } else {
        const detail =
          data.error != null
            ? typeof data.error === "string"
              ? data.error
              : JSON.stringify(data.error)
            : "";
        const message = [data.message || "Failed to fetch data", detail].filter(Boolean).join(" | ");
        setError(message);
        toast.error(message);
        setResult(null);
      }
    } catch (e) {
      const message = getErrorMessage(e, "Server connection error");
      setError(message);
      toast.error(message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setCurrency("");
    setResult(null);
    setError(null);
  }

  return (
    <div dir="ltr" className="text-left">
      <PageHeader title="Detailed currency check" />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      <Card className="mb-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Exchange</label>
              <Select value={exchange} onValueChange={setExchange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select exchange" />
                </SelectTrigger>
                <SelectContent>
                  {EXCHANGE_DEPOSIT_EXCHANGES.map((ex) => (
                    <SelectItem key={ex} value={ex}>
                      {EXCHANGE_DEPOSIT_LABELS[ex]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Currency</label>
              <Input
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="e.g. BTC, ETH, USDT"
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              Check status
            </Button>
            <Button type="button" variant="outline" onClick={handleReset}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {result && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: "Total networks", value: result.totalNetworks },
              { label: "Active (open)", value: result.activeNetworks },
              { label: "Inactive (closed)", value: result.inactiveNetworks },
              { label: "Maintenance", value: result.maintenanceNetworks },
            ].map((stat) => (
              <Card key={stat.label} className="text-center">
                <div className="text-2xl font-bold text-primary">{stat.value}</div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </Card>
            ))}
          </div>

          <Card>
            <h2 className="mb-4 text-lg font-semibold">Results — {result.currencyName}</h2>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Network</TableHead>
                  <TableHead className="text-left">Deposit</TableHead>
                  <TableHead className="text-left">Withdrawal</TableHead>
                  <TableHead className="text-left">Withdraw fee</TableHead>
                  <TableHead className="text-left">Min deposit</TableHead>
                  <TableHead className="text-left">Min withdrawal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.networks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No networks found
                    </TableCell>
                  </TableRow>
                ) : (
                  result.networks.map((network) => (
                    <TableRow key={network.network}>
                      <TableCell className="font-medium">{network.network}</TableCell>
                      <TableCell>
                        <DepositStatusBadge enabled={network.depositEnable} />
                      </TableCell>
                      <TableCell>
                        <DepositStatusBadge enabled={network.withdrawEnable} />
                      </TableCell>
                      <TableCell>{network.withdrawFee ?? "N/A"}</TableCell>
                      <TableCell>{network.minDepositAmount ?? "N/A"}</TableCell>
                      <TableCell>{network.minWithdrawAmount ?? "N/A"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </>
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
