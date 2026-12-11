const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const DEFAULT_CONFIG_FILE = path.join(ROOT, 'data', 'default-site-data.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const BLOCKED_FILES = new Set([
  'server.js',
  'package.json',
  'package-lock.json',
  'firestore.rules',
  'firestore.rules.test.ts',
  'firebase-blueprint.json',
  'security_spec.md',
  'eslint.config.mjs',
  '.gitignore',
  'README.md',
]);

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function safeScriptJson(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const qIdx = rawUrl.indexOf('?');
  const urlPath = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);

  // --- Admin Page ---
  if (urlPath === '/admin' || urlPath === '/admin/') {
    const adminPath = path.join(ROOT, 'admin.html');
    return fs.readFile(adminPath, 'utf8', (err, html) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Failed to load admin.html');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    });
  }

  // --- Main Invitation Pages (Wedding + Reception at '/' or '/wedding', Reception Only at '/reception') ---
  if (
    urlPath === '/' ||
    urlPath === '/index.html' ||
    urlPath === '/wedding' ||
    urlPath === '/wedding/' ||
    urlPath === '/reception' ||
    urlPath === '/reception/'
  ) {
    const indexPath = path.join(ROOT, 'index.html');
    return fs.readFile(indexPath, 'utf8', (err, html) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Failed to load index.html');
      }
      const defaults = readJsonSafe(DEFAULT_CONFIG_FILE, {});
      const isReception = urlPath === '/reception' || urlPath === '/reception/';
      const injected = html.replace(
        '<!--SITE_DATA_SCRIPT-->',
        `<script>window.__INVITE_MODE__=${JSON.stringify(isReception ? 'reception' : 'full')};window.__SITE_DATA__=${safeScriptJson(defaults)};</script>`
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(injected);
    });
  }

  // --- Static Assets ---
  let decoded = '';
  try {
    decoded = decodeURIComponent(urlPath);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Bad Request');
  }

  const safePath = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  const topSegment = safePath.split(/[/\\]/)[0];
  if (!safePath || BLOCKED_FILES.has(safePath) || topSegment === 'node_modules' || topSegment.startsWith('.')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not Found');
  }

  const filePath = path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    const range = req.headers.range;
    if (range && (ext === '.mp3' || ext === '.wav' || ext === '.ogg')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
      });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control':
        ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json'
          ? 'no-store'
          : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Jasmine Green wedding site running at http://0.0.0.0:${PORT} (Admin at /admin)`);
});
