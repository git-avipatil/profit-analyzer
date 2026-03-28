/**
 * CPQ Profitability Analyzer — CORS Proxy + Static File Server
 *
 * Routes:
 *   GET  /                        → serves public/cpq.html
 *   GET  /environments            → returns environments.json as JSON
 *   ANY  /api/*                   → proxies to https://{X-Target-Host}/* (strips CORS)
 *   ANY  /keycloak/*              → proxies to https://{X-Target-Host}/keycloak/*
 *   GET  /public/*                → serves static files from ./public/
 *
 * Environment selection:
 *   The browser sends X-Target-Host, X-KC-Realm, X-KC-Client headers with every
 *   API and Keycloak request. The proxy uses these to route to the correct server.
 *   This allows multi-environment support without restarting the proxy.
 */

'use strict';

const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');

const PORT         = parseInt(process.env.CPQ_PORT || process.env.PORT || '8765', 10);
const PUBLIC_DIR   = path.join(__dirname, 'public');
const ENVIRONMENTS = JSON.parse(process.env.CPQ_ENVIRONMENTS || '[]');

const MIME = {
  '.html' : 'text/html; charset=utf-8',
  '.js'   : 'text/javascript',
  '.css'  : 'text/css',
  '.json' : 'application/json',
  '.png'  : 'image/png',
  '.ico'  : 'image/x-icon',
  '.svg'  : 'image/svg+xml',
};

const CORS = {
  'Access-Control-Allow-Origin'  : '*',
  'Access-Control-Allow-Methods' : 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'Access-Control-Allow-Headers' : [
    'Authorization', 'Content-Type', 'Accept',
    'X-Target-Host', 'X-KC-Realm', 'X-KC-Client',
    'X-Requested-With',
  ].join(', '),
  'Access-Control-Max-Age': '86400',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' });
  res.end(body);
}

function sendError(res, status, message) {
  sendJSON(res, status, { error: message });
}

function proxyRequest(req, res, targetHost, targetPath) {
  const opts = {
    hostname           : targetHost,
    port               : 443,
    path               : targetPath,
    method             : req.method,
    headers            : {},
    rejectUnauthorized : false, // allow self-signed certs on dev/staging servers
  };

  // Copy headers from client, but strip those that expose localhost origin
  const skipHeaders = new Set([
    'host', 'origin', 'referer',
    'x-target-host', 'x-kc-realm', 'x-kc-client',
  ]);
  for (const [k, v] of Object.entries(req.headers)) {
    if (!skipHeaders.has(k.toLowerCase())) {
      opts.headers[k] = v;
    }
  }
  opts.headers['host'] = targetHost;

  console.log('  PROXY  ' + req.method + ' https://' + targetHost + targetPath);

  const proxyReq = https.request(opts, proxyRes => {
    // Merge CORS headers into response, overriding any from the target
    const headers = { ...proxyRes.headers };
    delete headers['access-control-allow-origin'];
    delete headers['access-control-allow-headers'];
    delete headers['access-control-allow-methods'];
    Object.assign(headers, CORS);

    res.writeHead(proxyRes.statusCode, headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', err => {
    console.error('  PROXY ERROR:', err.message);
    if (!res.headersSent) {
      sendError(res, 502, 'Proxy error: ' + err.message);
    }
  });

  req.pipe(proxyReq, { end: true });
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      console.log('  404    ' + path.basename(filePath));
      res.writeHead(404);
      res.end('Not found: ' + path.basename(filePath));
      return;
    }
    const ext  = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'text/plain';
    console.log('  FILE   ' + path.basename(filePath));
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

// ── Request handler ───────────────────────────────────────────────────────────

const server = http.createServer((req, res) => {

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  const url = req.url || '/';

  // ── /environments — return loaded environments to the UI ─────────────────
  if (url === '/environments' || url === '/environments/') {
    console.log('  ENV    /environments (' + ENVIRONMENTS.length + ' entries)');
    sendJSON(res, 200, ENVIRONMENTS);
    return;
  }

  // ── /api/* — proxy to Comviva quote-management-service ───────────────────
  if (url.startsWith('/api/')) {
    const targetHost = req.headers['x-target-host'];
    if (!targetHost) {
      sendError(res, 400, 'Missing X-Target-Host header. Select an environment in the UI.');
      return;
    }
    // Validate host is in our known environments
    const known = ENVIRONMENTS.some(e => e.host === targetHost);
    if (!known) {
      sendError(res, 403, 'Unknown target host: ' + targetHost);
      return;
    }
    const targetPath = url.slice(4); // strip /api, keep leading /
    proxyRequest(req, res, targetHost, targetPath);
    return;
  }

  // ── /keycloak/* — proxy to Keycloak token endpoint ───────────────────────
  if (url.startsWith('/keycloak/')) {
    const targetHost = req.headers['x-target-host'];
    if (!targetHost) {
      sendError(res, 400, 'Missing X-Target-Host header.');
      return;
    }
    const known = ENVIRONMENTS.some(e => e.host === targetHost);
    if (!known) {
      sendError(res, 403, 'Unknown target host: ' + targetHost);
      return;
    }
    // /keycloak/* → /keycloak/* on target (path preserved as-is)
    proxyRequest(req, res, targetHost, url);
    return;
  }

  // ── Static files from /public/ ────────────────────────────────────────────
  let filePath;
  if (url === '/' || url === '/index.html') {
    filePath = path.join(PUBLIC_DIR, 'cpq.html');
  } else {
    // Strip query string
    const cleanUrl = url.split('?')[0];
    filePath = path.join(PUBLIC_DIR, cleanUrl);
    // Security: prevent directory traversal
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
  }

  serveFile(res, filePath);
});

// ── Error handler ─────────────────────────────────────────────────────────────
server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error('');
    console.error('  [ERROR] Port ' + PORT + ' is already in use.');
    console.error('  Change PORT in your .env file and restart.\n');
  } else {
    console.error('  [ERROR] Server error:', err.message);
  }
  process.exit(1);
});

// ── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, '127.0.0.1', () => {
  console.log('  Proxy running at http://localhost:' + PORT);
  console.log('');
  console.log('  Open in browser → http://localhost:' + PORT);
  console.log('');
  console.log('  Press Ctrl+C to stop.');
  console.log('');
});
