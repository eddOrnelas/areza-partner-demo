import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  getQueryParam,
  hasPartnerPrice,
  isOutOfStock,
  packagingLabel,
  PRICE_ON_REQUEST,
  renderAlert,
  stockBadge,
  stripHtmlToParagraphs,
  displayUnitPrice,
} from './utils.js';
import { saleReadyBadge } from './product-cards.js';
import './cart.js';
import { addToCart } from './cart.js';
import { initImageFadeIn, renderBreadcrumbs, setButtonLoading } from './ui.js';

const container = document.querySelector('#product-detail');
const alerts = document.querySelector('#alerts');
const breadcrumbHost = document.querySelector('#breadcrumb-host');

/** @type {object|null} */
let selectedSellable = null;
/** @type {object|null} */
let currentProduct = null;

function galleryHtml(images) {
  const list = (images || []).filter(Boolean);
  if (!list.length) return '<div class="img-placeholder detail-placeholder" aria-hidden="true"></div>';
  const main = list[0];
  const thumbs = list
    .map((src, i) => `<button type="button" class="thumb ${i === 0 ? 'active' : ''}" data-src="${escapeHtml(src)}" aria-label="Image ${i + 1}"><img src="${escapeHtml(src)}" alt="" loading="lazy"></button>`)
    .join('');
  return `
    <div class="gallery">
      <img class="detail-image" id="gallery-main" src="${escapeHtml(main)}" alt="" loading="lazy">
      ${list.length > 1 ? `<div class="gallery-thumbs">${thumbs}</div>` : ''}
    </div>`;
}

function sellableOptions(product) {
  const variants = product.variants || [];
  if (!variants.length) {
    return [{ id: product.slug || product.id, label: product.name, entity: product, packaging: product.packaging }];
  }
  return variants.map((v) => ({
    id: v.slug || v.id,
    label: v.name || packagingLabel(v.packaging) || v.slug,
    entity: v,
    packaging: v.packaging,
  }));
}

function updateBuyPanel() {
  const panel = document.querySelector('#buy-panel');
  if (!panel || !selectedSellable) return;
  const priceEl = panel.querySelector('[data-price]');
  const stockEl = panel.querySelector('[data-stock]');
  const addBtn = panel.querySelector('#add-to-cart');
  if (priceEl) {
    priceEl.textContent = displayUnitPrice(selectedSellable);
    priceEl.classList.toggle('price-on-request', !hasPartnerPrice(selectedSellable));
  }
  if (stockEl) {
    stockEl.innerHTML = `${stockBadge(selectedSellable.availability)} ${saleReadyBadge(selectedSellable)}`;
  }
  if (addBtn) {
    const disabled = isOutOfStock(selectedSellable.availability) || !hasPartnerPrice(selectedSellable);
    addBtn.disabled = disabled;
    if (isOutOfStock(selectedSellable.availability)) {
      addBtn.title = 'Out of stock';
    } else if (!hasPartnerPrice(selectedSellable)) {
      addBtn.title = PRICE_ON_REQUEST;
    } else {
      addBtn.removeAttribute('title');
    }
  }
  syncStickyBar();
}

function syncStickyBar() {
  const bar = document.querySelector('#sticky-atc');
  if (!bar || !currentProduct || !selectedSellable) return;
  const price = bar.querySelector('[data-sticky-price]');
  const btn = bar.querySelector('#sticky-add');
  if (price) price.textContent = displayUnitPrice(selectedSellable);
  if (btn) {
    btn.disabled = isOutOfStock(selectedSellable.availability) || !hasPartnerPrice(selectedSellable);
  }
}

function mountStickyBar(product) {
  if (document.querySelector('#sticky-atc')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="sticky-atc" class="sticky-atc" aria-hidden="true">
      <div class="sticky-atc-inner">
        <div class="sticky-atc-info">
          <strong>${escapeHtml(product.name)}</strong>
          <span data-sticky-price class="meta"></span>
        </div>
        <button type="button" class="btn" id="sticky-add">Add to cart</button>
      </div>
    </div>`);
  const el = document.querySelector('#sticky-atc');
  el?.querySelector('#sticky-add')?.addEventListener('click', () => {
    document.querySelector('#add-to-cart')?.click();
  });
  const buyPanel = document.querySelector('#buy-panel');
  if (buyPanel && el) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        el.classList.toggle('visible', !entry.isIntersecting);
        el.setAttribute('aria-hidden', entry.isIntersecting ? 'true' : 'false');
      },
      { threshold: 0, rootMargin: '-80px 0px 0px 0px' },
    );
    observer.observe(buyPanel);
  }
  syncStickyBar();
}

async function render() {
  const slug = getQueryParam('slug') || getQueryParam('id');
  if (!slug) {
    container.innerHTML = '<div class="empty-state">Missing product identifier in URL.</div>';
    return;
  }

  container.innerHTML = '<div class="detail-skeleton"><div class="skeleton skeleton-img detail-placeholder"></div><div><div class="skeleton skeleton-line w80"></div><div class="skeleton skeleton-line w60"></div></div></div>';
  alerts.innerHTML = '';

  try {
    const data = await demoApi(`/api/catalog/products/${encodeURIComponent(slug)}`);
    const product = data.product;
    currentProduct = product;
    const options = sellableOptions(product);
    selectedSellable = options[0]?.entity || product;

    if (breadcrumbHost) {
      breadcrumbHost.innerHTML = renderBreadcrumbs([
        { label: 'Home', href: '/' },
        { label: 'Shop', href: '/shop' },
        { label: product.name },
      ]);
    }

    const descriptionHtml = product.description
      ? `<section class="section-spaced prose"><h2>Description</h2><div class="product-description">${stripHtmlToParagraphs(product.description)}</div></section>`
      : '';

    const selector = options.length > 1 ? `
      <label class="field-label" for="packaging-select">Packaging / variation</label>
      <select id="packaging-select" aria-describedby="packaging-help">
        ${options.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}${o.packaging ? ` — ${escapeHtml(packagingLabel(o.packaging))}` : ''}</option>`).join('')}
      </select>
      <p id="packaging-help" class="meta">Choose the size or packaging you need.</p>
    ` : options[0]?.packaging ? `<p class="meta">${escapeHtml(packagingLabel(options[0].packaging))}</p>` : '';

    container.innerHTML = `
      <div class="detail-layout">
        <div>${galleryHtml(product.images)}</div>
        <div id="buy-panel">
          ${product.brand ? `<p class="meta">${escapeHtml(product.brand)}</p>` : ''}
          <h1>${escapeHtml(product.name)}</h1>
          <div data-stock>${stockBadge(selectedSellable.availability)} ${saleReadyBadge(selectedSellable)}</div>
          ${product.shortDescription ? `<p>${escapeHtml(product.shortDescription)}</p>` : ''}
          ${selector}
          <p class="price-display" data-price>${displayUnitPrice(selectedSellable)}</p>
          <div class="trust-strip product-trust-strip">
            <span>Secure checkout</span>
            <span>Ships via Areza</span>
            <span>Return policy applies</span>
          </div>
          <label class="qty-label">Quantity
            <input type="number" id="qty-input" min="1" value="1" inputmode="numeric" aria-label="Quantity">
          </label>
          <div class="form-actions row-actions">
            <button type="button" id="add-to-cart" class="btn">Add to cart</button>
            <a class="btn secondary" href="/cart">View cart</a>
          </div>
        </div>
      </div>
      ${descriptionHtml}
    `;

    initImageFadeIn(container);

    container.querySelector('.gallery')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-src]');
      if (!btn) return;
      const main = document.querySelector('#gallery-main');
      if (main) main.src = btn.getAttribute('data-src');
      container.querySelectorAll('.thumb').forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
    });

    document.querySelector('#packaging-select')?.addEventListener('change', (e) => {
      const id = e.target.value;
      const opt = options.find((o) => o.id === id);
      if (opt) {
        selectedSellable = opt.entity;
        updateBuyPanel();
      }
    });

    document.querySelector('#add-to-cart')?.addEventListener('click', async () => {
      if (isOutOfStock(selectedSellable.availability)) return;
      if (!hasPartnerPrice(selectedSellable)) {
        renderAlert(alerts, { title: PRICE_ON_REQUEST, body: 'This variation is not available for online checkout yet.', hints: [] });
        return;
      }
      const qty = Math.max(1, Number(document.querySelector('#qty-input')?.value) || 1);
      const btn = document.querySelector('#add-to-cart');
      const sticky = document.querySelector('#sticky-add');
      setButtonLoading(btn, true, 'Adding…');
      if (sticky instanceof HTMLButtonElement) sticky.disabled = true;
      try {
        await addToCart(selectedSellable, qty);
      } finally {
        setButtonLoading(btn, false);
        if (sticky instanceof HTMLButtonElement) sticky.disabled = false;
        syncStickyBar();
      }
    });

    updateBuyPanel();
    mountStickyBar(product);
  } catch (err) {
    container.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Product error', body: err.message, hints: [] }, {
      onRetry: render,
    });
  }
}

initLayout({ pageTitle: 'Product' }).then(render);