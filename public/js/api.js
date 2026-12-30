import { apiErrorMessage } from './utils.js';

let configCache = null;

export async function loadDemoConfig() {
  if (configCache) return configCache;
  const res = await fetch('/api/config');
  const body = await res.json();
  configCache = { ...body, ok: res.ok };
  return configCache;
}

export function applyMarkup(partnerAmount, markupPercent) {
  const base = Number(partnerAmount);
  const pct = Number(markupPercent);
  if (!Number.isFinite(base)) return null;
  const factor = 1 + (Number.isFinite(pct) ? pct : 0) / 100;
  return Math.round(base * factor * 100) / 100;
}

/**
 * @param {string} path
 * @param {RequestInit} [init]
 */
export async function demoApi(path, init = {}) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json', ...(init.headers || {}) },
    ...init,
  });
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