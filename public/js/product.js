import { demoApi } from './api.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  packagingLabel,
  renderAlert,
  setActiveNav,
  stockBadge,
} from './utils.js';
import './cart.js';
import { addToCart } from './cart.js';

const container = document.querySelector('#product-detail');
const alerts = document.querySelector('#alerts');

function lineItemRow(variant) {
  const partner = variant.partnerPrice;
  return `
    <tr>
      <td>${escapeHtml(variant.name)}<div class="meta">${escapeHtml(packagingLabel(variant.packaging))}</div></td>
      <td><code>${escapeHtml(variant.slug || variant.id)}</code></td>
      <td>${stockBadge(variant.availability)}</td>
      <td>${partner ? formatMoney(partner.amount, partner.currency) : '—'}</td>
      <td><button type="button" data-add-variant="${escapeHtml(variant.slug || variant.id)}">Add</button></td>
    </tr>
  `;
}

async function render() {
  const slug = getQueryParam('slug') || getQueryParam('id');
  if (!slug) {
    container.innerHTML = '<div class="empty-state">Missing ?slug= in URL</div>';
    return;
  }

  container.innerHTML = '<p class="meta">Loading product…</p>';
  alerts.innerHTML = '';

  try {
    const data = await demoApi(`/api/catalog/products/${encodeURIComponent(slug)}`);
    const product = data.product;
    const partner = product.partnerPrice;
    const img = product.images?.[0] || '';

    const variants = product.variants || [];

    container.innerHTML = `
      <div class="detail-layout">
        <div>
          <img class="detail-image" src="${escapeHtml(img)}" alt="" onerror="this.remove()">
        </div>
        <div>
          <p class="meta">${escapeHtml(product.brand || '')}</p>
          <h1>${escapeHtml(product.name)}</h1>
          <p class="meta">Catalog identifier: <code>${escapeHtml(product.slug || product.id)}</code></p>
          <div class="stock-slot">${stockBadge(product.availability)}</div>
          <p>${escapeHtml(product.shortDescription || '')}</p>
          <div class="pricing-breakdown">
            <dl>
              <dt>Partner price</dt>
              <dd>${partner ? formatMoney(partner.amount, partner.currency) : 'Not returned (add pricing:read scope)'}</dd>
            </dl>
            <button type="button" id="add-main">Add main offering to cart</button>
          </div>
        </div>
      </div>
      ${variants.length ? `
        <section class="section-spaced">
          <h2>Packaging / variations</h2>
          <p class="meta">Orders must reference a specific variation slug when sizes differ.</p>
          <table class="table">
            <thead>
              <tr>
                <th>Variation</th>
                <th>Identifier</th>
                <th>Stock</th>
                <th>Price</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${variants.map((v) => lineItemRow(v)).join('')}
            </tbody>
          </table>
        </section>` : ''}
      ${product.description ? `<section class="section-spaced"><h2>Description</h2><div>${product.description}</div></section>` : ''}
    `;

    document.querySelector('#add-main')?.addEventListener('click', async () => {
      await addToCart(product, 1);
    });

    container.querySelectorAll('[data-add-variant]').forEach((button) => {
      button.addEventListener('click', async () => {
        const id = button.getAttribute('data-add-variant');
        const variant = variants.find((v) => (v.slug || v.id) === id) || product;
        await addToCart(variant, 1);
      });
    });
  } catch (err) {
    container.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Product error', body: err.message, hints: [] });
  }
}

setActiveNav();
render();