import {
  getLegacyTransactellerMonitoringTableName,
  query as exdiffQuery,
} from "@/modules/exdiff/server/db.server";
import { createAddressRepository } from "./addressRepository.server";

const legacyRepo = createAddressRepository(
  exdiffQuery,
  getLegacyTransactellerMonitoringTableName,
);

export const listLegacyMonitoringAddresses = (network?: string) =>
  legacyRepo.listMonitoringAddresses(network);

export const addLegacyMonitoringAddress = (address: string, network: string, label: string) =>
  legacyRepo.addMonitoringAddress(address, network, label);

export const removeLegacyMonitoringAddressById = (id: number) =>
  legacyRepo.removeMonitoringAddressById(id);

export const updateLegacyMonitoringAddressById = (
  id: number,
  updates: { address?: string; label?: string },
) => legacyRepo.updateMonitoringAddressById(id, updates);
