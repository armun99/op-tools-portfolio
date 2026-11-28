/** exdiffWatcher settings tabs */
export const APP_ID = "exdiff" as const;

export const TOOL_TABS = [
  {
    icon: "📋",
    label: "Sources",
    to: "/dashboard/exdiff/sources",
  },
  {
    icon: "🚫",
    label: "Excluded Symbols",
    to: "/dashboard/exdiff/excluded",
  },
] as const;

/** @deprecated Use TOOL_TABS */
export const HUB_ITEMS = TOOL_TABS;
