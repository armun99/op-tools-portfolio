/** BalanceGuard settings */
export const APP_ID = "balanceguard" as const;

export const TOOL_TABS = [
  {
    icon: "🔔",
    label: "Monitors",
    to: "/dashboard/balancecheck/monitors",
  },
] as const;

/** @deprecated Use TOOL_TABS */
export const HUB_ITEMS = TOOL_TABS;
