import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { EXCHANGE_DEPOSIT_EXCHANGES } from "../constants";

const exchangeSchema = z.enum(EXCHANGE_DEPOSIT_EXCHANGES);

export const fetchSupportedExchanges = createServerFn({ method: "GET" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_exchange_deposit_check");
  const { fetchSupportedExchangesFromService } = await import("../server/client.server");
  return fetchSupportedExchangesFromService();
});

export const checkCurrencyStatus = createServerFn({ method: "POST" })
  .validator(
    z.object({
      exchange: exchangeSchema,
      currency: z.string().min(1, "Currency name is required"),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_exchange_deposit_check");
    const { checkCurrencyOnService } = await import("../server/client.server");
    return checkCurrencyOnService(data.exchange, data.currency.trim());
  });

export const compareCurrencyStatus = createServerFn({ method: "POST" })
  .validator(
    z.object({
      currency: z.string().min(1, "Currency name is required"),
      exchanges: z.array(exchangeSchema).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_exchange_deposit_check");
    const { compareCurrencyOnService } = await import("../server/client.server");
    return compareCurrencyOnService(
      data.currency.trim(),
      data.exchanges ?? [...EXCHANGE_DEPOSIT_EXCHANGES],
    );
  });
