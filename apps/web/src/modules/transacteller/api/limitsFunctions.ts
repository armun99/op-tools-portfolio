import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const fetchTransferLimits = createServerFn({ method: "POST" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_transacteller_setting");
  const { listTransferLimits } = await import("../server/limits.server");
  return listTransferLimits();
});

export const createTransferLimit = createServerFn({ method: "POST" })
  .validator(
    z.object({
      symbol: z.string().min(1, "Symbol is required").max(50),
      limitValue: z.union([z.number(), z.string()]),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { addTransferLimit } = await import("../server/limits.server");
    return addTransferLimit(data.symbol, data.limitValue);
  });

export const updateTransferLimit = createServerFn({ method: "POST" })
  .validator(
    z.object({
      symbol: z.string().min(1).max(50),
      limitValue: z.union([z.number(), z.string()]),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateTransferLimitBySymbol } = await import("../server/limits.server");
    return updateTransferLimitBySymbol(data.symbol, data.limitValue);
  });

export const deleteTransferLimit = createServerFn({ method: "POST" })
  .validator(
    z.object({
      symbol: z.string().min(1).max(50),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { removeTransferLimitBySymbol } = await import("../server/limits.server");
    return removeTransferLimitBySymbol(data.symbol);
  });
