// HypoDash Worker: static assets, a cookieless page counter, and event counts.
//
//   POST /api/hit    { "path": "/" }        -> 204, counts the view
//   POST /api/event  { "name": "start" }    -> 204, counts a funnel step
//   GET  /api/stats  ->  [{ day, path, n }, ...]  -> daily totals per path
//   GET  /api/events ->  [{ day, name, n }, ...]  -> daily totals per event
//
// No cookies, no identifiers, nothing stored about the visitor; only daily
// tallies. Without a DB binding every endpoint stays quiet instead of breaking
// the site.

const SCHEMA =
  'CREATE TABLE IF NOT EXISTS hits (day TEXT, path TEXT, n INTEGER, PRIMARY KEY (day, path))';

const EVENTS_SCHEMA =
  'CREATE TABLE IF NOT EXISTS events (day TEXT, name TEXT, n INTEGER, PRIMARY KEY (day, name))';

/* the only names the site sends; anything else is dropped */
const EVENT_NAME = /^(start|gameover|challenge|share(:native|:x|:facebook|:instagram|:save)?)$/;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/hit') return recordHit(request, env);
    if (pathname === '/api/event') return recordEvent(request, env);
    if (pathname === '/api/stats') return readStats(env);
    if (pathname === '/api/events') return readEvents(env);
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

async function recordEvent(request, env) {
  if (request.method !== 'POST' || !env.DB) return new Response(null, { status: 204 });

  let name = '';
  try {
    const body = await request.json();
    if (body && typeof body.name === 'string') name = body.name.slice(0, 40);
  } catch (_) {
    return new Response(null, { status: 204 });
  }
  if (!EVENT_NAME.test(name)) return new Response(null, { status: 204 });

  const day = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare(EVENTS_SCHEMA).run();
    await env.DB.prepare(
      'INSERT INTO events (day, name, n) VALUES (?, ?, 1) ' +
        'ON CONFLICT(day, name) DO UPDATE SET n = n + 1'
    )
      .bind(day, name)
      .run();
  } catch (_) {
    // a missing database must never break a run
  }

  return new Response(null, { status: 204 });
}

async function readEvents(env) {
  if (!env.DB) return Response.json({ error: 'no database bound' }, { status: 503 });
  const rows = await env.DB.prepare(
    'SELECT day, name, n FROM events ORDER BY day DESC, n DESC LIMIT 500'
  ).all();
  return Response.json(rows.results || []);
}

async function readStats(env) {
  if (!env.DB) return Response.json({ error: 'no database bound' }, { status: 503 });
  const rows = await env.DB.prepare(
    'SELECT day, path, n FROM hits ORDER BY day DESC, n DESC LIMIT 500'
  ).all();
  return Response.json(rows.results || []);
}
