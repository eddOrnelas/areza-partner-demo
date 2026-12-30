import './cart.js';
import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  renderAlert,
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

function orderTimeline(order) {
  const steps = [
    { key: 'placed', label: 'Order placed', done: Boolean(order.createdAt), at: order.createdAt },
    { key: 'payment', label: 'Payment', done: order.paymentStatus === 'paid', at: order.paidAt, detail: order.paymentStatus },
    { key: 'fulfillment', label: 'Fulfillment', done: order.shipmentStatus && order.shipmentStatus !== 'pending', at: null, detail: order.shipmentStatus },
    { key: 'shipped', label: 'Shipped', done: Boolean(order.trackingNumber), at: null, detail: order.trackingNumber ? `Tracking ${order.trackingNumber}` : '' },
  ];
  return `
    <ol class="timeline">
      ${steps.map((step) => `
        <li class="timeline-step ${step.done ? 'done' : ''}">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div>
            <strong>${escapeHtml(step.label)}</strong>
            ${step.detail ? `<div class="meta">${escapeHtml(step.detail)}</div>` : ''}
            ${step.at ? `<div class="meta">${new Date(step.at).toLocaleString()}</div>` : ''}
          </div>
        </li>
      `).join('')}
    </ol>
  `;
}

async function loadList(page = 1, filterId = '') {
  listEl.innerHTML = '<p class="meta">Loading orders…</p>';
  try {
    const data = await demoApi(`/api/orders?page=${page}&limit=20`);
    let orders = data.orders || [];
    if (filterId) {
      orders = orders.filter((o) => String(o.id).includes(filterId) || String(o.externalRef || '').includes(filterId));
    }
    if (!orders.length) {
      listEl.innerHTML = '<div class="empty-state">No orders found. Place a test order from checkout.</div>';
      return;
    }
    listEl.innerHTML = `
      <h2>Recent orders</h2>
      <table class="table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Created</th>
            <th>Total</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${orders.map((order) => `
            <tr>
              <td><code>${escapeHtml(order.id)}</code><div class="meta">${escapeHtml(order.externalRef || '')}</div></td>
              <td>${escapeHtml(order.customer?.email || '—')}</td>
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
    renderAlert(alerts, err.details || { title: 'Orders error', body: err.message, hints: [] }, {
      onRetry: () => loadList(page, filterId),
    });
  }
}

async function loadDetail(orderId) {
  detailEl.innerHTML = '<p class="meta">Loading order…</p>';
  listEl.innerHTML = '';
  try {
    const data = await demoApi(`/api/orders/${encodeURIComponent(orderId)}`);
    const order = data.order;
    detailEl.innerHTML = `
      <p><a href="/orders.html">← All orders</a></p>
      <h2>Order <code>${escapeHtml(order.id)}</code></h2>
      <p>${statusBadges(order)}</p>
      ${orderTimeline(order)}
      <dl class="pricing-breakdown">
        <dt>Subtotal</dt>
        <dd>${formatMoney(order.subtotal, order.currency)}</dd>
        <dt>Customer</dt>
        <dd>${escapeHtml(order.customer?.firstName || '')} ${escapeHtml(order.customer?.lastName || '')} · ${escapeHtml(order.customer?.email || '')}</dd>
        <dt>Checkout</dt>
        <dd>${order.checkoutUrl ? `<a href="${escapeHtml(order.checkoutUrl)}" target="_blank" rel="noopener">Open Stripe Checkout</a>` : '—'}</dd>
      </dl>
      <h3>Line items</h3>
      <table class="table">
        <thead>
          <tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr>
        </thead>
        <tbody>
          ${(order.items || []).map((line) => `
            <tr>
              <td>${escapeHtml(line.name)}<div class="meta"><code>${escapeHtml(line.slug)}</code></div></td>
              <td>${line.qty}</td>
              <td>${formatMoney(line.unitRetailPrice, order.currency)}</td>
              <td>${formatMoney(line.lineTotal, order.currency)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    detailEl.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Order detail error', body: err.message, hints: [] }, {
      onRetry: () => loadDetail(orderId),
    });
  }
}

document.querySelector('#order-lookup')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = new FormData(e.target).get('orderId');
  const trimmed = String(id || '').trim();
  if (trimmed) {
    window.location.href = `/orders.html?id=${encodeURIComponent(trimmed)}`;
  } else {
    loadList();
  }
});

initLayout({ pageTitle: 'Orders' }).then(() => {
  const orderId = getQueryParam('id');
  if (orderId) loadDetail(orderId);
  else loadList();
});