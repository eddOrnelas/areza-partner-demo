#!/usr/bin/env node
/**
 * HTTP smoke checks for storefront routes (server must be running).
 */
const http = require('http');
const { URL } = require('url');

const BASE = process.env.SMOKE_BASE || 'http://127.0.0.1:3000';

/** @param {string} path */
function get(path) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const req = http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.setTimeout(8000, () => {
      req.destroy();
      reject(new Error(`timeout ${path}`));
    });
  });
}

async function main() {
  const checks = [
    { path: '/', expect: 200, includes: 'Featured products' },
    { path: '/shop', expect: 200, includes: 'product-grid' },
    { path: '/api/health', expect: 200, includes: '"success"' },
    { path: '/orders', expect: 302, location: '/admin' },
    { path: '/admin', expect: 200, includes: 'admin-root' },
  ];

  for (const check of checks) {
    const res = await get(check.path);
    if (res.status !== check.expect) {
      throw new Error(`${check.path}: expected ${check.expect}, got ${res.status}`);
    }
    if (check.includes && !res.body.includes(check.includes)) {
      throw new Error(`${check.path}: body missing ${check.includes}`);
    }
    if (check.location) {
      const loc = res.headers.location || '';
      if (!loc.includes(check.location)) {
        throw new Error(`${check.path}: expected redirect to ${check.location}, got ${loc}`);
      }
    }
  }
  console.log('smoke-routes: OK');
}

main().catch((err) => {
  console.error('smoke-routes: FAIL', err.message);
  process.exit(1);
});