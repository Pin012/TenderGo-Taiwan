export type Env = {
  DB: D1Database;
  CRAWL_DAYS_WINDOW: string;
  CRAWL_TIMEZONE: string;
  TENDER_BASE_URL: string;
  ADMIN_RUN_TOKEN: string;
};

export type ParsedTender = {
  announcementType: 'tender' | 'award';
  tenderId: string;
  title: string | null;
  agency: string | null;
  serialNo: string | null;
  biddingMethod: string | null;
  amountText: string | null;
  amountValue: number | null;
  tenderType: string | null;
  startDate: string | null;
  endDate: string | null;
  awardStatus: string | null;
  awardAmountText: string | null;
  awardAmountValue: number | null;
  winningVendor: string | null;
  sourceUrl: string;
  sourceHash: string;
};

export type CrawlStats = {
  inserted: number;
  ignored: number;
  failed: number;
};

export type FetchDiagnostics = {
  url: string;
  attempts: number;
  status: number;
  ok: boolean;
  responseLength: number;
};

export type PageDiagnostics = {
  announcementType: 'tender' | 'award';
  pageIndex: number;
  url: string;
  fetch: FetchDiagnostics;
  parsedCount: number;
};
