import { escapeHtml, setActiveNav } from './utils.js';
import { loadStoreConfig, applyDocumentTitle } from './store.js';
import './cart.js';

/**
 * @param {{ pageTitle?: string, mainClass?: string }} [opts]
 */
export async function initLayout(opts = {}) {
  const cfg = await loadStoreConfig();
  const name = cfg.storeName || 'Partner Store';
  const tagline = cfg.storeTagline || '';

  document.querySelectorAll('[data-store-name]').forEach((el) => {
    el.textContent = name;
  });
  document.querySelectorAll('[data-store-tagline]').forEach((el) => {
    el.textContent = tagline;
  });

  const brand = document.querySelector('.brand');
  if (brand && !brand.dataset.bound) {
    brand.dataset.bound = '1';
    brand.textContent = name;
    brand.setAttribute('aria-label', `${name} home`);
  }

  const footerNote = document.querySelector('[data-footer-trust]');
  if (footerNote) {
    footerNote.innerHTML = escapeHtml(
      cfg.fulfillmentMessage
        || 'Orders are fulfilled and collected by Areza via the Partner API — secure checkout on Stripe.',
    );
  }

  if (opts.pageTitle) applyDocumentTitle(opts.pageTitle);
  setActiveNav();
}

export function renderSiteHeader(activePath) {
  return `
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="/" data-store-name>Partner Store</a>
      <nav class="nav" aria-label="Primary">
        <a href="/" data-nav="/">Home</a>
        <a href="/catalog.html" data-nav="/catalog.html">Shop</a>
        <a href="/cart.html" data-nav="/cart.html">Cart (<span data-cart-count>0</span>)</a>
        <a href="/orders.html" data-nav="/orders.html">Orders</a>
      </nav>
    </div>
  </header>`;
}

export function renderSiteFooter() {
  return `
  <footer class="site-footer">
    <div class="footer-grid">
      <div>
        <strong data-store-name>Partner Store</strong>
        <p class="meta" data-store-tagline></p>
        <p class="meta" data-footer-trust></p>
      </div>
      <div class="footer-links">
        <a href="/catalog.html">Shop all</a>
        <a href="/orders.html">Track order</a>
        <a href="https://developers.arezaportal.com" target="_blank" rel="noopener">Partner API docs</a>
      </div>
    </div>
    <p class="footer-legal">Reference storefront · MIT · Rebrand with <code>STORE_NAME</code> / <code>STORE_TAGLINE</code></p>
  </footer>`;
}