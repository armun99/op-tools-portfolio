import type { AssetStatus, EventSeverity, EventType } from "./types";

export const ASSET_STATUSES = ["active", "delisted", "watch"] as const satisfies readonly AssetStatus[];

export const EVENT_TYPES = [
  "listed",
  "delisted",
  "maintenance",
  "rebrand",
  "hack",
  "exploit",
  "incident",
  "news",
  "note",
] as const satisfies readonly EventType[];

export const EVENT_SEVERITIES = ["info", "warning", "critical"] as const satisfies readonly EventSeverity[];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  listed: "Listed",
  delisted: "Delisted",
  maintenance: "Maintenance",
  rebrand: "Rebrand",
  hack: "Hack",
  exploit: "Exploit",
  incident: "Incident",
  news: "News",
  note: "Note",
};

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  active: "Active",
  delisted: "Delisted",
  watch: "Watch",
};

export const SEVERITY_LABELS: Record<EventSeverity, string> = {
  info: "Info",
  warning: "Warning",
  critical: "Critical",
};
