import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { localPort } from './helpers/port.cjs';
import { MIN_FILES, minName } from '../scripts/ship-min.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PORT = parseInt(localPort(), 10);   // 4173 here; a worktree's own port there (helpers/port.cjs)
const CDN_RE = /https:\/\/cdn\.jsdelivr\.net\/gh\/SanghpalBhakte\/Clarity-Desk@[0-9a-f]{40}\//g;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
  // Which folder this server shows: Playwright's global setup checks it, so a
  // server left running from another worktree can't be tested by mistake.
  if (reqPath === '/__root') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(ROOT);
    return;
  }
  const filePath = path.join(ROOT, reqPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Access-Control-Allow-Origin': '*'
    });
    // index.html, 404.html and sw.js load app files from a jsDelivr copy
    // pinned to the last deployed commit. Tests must run the working tree,
    // so point those URLs back at this server (app.min.js exists only on jsDelivr: app.js here).
    if (ext === '.html' || reqPath === '/sw.js') {
      res.end(MIN_FILES.reduce((s, f) => s.split(`/${minName(f)}`).join(`/${f}`), fs.readFileSync(filePath, 'utf8')).replace(CDN_RE, ''));
    } else {
      fs.createReadStream(filePath).pipe(res);
    }
  } else if (reqPath === '/firebase-config.local.js') {
    // Optional local cloud config (index.html asks for it on localhost only):
    // an empty file when it isn't there, so tests see no 404 in the console.
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Clarity Desk test server listening at http://127.0.0.1:${PORT}`);
});
