import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { healthRoute } from './routes/health';
import { tenderRoute } from './routes/tenders';
import { crawlAndStore, type CrawlSource } from './services/crawlAndStore';

import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

// CORS
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

// Routes
app.route('/', healthRoute);
app.route('/', tenderRoute);

// Admin - crawl status
app.get('/api/admin/crawl-status', async (c) => {
  const token = new URL(c.req.url).searchParams.get('token');

  if (token !== c.env.ADMIN_RUN_TOKEN) {
    return c.json(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Invalid token',
      },
      401
    );
  }

  const latest = await c.env.DB.prepare(
    `SELECT fetched_date, COUNT(*) AS count
     FROM tenders
     GROUP BY fetched_date
     ORDER BY fetched_date DESC
     LIMIT 1`
  ).first<{ fetched_date: string; count: number }>();

  if (!latest) {
    return c.json({
      ok: true,
      hasData: false,
      message: 'No crawled tenders in database yet.',
    });
  }

  const samples = await c.env.DB.prepare(
    `SELECT tender_id, title, agency, amount_value, start_date, end_date
     FROM tenders
     WHERE fetched_date = ?
     ORDER BY id DESC
     LIMIT 3`
  )
    .bind(latest.fetched_date)
    .all();

  return c.json({
    ok: true,
    hasData: true,
    latestFetchedDate: latest.fetched_date,
    latestCount: Number(latest.count ?? 0),
    sampleRows: samples.results,
  });
});

// Admin - manual crawl trigger
app.get('/api/admin/run-crawl', async (c) => {
  const searchParams = new URL(c.req.url).searchParams;
  const token = searchParams.get('token');

  if (token !== c.env.ADMIN_RUN_TOKEN) {
    return c.json(
      {
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Invalid token',
      },
      401
    );
  }

  const requestedSource = searchParams.get('announcementType');
  if (requestedSource !== null && requestedSource !== 'tender' && requestedSource !== 'award') {
    return c.json(
      {
        ok: false,
        code: 'INVALID_ANNOUNCEMENT_TYPE',
        message: 'announcementType must be tender or award',
      },
      400
    );
  }

  const result = await crawlAndStore(c.env, (requestedSource ?? 'tender') as CrawlSource);

  return c.json({
    ok: true,
    ...result,
  });
});

export default {
  fetch: app.fetch,

  scheduled: async (
    event: ScheduledEvent,
    env: Env
  ): Promise<void> => {
    // 招標與決標錯開執行，避免同一個 Worker invocation 累積過多 CPU 時間。
    const source: CrawlSource = event.cron === '0 8,20 * * *' ? 'award' : 'tender';
    await crawlAndStore(env, source);
  },
};
