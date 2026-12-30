import { CART_STORAGE_KEY, roundMoney } from './utils.js';

/** @typedef {{ slugOrId: string, name: string, image?: string, qty: number, partnerUnitPrice: number|null, retailUnitPrice: number|null, currency: string }} CartLine */

/** @returns {CartLine[]} */
export function readCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * @param {CartLine[]} lines
 * @param {{ toast?: string, variant?: string }} [meta]
 */
export function writeCart(lines, meta) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  window.dispatchEvent(new CustomEvent('cart-updated', { detail: meta || null }));
}

export function cartCount() {
  return readCart().reduce((sum, line) => sum + (line.qty || 0), 0);
}

export function updateCartBadge() {
  const el = document.querySelector('[data-cart-count]');
  if (el) el.textContent = String(cartCount());
}

/**
 * @param {object} product - catalog product or variant
 * @param {number} qty
 */
export async function addToCart(product, qty = 1) {
  const slugOrId = product.slug || product.id;
  if (!slugOrId) throw new Error('Product is missing slug/id');

  const partner = product.partnerPrice;
  const partnerUnit = partner && Number.isFinite(Number(partner.amount)) ? Number(partner.amount) : null;
  const currency = partner?.currency || 'USD';
  const unitPrice = partnerUnit;

  const lines = readCart();
  const existing = lines.find((line) => line.slugOrId === slugOrId);
  if (existing) {
    existing.qty += qty;
    if (unitPrice != null) {
      existing.partnerUnitPrice = unitPrice;
      existing.retailUnitPrice = unitPrice;
    }
  } else {
    lines.push({
      slugOrId,
      name: product.name,
      image: product.images?.[0] || '',
      qty: Math.max(1, qty),
      partnerUnitPrice: partnerUnit,
      retailUnitPrice: unitPrice,
      currency,
    });
  }
  writeCart(lines, { toast: `${product.name} added to cart`, variant: 'success' });
}

export function setLineQty(slugOrId, qty) {
  const lines = readCart()
    .map((line) => (line.slugOrId === slugOrId ? { ...line, qty } : line))
    .filter((line) => line.qty > 0);
  writeCart(lines);
}

export function removeLine(slugOrId) {
  const line = readCart().find((l) => l.slugOrId === slugOrId);
  writeCart(readCart().filter((l) => l.slugOrId !== slugOrId), {
    toast: line ? `${line.name} removed` : 'Item removed',
    variant: 'info',
  });
}

export function clearCart() {
  writeCart([]);
}

export function cartTotals(lines) {
  let subtotal = 0;
  let currency = 'USD';
  lines.forEach((line) => {
    currency = line.currency || currency;
    const unit = line.retailUnitPrice ?? line.partnerUnitPrice;
    if (unit != null) subtotal += unit * line.qty;
  });
  return {
    currency,
    subtotal: roundMoney(subtotal),
  };
}

window.addEventListener('cart-updated', updateCartBadge);
document.addEventListener('DOMContentLoaded', updateCartBadge);