import './cart.js';
import { demoApi, loadDemoConfig } from './api.js';
import {
  formatMoney,
  renderAlert,
  setActiveNav,
} from './utils.js';
import { readCart, cartTotals, writeCart } from './cart.js';

const form = document.querySelector('#checkout-form');
const summaryEl = document.querySelector('#order-summary');
const alerts = document.querySelector('#alerts');

function buildSummary() {
  const lines = readCart();
  const totals = cartTotals(lines);
  if (!lines.length) {
    summaryEl.innerHTML = '<div class="empty-state">Cart is empty.</div>';
    return null;
  }
  summaryEl.innerHTML = `
    <ul>
      ${lines.map((line) => `<li>${line.qty} × ${line.name} — ${formatMoney((line.retailUnitPrice || 0) * line.qty, line.currency)}</li>`).join('')}
    </ul>
    <p><strong>Customer subtotal: ${formatMoney(totals.retailSubtotal, totals.currency)}</strong></p>
    <p class="meta">Areza wholesale basis: ${formatMoney(totals.partnerSubtotal, totals.currency)} · Your markup pool: ${formatMoney(totals.margin, totals.currency)}</p>
  `;
  return { lines, totals };
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  alerts.innerHTML = '';
  const snapshot = buildSummary();
  if (!snapshot) return;

  const fd = new FormData(form);
  const customer = {
    firstName: String(fd.get('firstName') || '').trim(),
    lastName: String(fd.get('lastName') || '').trim(),
    email: String(fd.get('email') || '').trim(),
  };
  const shippingAddress = {
    address: String(fd.get('address') || '').trim(),
    address2: String(fd.get('address2') || '').trim(),
    city: String(fd.get('city') || '').trim(),
    state: String(fd.get('state') || '').trim(),
    zipCode: String(fd.get('zipCode') || '').trim(),
    country: String(fd.get('country') || 'US').trim(),
  };

  const items = snapshot.lines.map((line) => ({
    slugOrId: line.slugOrId,
    qty: line.qty,
    unitRetailPrice: line.retailUnitPrice ?? undefined,
  }));

  const idempotencyKey = `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    await loadDemoConfig();
    const result = await demoApi('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        externalRef: `demo-cart-${idempotencyKey}`,
        customer,
        shippingAddress,
        items,
      }),
    });

    const checkoutUrl = result.order?.checkoutUrl;
    if (checkoutUrl) {
      writeCart([]);
      window.location.href = checkoutUrl;
      return;
    }
    renderAlert(alerts, {
      title: 'Order created without checkout URL',
      body: 'The API accepted the order but did not return checkoutUrl.',
      hints: ['Check payment configuration on the Areza developer account.'],
    });
  } catch (err) {
    renderAlert(alerts, err.details || { title: 'Checkout failed', body: err.message, hints: [] });
  }
});

setActiveNav();
buildSummary();