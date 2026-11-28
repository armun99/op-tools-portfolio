/** Transacteller settings tabs */
export const TOOL_TABS = [
  {
    icon: "📍",
    label: "Monitoring Addresses",
    to: "/dashboard/transactellersetting/addresses",
  },
  {
    icon: "📥",
    label: "Monitoring input txs",
    to: "/dashboard/transactellersetting/input-txs",
  },
  {
    icon: "⚙️",
    label: "F Wallets",
    to: "/dashboard/transactellersetting/special-monitors",
  },
  {
    icon: "📊",
    label: "Limits",
    to: "/dashboard/transactellersetting/limits",
  },
  {
    icon: "📒",
    label: "Address Book",
    to: "/dashboard/transactellersetting/addressbook",
  },
  {
    icon: "🩺",
    label: "Monitor Health",
    to: "/dashboard/transactellersetting/monitor-health",
  },
] as const;

/** @deprecated Use TOOL_TABS — kept for backwards compatibility */
export const HUB_ITEMS = TOOL_TABS;
