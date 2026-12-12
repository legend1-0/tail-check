import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from './lib/handler.js';
import { sourceInfo } from './lib/gecko.js';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) return handleApi(req.url, res);
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/' || !extname(path)) path = '/index.html'; // SPA fallback
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  try {
    await stat(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    if (path === '/sw.js') res.setHeader('cache-control', 'no-cache');
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404; res.end('Not found');
  }
});

server.listen(PORT, () => console.log(`Tail Check on http://localhost:${PORT}  (data: ${sourceInfo().source})`));
