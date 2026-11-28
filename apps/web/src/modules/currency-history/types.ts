export type AssetStatus = "active" | "delisted" | "watch";

export interface ChronicleEvent {
  id: number;
  currencyId: number;
  symbol: string | null;
  name: string | null;
  event: string;
  startedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChronicleAsset {
  id: number;
  symbol: string;
  name: string;
  status: AssetStatus;
  notes: string | null;
  listedAt: string | null;
  delistedAt: string | null;
  createdAt: string;
  updatedAt: string;
  events?: ChronicleEvent[];
  eventCount?: number;
  lastEvent?: {
    event: string;
    startedAt: string;
  } | null;
}

export interface CreateAssetInput {
  symbol: string;
  name: string;
  status?: AssetStatus;
}

export interface UpdateAssetInput {
  symbol?: string;
  name?: string;
  status?: AssetStatus;
}

export interface CreateEventInput {
  event: string;
  startedAt: string;
  createdBy?: string | null;
}
