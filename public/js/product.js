import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  packagingLabel,
  renderAlert,
  stockBadge,
} from './utils.js';
import './cart.js';
import { addToCart } from './cart.js';

const container = document.querySelector('#product-detail');
const alerts = document.querySelector('#alerts');

/** @type {object|null} */
let selectedSellable = null;

function galleryHtml(images) {
  const list = (images || []).filter(Boolean);
  if (!list.length) return '<div class="img-placeholder detail-placeholder" aria-hidden="true"></div>';
  const main = list[0];
  const thumbs = list
    .map((src, i) => `<button type="button" class="thumb ${i === 0 ? 'active' : ''}" data-src="${escapeHtml(src)}" aria-label="Image ${i + 1}"><img src="${escapeHtml(src)}" alt=""></button>`)
    .join('');
  return `
    <div class="gallery">
      <img class="detail-image" id="gallery-main" src="${escapeHtml(main)}" alt="">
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
  const partner = selectedSellable.partnerPrice;
  const priceEl = panel.querySelector('[data-price]');
  const stockEl = panel.querySelector('[data-stock]');
  if (priceEl) {
    priceEl.textContent = partner
      ? formatMoney(partner.amount, partner.currency)
      : 'Price not available (pricing:read scope)';
  }
  if (stockEl) stockEl.innerHTML = stockBadge(selectedSellable.availability);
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
    const options = sellableOptions(product);
    selectedSellable = options[0]?.entity || product;

    const descriptionHtml = product.description
      ? `<section class="section-spaced prose"><h2>Description</h2><div class="api-description">${product.description}</div></section>`
      : '';

    const selector = options.length > 1 ? `
      <label class="field-label" for="packaging-select">Packaging / variation</label>
      <select id="packaging-select" aria-describedby="packaging-help">
        ${options.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}${o.packaging ? ` — ${escapeHtml(packagingLabel(o.packaging))}` : ''}</option>`).join('')}
      </select>
      <p id="packaging-help" class="meta">Select the sellable identifier sent to <code>POST /orders</code>.</p>
    ` : options[0]?.packaging ? `<p class="meta">${escapeHtml(packagingLabel(options[0].packaging))}</p>` : '';

    container.innerHTML = `
      <div class="detail-layout">
        <div>${galleryHtml(product.images)}</div>
        <div id="buy-panel">
          <p class="meta">${escapeHtml(product.brand || '')}</p>
          <h1>${escapeHtml(product.name)}</h1>
          <p class="meta">Identifier: <code>${escapeHtml(product.slug || product.id)}</code></p>
          <div data-stock>${stockBadge(selectedSellable.availability)}</div>
          ${product.shortDescription ? `<p>${escapeHtml(product.shortDescription)}</p>` : ''}
          ${selector}
          <p class="price-display" data-price>${product.partnerPrice ? formatMoney(product.partnerPrice.amount, product.partnerPrice.currency) : '—'}</p>
          <label class="qty-label">Quantity
            <input type="number" id="qty-input" min="1" value="1" inputmode="numeric">
          </label>
          <div class="form-actions row-actions">
            <button type="button" id="add-to-cart" class="btn">Add to cart</button>
            <a class="btn secondary" href="/cart.html">View cart</a>
          </div>
        </div>
      </div>
      ${descriptionHtml}
    `;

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
      const qty = Math.max(1, Number(document.querySelector('#qty-input')?.value) || 1);
      await addToCart(selectedSellable, qty);
      const btn = document.querySelector('#add-to-cart');
      if (btn) {
        btn.textContent = 'Added to cart';
        setTimeout(() => { btn.textContent = 'Add to cart'; }, 1500);
      }
    });

    updateBuyPanel();
  } catch (err) {
    container.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Product error', body: err.message, hints: [] }, {
      onRetry: render,
    });
  }
}

initLayout({ pageTitle: 'Product' }).then(render);