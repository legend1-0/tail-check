import * as routes from './routes.js';

const ROUTES = { status: routes.status, feed: routes.feed, tokens: routes.tokens, check: routes.check };

// Shared API handler: works for the Node server and Vercel serverless.
export async function handleApi(urlStr, res) {
  const url = new URL(urlStr, 'http://x');
  const name = url.pathname.replace(/^\/api\/?/, '').split('/')[0];
  const fn = ROUTES[name];
  const send = (code, body, cache) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', cache || 'no-store');
    res.setHeader('access-control-allow-origin', '*');
    res.end(JSON.stringify(body));
  };
  if (!fn) return send(404, { error: 'Unknown endpoint' });
  try {
    const data = await fn(Object.fromEntries(url.searchParams));
    send(200, data, 'public, max-age=20');
  } catch (e) {
    const code = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (code >= 500) console.error(`[api ${name}]`, e.message);
    send(code, { error: e.message || 'Something went wrong' });
  }
}
