import type { Env, CrawlStats, PageDiagnostics, ParsedTender } from '../types';
import { getRange, toYmd } from '../utils/date';
import { buildAwardSearchUrl, buildSearchUrl } from '../crawler/buildSearchUrl';
import { fetchTenderHtml } from '../crawler/fetchTenderHtml';
import { parseAwardTable, parseTenderTable } from '../crawler/parseTenderTable';
import { getDb } from '../db/client';
import { insertTenders } from '../db/tenderRepo';
import { getWindowDays } from '../config';
import { logError, logInfo } from '../utils/logger';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function crawlAndStore(env: Env): Promise<{ stats: CrawlStats; fetchedDate: string; dateRange: { start: string; end: string }; url: string; diagnostics: PageDiagnostics[] }> {
  const runId = crypto.randomUUID();
  const timeZone = env.CRAWL_TIMEZONE || 'Asia/Taipei';
  const today = toYmd(new Date(), timeZone);
  const dateRange = getRange(getWindowDays(env), timeZone);
  logInfo(runId, 'crawl_started', { dateRange, timeZone });

  const allParsed: ParsedTender[] = [];
  const diagnostics: PageDiagnostics[] = [];
  let lastUrl = '';

  const sources = [
    { announcementType: 'tender' as const, buildUrl: buildSearchUrl, parse: parseTenderTable },
    { announcementType: 'award' as const, buildUrl: buildAwardSearchUrl, parse: parseAwardTable }
  ];

  for (const source of sources) {
    let pageIndex = 1;
    const seenPages = new Set<string>();
    while (true) {
      const url = source.buildUrl(env.TENDER_BASE_URL, dateRange.start, dateRange.end, pageIndex);
      lastUrl = url;
      let html = '';
      try {
        const result = await fetchTenderHtml(url);
        html = result.html;
        const parsed = await source.parse(html, url);
        diagnostics.push({
          announcementType: source.announcementType,
          pageIndex,
          url,
          fetch: result.diagnostics,
          parsedCount: parsed.length
        });
        logInfo(runId, 'crawl_page_parsed', diagnostics[diagnostics.length - 1]);
        if (parsed.length === 0) break;

        const pageSignature = parsed.map((tender) => tender.sourceHash).join('|');
        if (seenPages.has(pageSignature)) break;
        seenPages.add(pageSignature);
        allParsed.push(...parsed);
      } catch (error) {
        logError(runId, 'crawl_page_failed', { announcementType: source.announcementType, pageIndex, url, error: String(error), responseLength: html.length });
        // 招標與決標是獨立來源；其中一個暫時失敗時，仍保存另一個
        // 已完成解析的結果，下次排程再補抓失敗來源。
        break;
      }

      pageIndex += 1;
      await wait(200 + Math.floor(Math.random() * 500));
    }
  }

  const stats = await insertTenders(getDb(env), allParsed, today);
  logInfo(runId, 'crawl_finished', { stats, fetchedDate: today, dateRange, pageCount: diagnostics.length });
  return { stats, fetchedDate: today, dateRange, url: lastUrl, diagnostics };
}
