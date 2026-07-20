import type { FetchDiagnostics } from '../types';

const MAX_ATTEMPTS = 5;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getBackoffMs(attempt: number): number {
  const baseMs = 2_000 * 2 ** (attempt - 1);
  const jitterMs = Math.floor(Math.random() * 250);
  return baseMs + jitterMs;
}

export async function fetchTenderHtml(url: string): Promise<{ html: string; diagnostics: FetchDiagnostics }> {
  let lastStatus = 0;
  let lastError: unknown;
  let shouldStop = false;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(30_000)
      });
      lastStatus = response.status;
      const html = await response.text();

      if (response.ok) {
        return {
          html,
          diagnostics: {
            url,
            attempts: attempt,
            status: response.status,
            ok: true,
            responseLength: html.length
          }
        };
      }

      if (!RETRY_STATUSES.has(response.status)) {
        shouldStop = true;
        throw new Error(`Fetch failed: ${response.status}`);
      }

      if (attempt === MAX_ATTEMPTS) break;
    } catch (error) {
      lastError = error;
      if (shouldStop) break;
      if (attempt === MAX_ATTEMPTS) break;
    }

    await wait(getBackoffMs(attempt));
  }

  throw new Error(`Fetch failed after ${MAX_ATTEMPTS} attempts. status=${lastStatus}; error=${String(lastError)}`);
}
