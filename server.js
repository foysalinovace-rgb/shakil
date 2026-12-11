const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'site-data.json');
const DEFAULT_CONFIG_FILE = path.join(DATA_DIR, 'default-site-data.json');
const RSVPS_FILE = path.join(DATA_DIR, 'rsvps.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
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

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeScriptJson(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

const server = http.createServer(async (req, res) => {
  const rawUrl = req.url || '/';
  const qIdx = rawUrl.indexOf('?');
  const urlPath = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);
  const query = new URLSearchParams(qIdx === -1 ? '' : rawUrl.slice(qIdx + 1));

  // --- API Routes ---
  if (urlPath === '/api/config' && req.method === 'GET') {
    const config = readJsonSafe(CONFIG_FILE, readJsonSafe(DEFAULT_CONFIG_FILE, {}));
    return sendJson(res, 200, config);
  }

  if (urlPath === '/api/config' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const next = JSON.parse(raw);
      if (!next || typeof next !== 'object' || Array.isArray(next)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid configuration object' });
      }
      const current = readJsonSafe(CONFIG_FILE, readJsonSafe(DEFAULT_CONFIG_FILE, {}));
      const merged = { ...current, ...next };
      writeJsonSafe(CONFIG_FILE, merged);
      return sendJson(res, 200, { ok: true, config: merged });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (urlPath === '/api/config/reset' && req.method === 'POST') {
    const defaults = readJsonSafe(DEFAULT_CONFIG_FILE, {});
    writeJsonSafe(CONFIG_FILE, defaults);
    return sendJson(res, 200, { ok: true, config: defaults });
  }

  if (urlPath === '/api/rsvps' && req.method === 'GET') {
    const list = readJsonSafe(RSVPS_FILE, []);
    return sendJson(res, 200, list);
  }

  if (urlPath === '/api/rsvps' && req.method === 'POST') {
    try {
      const raw = await readBody(req, 1024 * 1024);
      const entry = JSON.parse(raw);
      const list = readJsonSafe(RSVPS_FILE, []);
      const record = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: String(entry.name || '').slice(0, 200),
        attending: Boolean(entry.attending),
        guests: entry.attending ? Math.max(1, Math.min(20, Number(entry.guests) || 1)) : 0,
        message: String(entry.message || '').slice(0, 1000),
        submittedAt: entry.submittedAt || new Date().toISOString(),
      };
      list.unshift(record);
      writeJsonSafe(RSVPS_FILE, list);
      return sendJson(res, 200, { ok: true, record });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (urlPath === '/api/rsvps' && req.method === 'DELETE') {
    const id = query.get('id');
    const list = readJsonSafe(RSVPS_FILE, []);
    const next = id ? list.filter((item) => item.id !== id) : list;
    writeJsonSafe(RSVPS_FILE, next);
    return sendJson(res, 200, { ok: true, list: next });
  }

  if (urlPath === '/api/upload' && req.method === 'POST') {
    try {
      const raw = await readBody(req, 25 * 1024 * 1024);
      const { filename, dataUrl, kind } = JSON.parse(raw);
      const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
      if (!match) {
        return sendJson(res, 400, { ok: false, error: 'Invalid base64 data URL' });
      }
      const ext = (path.extname(filename || '') || (kind === 'audio' ? '.mp3' : '.webp')).toLowerCase();
      const allowedExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp3', '.wav', '.ogg'];
      if (!allowedExt.includes(ext)) {
        return sendJson(res, 400, { ok: false, error: 'Unsupported file type' });
      }
      const safeBase = path
        .basename(filename || 'upload', ext)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);
      const outName = `${Date.now()}-${safeBase}${ext}`;
      const subDir = kind === 'audio' ? path.join('music', 'uploads') : path.join('images', 'uploads');
      const destDir = path.join(ROOT, subDir);
      fs.mkdirSync(destDir, { recursive: true });
      fs.writeFileSync(path.join(destDir, outName), Buffer.from(match[2], 'base64'));
      const publicUrl = `/${subDir.replace(/\\/g, '/')}/${outName}`;
      return sendJson(res, 200, { ok: true, url: publicUrl });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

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

  // --- Main Invitation Page (inject current site-data.json synchronously) ---
  if (urlPath === '/' || urlPath === '/index.html') {
    const indexPath = path.join(ROOT, 'index.html');
    return fs.readFile(indexPath, 'utf8', (err, html) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Failed to load index.html');
      }
      const config = readJsonSafe(CONFIG_FILE, readJsonSafe(DEFAULT_CONFIG_FILE, {}));
      const injected = html.replace(
        '<!--SITE_DATA_SCRIPT-->',
        `<script>window.__SITE_DATA__=${safeScriptJson(config)};</script>`
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(injected);
    });
  }

  // --- Static Assets ---
  let safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  const filePath = path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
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
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-store' : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Jasmine Green wedding site running at http://localhost:${PORT} (Admin at http://localhost:${PORT}/admin)`);
});
