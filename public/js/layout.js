import { escapeHtml, setActiveNav, formatMoney } from './utils.js';
import { loadStoreConfig, applyDocumentTitle } from './store.js';
import { readCart, cartTotals, removeLine } from './cart.js';
import { initNavigationProgress, initImageFadeIn, showToast } from './ui.js';
import './cart.js';

const PROMO_DEFAULT = 'Free shipping on qualifying orders · Fulfilled by Areza';

/**
 * @param {{ pageTitle?: string, mainClass?: string, skipChrome?: boolean }} [opts]
 */
export async function initLayout(opts = {}) {
  initNavigationProgress();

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

  const isAdmin = window.location.pathname.replace(/\/$/, '') === '/admin'
    || window.location.pathname.includes('admin.html');

  if (!opts.skipChrome && !isAdmin) {
    mountStoreChrome(name, tagline);
  } else if (isAdmin) {
    scrubCustomerOrdersNav();
  }

  if (opts.pageTitle) applyDocumentTitle(opts.pageTitle);
  setActiveNav();
  initImageFadeIn();
}

function scrubCustomerOrdersNav() {
  document.querySelectorAll('.nav a[href="/orders"], .nav a[href="/orders.html"]').forEach((a) => a.remove());
}

/** @param {HTMLElement} header */
function bindHeaderSearch(header) {
  if (header.dataset.searchBound === '1') return;
  header.dataset.searchBound = '1';
  const params = new URLSearchParams(window.location.search);
  const headerSearch = header.querySelector('.header-search input');
  if (headerSearch && params.get('search')) headerSearch.value = params.get('search');
  header.querySelector('#header-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = headerSearch?.value?.trim() || '';
    const btn = header.querySelector('#header-search-btn');
    if (btn instanceof HTMLButtonElement) {
      btn.disabled = true;
      btn.classList.add('is-loading');
    }
    window.location.href = q ? `/shop?search=${encodeURIComponent(q)}` : '/shop';
  });
}

function bindNewsletterForm() {
  const form = document.querySelector('#newsletter-form');
  if (!form || form.dataset.bound === '1') return;
  form.dataset.bound = '1';
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn instanceof HTMLButtonElement) btn.disabled = true;
    showToast('Thanks — newsletter is demo-only.', 'info');
    e.target.reset();
    if (btn instanceof HTMLButtonElement) btn.disabled = false;
  });
}

function mountStoreChrome(storeName, tagline) {
  if (document.body.dataset.storeChrome === '1') return;
  document.body.dataset.storeChrome = '1';

  scrubCustomerOrdersNav();

  if (!document.querySelector('.promo-bar')) {
    const promo = document.createElement('div');
    promo.className = 'promo-bar';
    promo.innerHTML = `<p>${escapeHtml(PROMO_DEFAULT)}</p><a href="/shop" class="promo-link">Shop now</a>`;
    const header = document.querySelector('.site-header');
    if (header) header.before(promo);
    else document.body.prepend(promo);
  }

  const header = document.querySelector('.site-header');
  if (header) {
    if (!header.querySelector('.header-stack')) {
      header.innerHTML = `
    <div class="header-stack">
      <div class="header-inner header-main">
        <a class="brand" href="/" data-store-name>${escapeHtml(storeName)}</a>
        <form class="header-search" id="header-search-form" role="search" action="/shop" method="get">
          <input type="search" name="search" placeholder="Search products…" aria-label="Search products">
          <button type="submit" class="btn btn-small" id="header-search-btn">Search</button>
        </form>
        <nav class="nav nav-actions" aria-label="Primary">
          <a href="/" data-nav="/">Home</a>
          <a href="/shop" data-nav="/shop">Shop</a>
          <button type="button" class="cart-drawer-toggle" id="cart-drawer-toggle" aria-label="Open cart preview" aria-expanded="false">
            Cart (<span data-cart-count>0</span>)
          </button>
          <a href="/cart" data-nav="/cart" class="nav-cart-link">Cart page</a>
        </nav>
      </div>
    </div>`;
    }
    bindHeaderSearch(header);
  }

  let footer = document.querySelector('.site-footer');
  if (!footer) {
    footer = document.createElement('footer');
    footer.className = 'site-footer';
    const main = document.querySelector('main');
    if (main?.parentNode) main.after(footer);
    else document.body.appendChild(footer);
  }
  if (!footer.querySelector('.footer-columns')) {
    footer.innerHTML = renderSiteFooterInner();
  }
  bindNewsletterForm();

  ensureCartDrawer();
  window.addEventListener('cart-updated', (e) => {
    refreshCartDrawer();
    const detail = e instanceof CustomEvent ? e.detail : null;
    if (detail?.toast) showToast(detail.toast, detail.variant || 'success');
  });
  document.querySelector('#cart-drawer-toggle')?.addEventListener('click', () => toggleCartDrawer(true));
  document.querySelector('#cart-drawer-close')?.addEventListener('click', () => toggleCartDrawer(false));
  document.querySelector('.cart-drawer-backdrop')?.addEventListener('click', () => toggleCartDrawer(false));
  refreshCartDrawer();
}

function renderSiteFooterInner() {
  return `
    <div class="footer-columns">
      <div class="footer-col">
        <strong data-store-name>Partner Store</strong>
        <p class="meta" data-store-tagline></p>
        <p class="meta" data-footer-trust></p>
      </div>
      <div class="footer-col">
        <strong>Shop</strong>
        <a href="/shop">All products</a>
        <a href="/cart">Your cart</a>
      </div>
      <div class="footer-col">
        <strong>Support</strong>
        <span class="meta">Returns accepted per partner policy</span>
        <span class="meta">Shipping calculated at checkout</span>
        <a href="/admin" data-no-progress>Store admin (orders)</a>
      </div>
      <div class="footer-col footer-newsletter">
        <strong>Newsletter</strong>
        <p class="meta">Product updates — demo only, no mail sent.</p>
        <form class="newsletter-form" id="newsletter-form">
          <input type="email" name="email" placeholder="you@example.com" aria-label="Email" required>
          <button type="submit" class="btn btn-small">Subscribe</button>
        </form>
      </div>
    </div>
    <div class="trust-strip footer-trust-strip" aria-label="Store guarantees">
      <span>Secure Stripe checkout</span>
      <span>Areza fulfillment</span>
      <span>Easy returns</span>
    </div>
    <p class="footer-legal">Partner storefront demo · MIT license · <a href="https://developers.arezaportal.com" target="_blank" rel="noopener">Developer docs</a></p>`;
}

function ensureCartDrawer() {
  if (document.querySelector('#cart-drawer')) return;
  const drawer = document.createElement('aside');
  drawer.id = 'cart-drawer';
  drawer.className = 'cart-drawer';
  drawer.setAttribute('aria-hidden', 'true');
  drawer.innerHTML = `
    <div class="cart-drawer-backdrop" tabindex="-1"></div>
    <div class="cart-drawer-panel" role="dialog" aria-label="Cart preview">
      <header class="cart-drawer-head">
        <h2>Your cart</h2>
        <button type="button" class="secondary btn-small" id="cart-drawer-close">Close</button>
      </header>
      <div id="cart-drawer-body" class="cart-drawer-body"></div>
      <footer class="cart-drawer-foot">
        <div id="cart-drawer-total" class="meta"></div>
        <a class="btn" href="/cart">View cart</a>
        <a class="btn secondary" href="/checkout">Checkout</a>
      </footer>
    </div>`;
  document.body.appendChild(drawer);
}

function toggleCartDrawer(open) {
  const drawer = document.querySelector('#cart-drawer');
  const toggle = document.querySelector('#cart-drawer-toggle');
  if (!drawer) return;
  drawer.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  toggle?.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) refreshCartDrawer();
}

function refreshCartDrawer() {
  const body = document.querySelector('#cart-drawer-body');
  const totalEl = document.querySelector('#cart-drawer-total');
  if (!body) return;
  const lines = readCart();
  if (!lines.length) {
    body.innerHTML = '<p class="meta empty-inline">Your cart is empty.</p>';
    if (totalEl) totalEl.textContent = '';
    return;
  }
  const totals = cartTotals(lines);
  body.innerHTML = `<ul class="cart-drawer-list">
    ${lines.map((line) => `
      <li>
        <div class="cart-drawer-line">
          <span class="cart-drawer-name">${escapeHtml(line.name)}</span>
          <span class="meta">${line.qty} × ${formatMoney(line.retailUnitPrice ?? line.partnerUnitPrice ?? 0, line.currency)}</span>
        </div>
        <button type="button" class="linkish" data-drawer-remove="${escapeHtml(line.slugOrId)}">Remove</button>
      </li>
    `).join('')}
  </ul>`;
  if (totalEl) totalEl.textContent = `Subtotal: ${formatMoney(totals.subtotal, totals.currency)}`;

  body.querySelectorAll('[data-drawer-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      removeLine(btn.getAttribute('data-drawer-remove'));
    });
  });
}

export function renderSiteHeader() {
  return '';
}

export function renderSiteFooter() {
  return renderSiteFooterInner();
}