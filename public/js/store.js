import { demoApi } from './api.js';

let storeConfig = null;

export async function loadStoreConfig() {
  if (storeConfig) return storeConfig;
  try {
    storeConfig = await demoApi('/api/config');
  } catch {
    storeConfig = {
      success: true,
      storeName: 'Partner Store',
      storeTagline: 'Powered by Areza fulfillment',
    };
  }
  return storeConfig;
}

export function applyDocumentTitle(suffix) {
  const base = storeConfig?.storeName || document.querySelector('[data-store-name]')?.textContent || 'Store';
  document.title = suffix ? `${suffix} · ${base}` : base;
}