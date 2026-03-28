/**
 * CPQ Profitability Analyzer — Start Script
 * Loads configuration, validates environments, starts the proxy server.
 */

'use strict';

require('dotenv').config();

const fs   = require('fs');
const path = require('path');

// ── Validate Node version ────────────────────────────────────────────────────
const [major] = process.versions.node.split('.').map(Number);
if (major < 18) {
  console.error('\n  [ERROR] Node.js 18 or higher is required.');
  console.error('  Current version: ' + process.version);
  console.error('  Download: https://nodejs.org\n');
  process.exit(1);
}

// ── Load and validate environments.json ──────────────────────────────────────
const envFile = path.join(__dirname, 'environments.json');
if (!fs.existsSync(envFile)) {
  console.error('\n  [ERROR] environments.json not found.');
  console.error('  Create it based on the example in README.md\n');
  process.exit(1);
}

let environments;
try {
  environments = JSON.parse(fs.readFileSync(envFile, 'utf8'));
} catch (e) {
  console.error('\n  [ERROR] environments.json is not valid JSON: ' + e.message + '\n');
  process.exit(1);
}

if (!Array.isArray(environments) || environments.length === 0) {
  console.error('\n  [ERROR] environments.json must be a non-empty array.\n');
  process.exit(1);
}

const required = ['name', 'host', 'realm', 'clientId'];
environments.forEach((env, i) => {
  required.forEach(k => {
    if (!env[k]) {
      console.error(`\n  [ERROR] environments.json entry ${i}: missing field "${k}"\n`);
      process.exit(1);
    }
  });
});

// ── Configuration ─────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '8765', 10);

// ── Print banner ──────────────────────────────────────────────────────────────
console.log('');
console.log('  ================================================');
console.log('   CPQ Profitability Analyzer  |  Proxy Server');
console.log('  ================================================');
console.log('');
console.log('  Environments loaded: ' + environments.length);
environments.forEach(e => console.log('    · ' + e.name + ' → ' + e.host));
console.log('');

// ── Start proxy server ────────────────────────────────────────────────────────
// Pass environments to the proxy so it can serve them to the UI
process.env.CPQ_ENVIRONMENTS = JSON.stringify(environments);
process.env.CPQ_PORT         = String(PORT);

require('./proxy_server');
