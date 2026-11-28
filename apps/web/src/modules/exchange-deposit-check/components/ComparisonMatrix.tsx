import { Fragment } from "react";
import type { ExchangeId } from "../types";
import { EXCHANGE_DEPOSIT_EXCHANGES, EXCHANGE_DEPOSIT_LABELS } from "../constants";
import { normalizeNetworkName } from "../utils/normalizeNetwork";
import { cn } from "@/lib/utils";

interface ExchangeResult {
  exchange: ExchangeId;
  networks?: Array<{
    network: string;
    depositEnable: boolean;
    withdrawEnable: boolean;
  }>;
  error?: string;
}

interface CellNetworkInfo {
  depositEnable: boolean;
  withdrawEnable: boolean;
  variants: string[];
}

function StatusCell({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={cn(
        "inline-block min-w-[52px] rounded px-1.5 py-0.5 text-[11px] font-semibold",
        enabled
          ? "border border-success/50 bg-success/10 text-success"
          : "border border-destructive/50 bg-destructive/10 text-destructive",
      )}
    >
      {enabled ? "On" : "Off"}
    </span>
  );
}

function buildMatrixData(results: ExchangeResult[]) {
  const exchangeData: Record<
    string,
    { available: boolean; networks: Record<string, CellNetworkInfo>; error?: string }
  > = {};
  const allNetworks = new Set<string>();

  for (const exchange of EXCHANGE_DEPOSIT_EXCHANGES) {
    const result = results.find((r) => r.exchange === exchange);
    exchangeData[exchange] = {
      available: !!(result?.networks && result.networks.length > 0),
      networks: {},
      error: result?.error,
    };

    if (result?.networks) {
      for (const network of result.networks) {
        const normalized = normalizeNetworkName(network.network);
        allNetworks.add(normalized);
        const existing = exchangeData[exchange].networks[normalized];

        if (existing) {
          exchangeData[exchange].networks[normalized] = {
            depositEnable: existing.depositEnable || network.depositEnable,
            withdrawEnable: existing.withdrawEnable || network.withdrawEnable,
            variants: [...existing.variants, network.network],
          };
        } else {
          exchangeData[exchange].networks[normalized] = {
            depositEnable: network.depositEnable,
            withdrawEnable: network.withdrawEnable,
            variants: [network.network],
          };
        }
      }
    }
  }

  return { exchangeData, networkList: Array.from(allNetworks).sort() };
}

export function ComparisonMatrix({ results }: { results: ExchangeResult[] }) {
  const { exchangeData, networkList } = buildMatrixData(results);
  const failedExchanges = EXCHANGE_DEPOSIT_EXCHANGES.filter((ex) => !exchangeData[ex].available);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-center text-sm text-primary">
        Similar networks (e.g. ERC20 and Ethereum) are merged into one row.
      </div>

      <div className="max-h-[min(70vh,calc(100dvh-10rem))] overflow-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 top-0 z-30 border-b border-white/10 bg-muted px-3 py-3 text-left font-semibold align-middle shadow-[2px_0_4px_-2px_rgba(0,0,0,0.3)]"
              >
                Network
              </th>
              {EXCHANGE_DEPOSIT_EXCHANGES.map((exchange) => {
                const available = exchangeData[exchange].available;
                return (
                  <th
                    key={exchange}
                    colSpan={2}
                    className={`sticky top-0 z-20 border-b border-l border-white/10 px-2 py-2 text-center text-xs font-bold uppercase shadow-[0_1px_0_0_rgba(255,255,255,0.08)] ${
                      available
                        ? "bg-primary text-primary-foreground"
                        : "bg-destructive text-destructive-foreground"
                    }`}
                  >
                    {EXCHANGE_DEPOSIT_LABELS[exchange]}
                  </th>
                );
              })}
            </tr>
            <tr>
              {EXCHANGE_DEPOSIT_EXCHANGES.map((exchange) => {
                const available = exchangeData[exchange].available;
                const subClass = available
                  ? "bg-primary/90 text-primary-foreground"
                  : "bg-destructive/90 text-destructive-foreground";
                return (
                  <Fragment key={`${exchange}-subs`}>
                    <th
                      className={`sticky top-8 z-20 border-b border-l border-white/10 px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide shadow-[0_2px_4px_-2px_rgba(0,0,0,0.35)] ${subClass}`}
                    >
                      Deposit
                    </th>
                    <th
                      className={`sticky top-8 z-20 border-b border-white/10 px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide shadow-[0_2px_4px_-2px_rgba(0,0,0,0.35)] ${subClass}`}
                    >
                      Withdraw
                    </th>
                  </Fragment>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {networkList.map((network) => {
              const allVariants = new Set<string>();
              for (const exchange of EXCHANGE_DEPOSIT_EXCHANGES) {
                const info = exchangeData[exchange].networks[network];
                info?.variants.forEach((v) => allVariants.add(v));
              }
              const merged = allVariants.size > 1;

              return (
                <tr key={network} className="hover:bg-white/[0.02]">
                  <td
                    className="sticky left-0 z-[5] border-b border-white/10 bg-card px-3 py-2 font-semibold shadow-[2px_0_4px_-2px_rgba(0,0,0,0.25)]"
                    title={
                      merged
                        ? `Network ${network} (aliases: ${Array.from(allVariants).join(", ")})`
                        : `Network ${network}`
                    }
                  >
                    {network}
                    {merged && (
                      <span className="ml-1 opacity-70" title="Merged network aliases">
                        *
                      </span>
                    )}
                  </td>
                  {EXCHANGE_DEPOSIT_EXCHANGES.map((exchange) => {
                    const exInfo = exchangeData[exchange];
                    if (!exInfo.available) {
                      return (
                        <td
                          key={exchange}
                          colSpan={2}
                          className="border-b border-l border-white/10 bg-destructive/5 px-2 py-2 text-center text-destructive"
                        >
                          Error
                        </td>
                      );
                    }
                    const netInfo = exInfo.networks[network];
                    if (!netInfo) {
                      return (
                        <td
                          key={exchange}
                          colSpan={2}
                          className="border-b border-l border-white/10 px-2 py-2 text-center italic text-muted-foreground"
                          title={`${EXCHANGE_DEPOSIT_LABELS[exchange]} does not support this network`}
                        >
                          N/A
                        </td>
                      );
                    }
                    const tooltip = `${EXCHANGE_DEPOSIT_LABELS[exchange]} - ${network}\nVariants: ${netInfo.variants.join(", ")}\nDeposit: ${netInfo.depositEnable ? "Active" : "Inactive"}\nWithdrawal: ${netInfo.withdrawEnable ? "Active" : "Inactive"}`;
                    return (
                      <Fragment key={exchange}>
                        <td
                          className="border-b border-l border-white/10 px-1.5 py-2 text-center"
                          title={tooltip}
                        >
                          <StatusCell enabled={netInfo.depositEnable} />
                        </td>
                        <td className="border-b border-white/10 px-1.5 py-2 text-center" title={tooltip}>
                          <StatusCell enabled={netInfo.withdrawEnable} />
                        </td>
                      </Fragment>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {failedExchanges.length > 0 && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <h4 className="mb-2 font-semibold text-destructive">Unavailable exchanges</h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {failedExchanges.map((exchange) => {
              const error = exchangeData[exchange].error || "Unknown error";
              return (
                <div
                  key={exchange}
                  className="rounded-lg bg-white/5 px-3 py-2 text-sm text-destructive"
                >
                  <strong className="block">{EXCHANGE_DEPOSIT_LABELS[exchange]}</strong>
                  <span className="mt-1 block break-words font-normal text-destructive/90" title={error}>
                    {error}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
