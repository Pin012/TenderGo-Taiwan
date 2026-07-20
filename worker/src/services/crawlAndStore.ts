import type { Env, CrawlStats, PageDiagnostics, ParsedTender } from '../types';
import { getRange, toYmd } from '../utils/date';
import { buildSearchUrl } from '../crawler/buildSearchUrl';
import { fetchTenderHtml } from '../crawler/fetchTenderHtml';
import { parseTenderTable } from '../crawler/parseTenderTable';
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
  let pageIndex = 1;
  let lastUrl = '';
  const seenPages = new Set<string>();

  while (true) {
    const url = buildSearchUrl(env.TENDER_BASE_URL, dateRange.start, dateRange.end, pageIndex);
    lastUrl = url;
    let html = '';
    try {
      const result = await fetchTenderHtml(url);
      html = result.html;
      const parsed = await parseTenderTable(html, url);
      diagnostics.push({
        pageIndex,
        url,
        fetch: result.diagnostics,
        parsedCount: parsed.length
      });
      logInfo(runId, 'crawl_page_parsed', diagnostics[diagnostics.length - 1]);

      if (parsed.length === 0) break;

      // PCC does not honour the old pageIndex/pageSize pair consistently. Stop
      // if it returns an earlier displaytag page again, rather than looping.
      const pageSignature = parsed.map((tender) => tender.sourceHash).join('|');
      if (seenPages.has(pageSignature)) break;
      seenPages.add(pageSignature);

      allParsed.push(...parsed);
    } catch (error) {
      logError(runId, 'crawl_page_failed', { pageIndex, url, error: String(error), responseLength: html.length });
      throw error;
    }

    pageIndex += 1;
    const delayMs = 200 + Math.floor(Math.random() * 500);
    await wait(delayMs);
  }

  const stats = await insertTenders(getDb(env), allParsed, today);
  logInfo(runId, 'crawl_finished', { stats, fetchedDate: today, dateRange, pageCount: diagnostics.length });
  return { stats, fetchedDate: today, dateRange, url: lastUrl, diagnostics };
}
