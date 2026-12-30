import './cart.js';
import { demoApi } from './api.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  renderAlert,
  setActiveNav,
} from './utils.js';

const listEl = document.querySelector('#orders-list');
const detailEl = document.querySelector('#order-detail');
const alerts = document.querySelector('#alerts');

function statusBadges(order) {
  return `
    <span class="badge ${order.paymentStatus === 'paid' ? 'in-stock' : 'unknown'}">${escapeHtml(order.paymentStatus)}</span>
    <span class="badge unknown">${escapeHtml(order.orderStatus)}</span>
  `;
}

async function loadList(page = 1) {
  listEl.innerHTML = '<p class="meta">Loading orders…</p>';
  try {
    const data = await demoApi(`/api/orders?page=${page}&limit=20`);
    if (!data.orders?.length) {
      listEl.innerHTML = '<div class="empty-state">No orders yet for this developer API key.</div>';
      return;
    }
    listEl.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Created</th>
            <th>Total</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${data.orders.map((order) => `
            <tr>
              <td><code>${escapeHtml(order.id)}</code><div class="meta">${escapeHtml(order.externalRef || '')}</div></td>
              <td>${order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td>
              <td>${formatMoney(order.subtotal, order.currency)}</td>
              <td>${statusBadges(order)}</td>
              <td><a href="/orders.html?id=${encodeURIComponent(order.id)}">View</a></td>
            </tr>
          `).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    listEl.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Orders error', body: err.message, hints: [] });
  }
}

async function loadDetail(orderId) {
  detailEl.innerHTML = '<p class="meta">Loading order…</p>';
  try {
    const data = await demoApi(`/api/orders/${encodeURIComponent(orderId)}`);
    const order = data.order;
    detailEl.innerHTML = `
      <h2>Order <code>${escapeHtml(order.id)}</code></h2>
      <p>${statusBadges(order)}</p>
      <dl class="pricing-breakdown">
        <dt>Subtotal charged to customer</dt>
        <dd>${formatMoney(order.subtotal, order.currency)}</dd>
        <dt>Payment</dt>
        <dd>${escapeHtml(order.paymentStatus)}${order.paidAt ? ` · paid ${new Date(order.paidAt).toLocaleString()}` : ''}</dd>
        <dt>Fulfillment</dt>
        <dd>${escapeHtml(order.shipmentStatus || 'pending')} ${order.trackingNumber ? `· tracking ${escapeHtml(order.trackingNumber)}` : ''}</dd>
        <dt>Checkout link</dt>
        <dd>${order.checkoutUrl ? `<a href="${escapeHtml(order.checkoutUrl)}" target="_blank" rel="noopener">Open Stripe Checkout</a>` : '—'}</dd>
      </dl>
      <h3>Line items</h3>
      <table class="table">
        <thead>
          <tr><th>Item</th><th>Qty</th><th>Profile price</th><th>Retail price</th><th>Line total</th></tr>
        </thead>
        <tbody>
          ${(order.items || []).map((line) => `
            <tr>
              <td>${escapeHtml(line.name)}<div class="meta"><code>${escapeHtml(line.slug)}</code></div></td>
              <td>${line.qty}</td>
              <td>${formatMoney(line.unitProfilePrice, order.currency)}</td>
              <td>${formatMoney(line.unitRetailPrice, order.currency)}</td>
              <td>${formatMoney(line.lineTotal, order.currency)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    detailEl.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Order detail error', body: err.message, hints: [] });
  }
}

setActiveNav();
const orderId = getQueryParam('id');
if (orderId) {
  loadDetail(orderId);
} else {
  loadList();
}