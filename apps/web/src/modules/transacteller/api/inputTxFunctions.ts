import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { INPUT_TX_NETWORKS } from "../constants";

const networkSchema = z
  .string()
  .trim()
  .transform((n) => n.toUpperCase())
  .refine((n) => (INPUT_TX_NETWORKS as readonly string[]).includes(n), {
    message: `Network must be one of: ${INPUT_TX_NETWORKS.join(", ")}`,
  });

export const fetchInputWatchAddresses = createServerFn({ method: "GET" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_transacteller_setting");
  const { listInputWatchAddresses } = await import("../server/inputTx.server");
  return listInputWatchAddresses();
});

export const createInputWatchAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: z.string().min(3),
      network: networkSchema,
      label: z.string().min(1).max(255),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { addInputWatchAddress } = await import("../server/inputTx.server");
    return addInputWatchAddress(data.address, data.network, data.label);
  });

export const updateInputWatchAddress = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        id: z.number().int().positive(),
        label: z.string().min(1).max(255).optional(),
        enabled: z.boolean().optional(),
      })
      .refine((d) => d.label !== undefined || d.enabled !== undefined, {
        message: "Nothing to update",
      }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateInputWatchAddress: updateRow } = await import("../server/inputTx.server");
    return updateRow(data.id, { label: data.label, enabled: data.enabled });
  });

export const deleteInputWatchAddress = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { deleteInputWatchAddress: remove } = await import("../server/inputTx.server");
    return remove(data.id);
  });

export const fetchInputTransfers = createServerFn({ method: "POST" })
  .validator(
    z.object({
      limit: z.number().int().positive().max(200).optional(),
      network: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_transacteller_setting");
    const { listInputTransfers } = await import("../server/inputTx.server");
    return listInputTransfers({
      limit: data.limit,
      network: data.network,
    });
  });
