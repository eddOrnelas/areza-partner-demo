import {
  escapeHtml,
  formatMoney,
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

function lineUnitPrice(line) {
  return line.retailUnitPrice ?? line.partnerUnitPrice;
}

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
            <td><input type="number" min="1" value="${line.qty}" data-qty="${escapeHtml(line.slugOrId)}" style="max-width:5rem"></td>
            <td>${unit != null ? formatMoney(unit * line.qty, line.currency) : '—'}</td>
            <td><button type="button" class="secondary" data-remove="${escapeHtml(line.slugOrId)}">Remove</button></td>
          </tr>
        `;
        }).join('')}
      </tbody>
    </table>
  `;

  const totals = cartTotals(lines);
  totalsEl.innerHTML = `
    <div class="pricing-breakdown">
      <h2>Cart total</h2>
      <dl>
        <dt>Subtotal</dt>
        <dd><strong>${formatMoney(totals.subtotal, totals.currency)}</strong></dd>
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

setActiveNav();
render();