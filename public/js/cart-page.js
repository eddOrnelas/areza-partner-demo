import { loadDemoConfig } from './api.js';
import {
  escapeHtml,
  formatMoney,
  renderAlert,
  setActiveNav,
} from './utils.js';
import {
  readCart,
  setLineQty,
  removeLine,
  cartTotals,
} from './cart.js';

const linesEl = document.querySelector('#cart-lines');
const totalsEl = document.querySelector('#cart-totals');
const alerts = document.querySelector('#alerts');
const markupEl = document.querySelector('#markup-explainer');

function render() {
  const lines = readCart();
  if (!lines.length) {
    linesEl.innerHTML = '<div class="empty-state">Your cart is empty. Browse the <a href="/">catalog</a>.</div>';
    totalsEl.innerHTML = '';
    return;
  }

  linesEl.innerHTML = `
    <table class="table">
      <thead>
        <tr>
          <th>Product</th>
          <th>Partner unit</th>
          <th>Customer unit</th>
          <th>Qty</th>
          <th>Line total (customer)</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${lines.map((line) => `
          <tr>
            <td>
              <strong>${escapeHtml(line.name)}</strong>
              <div class="meta"><code>${escapeHtml(line.slugOrId)}</code></div>
            </td>
            <td>${line.partnerUnitPrice != null ? formatMoney(line.partnerUnitPrice, line.currency) : '—'}</td>
            <td>${line.retailUnitPrice != null ? formatMoney(line.retailUnitPrice, line.currency) : '—'}</td>
            <td><input type="number" min="1" value="${line.qty}" data-qty="${escapeHtml(line.slugOrId)}" style="max-width:5rem"></td>
            <td>${line.retailUnitPrice != null ? formatMoney(line.retailUnitPrice * line.qty, line.currency) : '—'}</td>
            <td><button type="button" class="secondary" data-remove="${escapeHtml(line.slugOrId)}">Remove</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  const totals = cartTotals(lines);
  totalsEl.innerHTML = `
    <div class="pricing-breakdown">
      <h2>Transparent totals</h2>
      <dl>
        <dt>Customer pays (subtotal)</dt>
        <dd><strong>${formatMoney(totals.retailSubtotal, totals.currency)}</strong></dd>
        <dt>Areza partner wholesale (your cost basis)</dt>
        <dd>${formatMoney(totals.partnerSubtotal, totals.currency)}</dd>
        <dt>Your margin before operating costs</dt>
        <dd>${formatMoney(totals.margin, totals.currency)}</dd>
      </dl>
      <a class="btn" href="/checkout.html">Continue to checkout</a>
    </div>
  `;
}

linesEl?.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || !target.dataset.qty) return;
  setLineQty(target.dataset.qty, Math.max(1, Number(target.value) || 1));
  render();
});

linesEl?.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.dataset.remove) return;
  removeLine(target.dataset.remove);
  render();
});

async function init() {
  try {
    const config = await loadDemoConfig();
    if (markupEl) {
      markupEl.textContent = `Customer prices include a ${config.markupPercent}% markup over the partner wholesale returned by the API (AREZA_PARTNER_API_KEY + pricing:read).`;
    }
  } catch (err) {
    renderAlert(alerts, err.details || { title: 'Config error', body: err.message, hints: [] });
  }
  render();
}

setActiveNav();
init();