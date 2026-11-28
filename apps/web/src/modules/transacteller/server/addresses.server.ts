import { createAddressRepository } from "./addressRepository.server";
import { getMonitoringTableName, query } from "./db.server";

export type { MonitoringAddressRow, MonitoringNetwork } from "../constants";

const primaryRepo = createAddressRepository(query, getMonitoringTableName);

export const listMonitoringAddresses = (network?: string) =>
  primaryRepo.listMonitoringAddresses(network);

export const addMonitoringAddress = (address: string, network: string, label: string) =>
  primaryRepo.addMonitoringAddress(address, network, label);

export const removeMonitoringAddressById = (id: number) =>
  primaryRepo.removeMonitoringAddressById(id);

export const updateMonitoringAddressById = (
  id: number,
  updates: { address?: string; label?: string },
) => primaryRepo.updateMonitoringAddressById(id, updates);
