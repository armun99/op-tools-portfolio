export interface ProcessUploadResult {
  success: boolean;
  message: string;
  sessionId: string;
  networkCounts?: Record<string, number>;
  totalCount?: number;
  unifiedFilename?: string;
  downloadPath?: string;
  criticalDiscrepancies?: {
    count: number;
    message: string;
    requiresInvestigation: boolean;
  };
  discrepancyDetails?: Array<{
    hash: string;
    network: string;
    status: string;
    index: number;
  }>;
  unverifiedTransactions?: {
    count: number;
    message: string;
  };
  unverifiedDetails?: Array<{
    hash: string;
    network: string;
    reason: string;
    index: number;
  }>;
}
