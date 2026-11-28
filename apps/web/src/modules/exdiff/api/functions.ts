import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { EXDIFF_EXCLUDED_EXCHANGES, EXDIFF_PRICE_SOURCES } from "../constants";

const priceSourceSchema = z.enum(EXDIFF_PRICE_SOURCES);
const excludedExchangeSchema = z.enum(EXDIFF_EXCLUDED_EXCHANGES);

export const fetchExdiffSources = createServerFn({ method: "POST" })
  .validator(
    z.object({
      search: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_exdiff_watcher");
    const { listSources } = await import("../server/sources.server");
    return listSources(data.search);
  });

export const createExdiffSource = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1, "ID is required"),
      title: z.string().min(1, "Title is required"),
      // Allow 1-char tickers (e.g. X, S) — they exist in production sources
      code: z.string().trim().min(1, "Symbol is required"),
      price_source: priceSourceSchema,
      exchange_code: z.string().optional().nullable(),
      threshold: z.number().positive().optional().nullable(),
      sources_threshold: z.number().positive().optional().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_exdiff_watcher");
    const { addSource } = await import("../server/sources.server");
    return addSource(data);
  });

export const updateExdiffSource = createServerFn({ method: "POST" })
  .validator(
    z.object({
      code: z.string().trim().min(1, "Symbol is required"),
      id: z.string().min(1),
      title: z.string().min(1),
      price_source: priceSourceSchema,
      exchange_code: z.string().optional().nullable(),
      threshold: z.number().positive().optional().nullable(),
      sources_threshold: z.number().positive().optional().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_exdiff_watcher");
    const { updateSourceByCode } = await import("../server/sources.server");
    const { code, ...fields } = data;
    return updateSourceByCode(code, fields);
  });

export const deleteExdiffSource = createServerFn({ method: "POST" })
  .validator(
    z.object({
      code: z.string().trim().min(1, "Symbol is required"),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_exdiff_watcher");
    const { deleteSourceByCode } = await import("../server/sources.server");
    return deleteSourceByCode(data.code);
  });

export const fetchExcludedSymbols = createServerFn({ method: "POST" })
  .validator(
    z.object({
      exchange: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_exdiff_watcher");
    const { listExcludedSymbols } = await import("../server/excluded.server");
    return listExcludedSymbols(data.exchange);
  });

export const createExcludedSymbol = createServerFn({ method: "POST" })
  .validator(
    z.object({
      exchange: excludedExchangeSchema,
      symbol: z.string().min(1, "Symbol is required"),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_exdiff_watcher");
    const { addExcludedSymbol } = await import("../server/excluded.server");
    return addExcludedSymbol(data.exchange, data.symbol);
  });

export const deleteExcludedSymbol = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_exdiff_watcher");
    const { deleteExcludedSymbol: remove } = await import("../server/excluded.server");
    return remove(data.id);
  });
