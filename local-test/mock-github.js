#!/usr/bin/env node
/* =========================================================
   local-test/mock-github.js — سيرفر تجريبي محلي (مش جزء من الموقع).

   الهدف: تجربة الموقع كامل على جهازك قبل رفعه على GitHub، بما في ذلك
   حفظ التعديلات، من غير ما تلمس GitHub خالص.

   التشغيل:
       node local-test/mock-github.js
   وبعدها افتح:
       http://localhost:8787

   توكن التجربة: local-dev-token
   السيرفر بيقرا ويكتب على نفس ملفات المشروع (data/kpi.json و data/config.json).
   ========================================================= */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const DEV_TOKEN = process.env.DEV_TOKEN || 'local-dev-token';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({ 'Cache-Control': 'no-store' }, headers || {}));
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });
}

function safeJoin(relative) {
  const target = path.resolve(ROOT, '.' + path.posix.normalize('/' + relative));
  if (!target.startsWith(ROOT)) return null;
  return target;
}

function fileSha(buffer) {
  return crypto.createHash('sha1').update(buffer).digest('hex');
}

function serveStatic(req, res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath.replace(/^\//, ''));
  const file = safeJoin(rel);
  if (!file) return send(res, 403, 'forbidden');
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'not found');
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  });
}

function handleContents(req, res, urlPath, body) {
  // /api/repos/:owner/:repo/contents/:path
  const match = urlPath.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/);
  if (!match) return sendJson(res, 404, { message: 'Not Found' });

  const relPath = decodeURIComponent(match[3]).replace(/\/+$/, '');
  const file = safeJoin(relPath);
  if (!file) return sendJson(res, 400, { message: 'Bad path' });

  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();

  if (req.method === 'GET') {
    // زي GitHub: توكن غلط = 401 حتى في القراءة
    if (auth && token !== DEV_TOKEN) {
      return sendJson(res, 401, { message: 'Bad credentials' });
    }
    fs.readFile(file, (err, buffer) => {
      if (err) return sendJson(res, 404, { message: 'Not Found' });
      sendJson(res, 200, {
        name: path.basename(file),
        path: relPath,
        sha: fileSha(buffer),
        size: buffer.length,
        encoding: 'base64',
        content: buffer.toString('base64').replace(/(.{60})/g, '$1\n'),
      });
    });
    return;
  }

  if (req.method === 'PUT') {
    if (token !== DEV_TOKEN) {
      return sendJson(res, 401, { message: 'Bad credentials (توكن التجربة هو local-dev-token)' });
    }
    let payload;
    try {
      payload = JSON.parse(body || '{}');
    } catch (e) {
      return sendJson(res, 400, { message: 'Bad JSON' });
    }
    if (!payload.content) return sendJson(res, 422, { message: 'content مطلوب' });

    fs.readFile(file, (err, current) => {
      const exists = !err;
      const currentSha = exists ? fileSha(current) : null;
      if (exists && payload.sha && payload.sha !== currentSha) {
        return sendJson(res, 409, { message: 'sha mismatch (conflict)' });
      }
      const buffer = Buffer.from(String(payload.content), 'base64');
      fs.mkdir(path.dirname(file), { recursive: true }, (mkErr) => {
        if (mkErr) return sendJson(res, 500, { message: mkErr.message });
        fs.writeFile(file, buffer, (writeErr) => {
          if (writeErr) return sendJson(res, 500, { message: writeErr.message });
          console.log(`[mock] ${req.method} ${relPath} (${buffer.length} bytes) — ${payload.message || ''}`);
          sendJson(res, exists ? 200 : 201, {
            content: { path: relPath, sha: fileSha(buffer) },
            commit: { message: payload.message || '' },
          });
        });
      });
    });
    return;
  }

  sendJson(res, 405, { message: 'Method Not Allowed' });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  if (req.method === 'OPTIONS') return send(res, 204, '');

  if (urlPath.startsWith('/api/')) {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) req.destroy();
    });
    req.on('end', () => handleContents(req, res, urlPath, body));
    return;
  }

  serveStatic(req, res, urlPath);
});

server.listen(PORT, () => {
  console.log(`سيرفر تجريبي على http://localhost:${PORT}`);
  console.log(`توكن التجربة: ${DEV_TOKEN}`);
  console.log(`بيقرا ويكتب على: ${ROOT}`);
});
