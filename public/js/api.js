import { apiErrorMessage } from './utils.js';
import { beginFetch, endFetch } from './ui.js';

let configCache = null;

export async function loadDemoConfig() {
  if (configCache) return configCache;
  beginFetch();
  let res;
  try {
    res = await fetch('/api/config');
  } finally {
    endFetch();
  }
  const body = await res.json();
  configCache = { ...body, ok: res.ok };
  return configCache;
}

/**
 * @param {string} path
 * @param {RequestInit} [init]
 */
export async function demoApi(path, init = {}) {
  beginFetch();
  let response;
  try {
    response = await fetch(path, {
      headers: { Accept: 'application/json', ...(init.headers || {}) },
      ...init,
    });
  } catch (err) {
    endFetch();
    throw err;
  }
  endFetch();
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = { success: false, error: 'Non-JSON response' };
  }
  if (!response.ok || body.success === false) {
    const details = apiErrorMessage(response, body);
    if (body.guidance && details.hints) {
      details.hints = [body.guidance, ...details.hints];
    } else if (body.guidance) {
      details.hints = [body.guidance];
    }
    const err = new Error(details.body || details.title);
    err.details = details;
    err.status = response.status;
    err.body = body;
    throw err;
  }
  return body;
}