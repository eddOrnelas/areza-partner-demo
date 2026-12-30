import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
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
  return line.retailUnitPrice ?? line.partnerUnitPrice;
}

function render() {
  const lines = readCart();
  if (!lines.length) {
    linesEl.innerHTML = '<div class="empty-state">Your cart is empty. <a href="/catalog.html">Browse the catalog</a>.</div>';
    totalsEl.innerHTML = '';
    return;
  }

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
            <td>
              <strong>${escapeHtml(line.name)}</strong>
              <div class="meta"><code>${escapeHtml(line.slugOrId)}</code></div>
            </td>
            <td>${unit != null ? formatMoney(unit, line.currency) : '—'}</td>
            <td><input type="number" min="1" value="${line.qty}" data-qty="${escapeHtml(line.slugOrId)}" class="qty-input" aria-label="Quantity for ${escapeHtml(line.name)}"></td>
            <td>${unit != null ? formatMoney(unit * line.qty, line.currency) : '—'}</td>
            <td><button type="button" class="secondary btn-small" data-remove="${escapeHtml(line.slugOrId)}">Remove</button></td>
          </tr>
        `;
        }).join('')}
      </tbody>
    </table>
  `;

  const totals = cartTotals(lines);
  totalsEl.innerHTML = `
    <div class="pricing-breakdown cart-summary">
      <h2>Summary</h2>
      <dl>
        <dt>Subtotal</dt>
        <dd><strong>${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
      </dl>
      <div class="form-actions row-actions">
        <a class="btn" href="/checkout.html">Continue to checkout</a>
        <button type="button" class="secondary" id="clear-cart">Clear cart</button>
      </div>
    </div>
  `;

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