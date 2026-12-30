import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
  PRICE_ON_REQUEST,
} from './utils.js';
import {
  readCart,
  setLineQty,
  removeLine,
  cartTotals,
  clearCart,
} from './cart.js';

const linesEl = document.querySelector('#cart-lines');
const totalsEl = document.querySelector('#cart-totals');
const alerts = document.querySelector('#alerts');

function lineUnitPrice(line) {
  const unit = line.retailUnitPrice ?? line.partnerUnitPrice;
  return unit != null && Number.isFinite(Number(unit)) ? Number(unit) : null;
}

function render() {
  const lines = readCart();
  if (!lines.length) {
    linesEl.innerHTML = '<div class="empty-state">Your cart is empty. <a href="/shop">Browse the catalog</a>.</div>';
    totalsEl.innerHTML = '';
    return;
  }

  const missingPrice = lines.some((line) => lineUnitPrice(line) == null);

  linesEl.innerHTML = `
    <table class="table cart-table">
      <thead>
        <tr>
          <th>Product</th>
          <th>Unit price</th>
          <th>Qty</th>
          <th>Line total</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${lines.map((line) => {
          const unit = lineUnitPrice(line);
          return `
          <tr>
            <td><strong>${escapeHtml(line.name)}</strong></td>
            <td>${unit != null ? formatMoney(unit, line.currency) : PRICE_ON_REQUEST}</td>
            <td><input type="number" min="1" value="${line.qty}" data-qty="${escapeHtml(line.slugOrId)}" class="qty-input" aria-label="Quantity for ${escapeHtml(line.name)}"></td>
            <td>${unit != null ? formatMoney(unit * line.qty, line.currency) : PRICE_ON_REQUEST}</td>
            <td><button type="button" class="secondary btn-small" data-remove="${escapeHtml(line.slugOrId)}">Remove</button></td>
          </tr>
        `;
        }).join('')}
      </tbody>
    </table>
  `;

  if (missingPrice && alerts) {
    alerts.innerHTML = `
      <div class="alert warn" role="status">
        <p>Some items are listed as “${PRICE_ON_REQUEST}”. You can save them in your cart, but checkout requires a listed price for every line.</p>
      </div>`;
  } else if (alerts) {
    alerts.innerHTML = '';
  }

  const totals = cartTotals(lines);
  totalsEl.innerHTML = `
    <div class="pricing-breakdown cart-summary">
      <h2>Order summary</h2>
      <dl>
        <dt>Subtotal</dt>
        <dd><strong>${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
        <dt>Total</dt>
        <dd><strong>${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
      </dl>
      <div class="form-actions row-actions">
        <a class="btn ${missingPrice ? 'disabled' : ''}" href="${missingPrice ? '#' : '/checkout'}" ${missingPrice ? 'aria-disabled="true"' : ''}>Continue to checkout</a>
        <button type="button" class="secondary" id="clear-cart">Clear cart</button>
      </div>
    </div>
  `;

  if (missingPrice) {
    totalsEl.querySelector('a.btn')?.addEventListener('click', (e) => e.preventDefault());
  }

  document.querySelector('#clear-cart')?.addEventListener('click', () => {
    clearCart();
    render();
  });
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

initLayout({ pageTitle: 'Cart' }).then(render);