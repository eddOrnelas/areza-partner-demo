import './cart.js';
import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import { loadStoreConfig } from './store.js';
import {
  formatMoney,
  renderAlert,
} from './utils.js';
import { readCart, cartTotals, writeCart } from './cart.js';

const form = document.querySelector('#checkout-form');
const summaryEl = document.querySelector('#order-summary');
const alerts = document.querySelector('#alerts');

function lineUnitPrice(line) {
  return line.retailUnitPrice ?? line.partnerUnitPrice;
}

function validateForm(fd) {
  const errors = [];
  const email = String(fd.get('email') || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email address.');
  ['firstName', 'lastName', 'address', 'city', 'zipCode', 'country'].forEach((field) => {
    if (!String(fd.get(field) || '').trim()) errors.push(`Missing ${field}.`);
  });
  return errors;
}

function buildSummary() {
  const lines = readCart();
  const totals = cartTotals(lines);
  if (!lines.length) {
    summaryEl.innerHTML = '<div class="empty-state">Cart is empty. <a href="/catalog.html">Add products</a></div>';
    return null;
  }
  summaryEl.innerHTML = `
    <h2>Order summary</h2>
    <ul class="summary-list">
      ${lines.map((line) => {
        const unit = lineUnitPrice(line) || 0;
        return `<li><span>${line.qty} × ${line.name}</span><span>${formatMoney(unit * line.qty, line.currency)}</span></li>`;
      }).join('')}
    </ul>
    <p class="summary-total"><strong>Subtotal: ${formatMoney(totals.subtotal, totals.currency)}</strong></p>
  `;
  return { lines, totals };
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  alerts.innerHTML = '';
  const snapshot = buildSummary();
  if (!snapshot) return;

  const fd = new FormData(form);
  const validationErrors = validateForm(fd);
  if (validationErrors.length) {
    renderAlert(alerts, {
      title: 'Check your details',
      body: validationErrors[0],
      hints: validationErrors.slice(1),
    });
    return;
  }

  const customer = {
    firstName: String(fd.get('firstName') || '').trim(),
    lastName: String(fd.get('lastName') || '').trim(),
    email: String(fd.get('email') || '').trim(),
    phone: String(fd.get('phone') || '').trim() || undefined,
  };
  const shippingAddress = {
    address: String(fd.get('address') || '').trim(),
    address2: String(fd.get('address2') || '').trim() || undefined,
    city: String(fd.get('city') || '').trim(),
    state: String(fd.get('state') || '').trim() || undefined,
    zipCode: String(fd.get('zipCode') || '').trim(),
    country: String(fd.get('country') || 'US').trim(),
  };

  const items = snapshot.lines.map((line) => ({
    slugOrId: line.slugOrId,
    qty: line.qty,
    unitRetailPrice: lineUnitPrice(line) ?? undefined,
  }));

  const idempotencyKey = `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const submitBtn = document.querySelector('#submit-order');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const store = await loadStoreConfig();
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
        successUrl: store.checkoutSuccessUrl,
        cancelUrl: store.checkoutCancelUrl,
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
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

initLayout({ pageTitle: 'Checkout' }).then(buildSummary);