// HypoDash Worker: static assets plus a cookieless page counter.
//
//   POST /api/hit    { "path": "/" }  -> 204, counts the view
//   GET  /api/stats  ->  [{ day, path, n }, ...]  -> 24-hour-free daily totals
//
// No cookies, no identifiers, nothing stored about the visitor; only a daily
// counter per path. Without a DB binding both endpoints stay quiet instead of
// breaking the site.

const SCHEMA =
  'CREATE TABLE IF NOT EXISTS hits (day TEXT, path TEXT, n INTEGER, PRIMARY KEY (day, path))';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/hit') return recordHit(request, env);
    if (pathname === '/api/stats') return readStats(env);
    return env.ASSETS.fetch(request);
  },
};

async function recordHit(request, env) {
  if (request.method !== 'POST' || !env.DB) return new Response(null, { status: 204 });

  let path = '/';
  try {
    const body = await request.json();
    if (body && typeof body.path === 'string') path = body.path.slice(0, 60);
  } catch (_) {
    // a malformed body still counts as a hit on "/"
  }

  const day = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare(SCHEMA).run();
    await env.DB.prepare(
      'INSERT INTO hits (day, path, n) VALUES (?, ?, 1) ' +
        'ON CONFLICT(day, path) DO UPDATE SET n = n + 1'
    )
      .bind(day, path)
      .run();
  } catch (_) {
    // a missing or uninitialised database must never fail the page view
  }

  return new Response(null, { status: 204 });
}

async function readStats(env) {
  if (!env.DB) return Response.json({ error: 'no database bound' }, { status: 503 });
  const rows = await env.DB.prepare(
    'SELECT day, path, n FROM hits ORDER BY day DESC, n DESC LIMIT 500'
  ).all();
  return Response.json(rows.results || []);
}
