import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const fetchAddressBookEntries = createServerFn({ method: "POST" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_transacteller_setting");
  const { listAddressBookEntries } = await import("../server/addressbook.server");
  return listAddressBookEntries();
});

export const createAddressBookEntry = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: z.string().min(3, "Address is too short"),
      label: z.string().min(1, "Label is required").max(255),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { addAddressBookEntry } = await import("../server/addressbook.server");
    return addAddressBookEntry(data.address, data.label);
  });

export const updateAddressBookLabel = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rowKey: z.string().min(1),
      label: z.string().min(1, "Label is required").max(255),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateAddressBookLabelByKey } = await import("../server/addressbook.server");
    return updateAddressBookLabelByKey(data.rowKey, data.label);
  });

export const updateAddressBookAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rowKey: z.string().min(1),
      address: z.string().min(3, "Address is too short"),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateAddressBookAddressByKey } = await import("../server/addressbook.server");
    return updateAddressBookAddressByKey(data.rowKey, data.address);
  });

export const deleteAddressBookEntry = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rowKey: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { removeAddressBookEntryByKey } = await import("../server/addressbook.server");
    return removeAddressBookEntryByKey(data.rowKey);
  });
