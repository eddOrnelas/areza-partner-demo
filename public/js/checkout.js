import './cart.js';
import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import { loadStoreConfig } from './store.js';
import {
  escapeHtml,
  formatMoney,
  PRICE_ON_REQUEST,
  renderAlert,
} from './utils.js';
import { setButtonLoading } from './ui.js';
import { readCart, cartTotals, writeCart } from './cart.js';

const form = document.querySelector('#checkout-form');
const summaryEl = document.querySelector('#order-summary');
const alerts = document.querySelector('#alerts');

function lineUnitPrice(line) {
  const unit = line.retailUnitPrice ?? line.partnerUnitPrice;
  return unit != null && Number.isFinite(Number(unit)) ? Number(unit) : null;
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

function syncSubmitState(missingPrice) {
  const submitBtn = document.querySelector('#submit-order');
  if (submitBtn) {
    submitBtn.disabled = Boolean(missingPrice?.length);
    submitBtn.title = missingPrice?.length
      ? 'Remove or replace items without a listed price before checkout.'
      : '';
  }
}

function buildSummary() {
  const lines = readCart();
  const totals = cartTotals(lines);
  if (!lines.length) {
    summaryEl.innerHTML = '<div class="empty-state">Cart is empty. <a href="/shop">Add products</a></div>';
    syncSubmitState([]);
    return null;
  }

  const missingPrice = lines.filter((line) => lineUnitPrice(line) == null);

  summaryEl.innerHTML = `
    <h2 id="order-summary-heading">Order summary</h2>
    <ul class="summary-list" aria-labelledby="order-summary-heading">
      ${lines.map((line) => {
        const unit = lineUnitPrice(line);
        const lineTotal = unit != null ? unit * line.qty : null;
        return `
          <li>
            <span class="summary-item-label">
              <strong>${line.qty} × ${escapeHtml(line.name)}</strong>
              ${unit != null ? `<span class="meta summary-unit">${formatMoney(unit, line.currency)} each</span>` : ''}
            </span>
            <span>${lineTotal != null ? formatMoney(lineTotal, line.currency) : PRICE_ON_REQUEST}</span>
          </li>`;
      }).join('')}
    </ul>
  <dl class="summary-totals">
      <dt>Subtotal</dt>
      <dd><strong>${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
      <dt>Total due</dt>
      <dd><strong class="summary-grand">${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
    </dl>
  `;

  if (missingPrice.length) {
    renderAlert(alerts, {
      title: 'Some items need a price',
      body: `${missingPrice.length} item(s) show “${PRICE_ON_REQUEST}” and cannot be checked out online.`,
      hints: ['Remove those lines in your cart or contact us to complete the order.'],
    });
  }

  syncSubmitState(missingPrice);

  return missingPrice.length ? null : { lines, totals };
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
  setButtonLoading(submitBtn, true, 'Placing order…');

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
      if (result.order?.id) {
        try {
          sessionStorage.setItem('areza-demo-last-order-id', result.order.id);
        } catch {
          /* ignore */
        }
      }
      writeCart([]);
      window.location.href = checkoutUrl;
      return;
    }
    renderAlert(alerts, {
      title: 'Order created without checkout link',
      body: 'Your order was saved but we could not open payment. Please contact support.',
      hints: [],
    });
  } catch (err) {
    renderAlert(alerts, err.details || { title: 'Checkout failed', body: err.message, hints: [] });
  } finally {
    setButtonLoading(submitBtn, false);
    buildSummary();
  }
});

initLayout({ pageTitle: 'Checkout' }).then(buildSummary);