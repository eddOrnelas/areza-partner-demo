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
    footerNote.textContent = cfg.fulfillmentMessage
      || 'Orders are fulfilled and shipped by Areza. You pay securely through Stripe checkout.';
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
        <a href="/shop" data-nav="/shop">Shop</a>
        <a href="/cart" data-nav="/cart">Cart (<span data-cart-count>0</span>)</a>
        <a href="/orders" data-nav="/orders">Orders</a>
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
        <a href="/shop">Shop all</a>
        <a href="/orders.html">Track order</a>
        <a href="https://developers.arezaportal.com" target="_blank" rel="noopener">Developer documentation</a>
      </div>
    </div>
    <p class="footer-legal">Partner storefront demo · MIT license</p>
  </footer>`;
}