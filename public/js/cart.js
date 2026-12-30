import { CART_STORAGE_KEY, roundMoney } from './utils.js';
import { applyMarkup, loadDemoConfig } from './api.js';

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

/** @param {CartLine[]} lines */
export function writeCart(lines) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event('cart-updated'));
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
  const config = await loadDemoConfig();
  const slugOrId = product.slug || product.id;
  if (!slugOrId) throw new Error('Product is missing slug/id');

  const partner = product.partnerPrice;
  const partnerUnit = partner && Number.isFinite(Number(partner.amount)) ? Number(partner.amount) : null;
  const currency = partner?.currency || 'USD';
  const retailUnit = partnerUnit != null ? applyMarkup(partnerUnit, config.markupPercent) : null;

  const lines = readCart();
  const existing = lines.find((line) => line.slugOrId === slugOrId);
  if (existing) {
    existing.qty += qty;
    if (retailUnit != null) existing.retailUnitPrice = retailUnit;
    if (partnerUnit != null) existing.partnerUnitPrice = partnerUnit;
  } else {
    lines.push({
      slugOrId,
      name: product.name,
      image: product.images?.[0] || '',
      qty: Math.max(1, qty),
      partnerUnitPrice: partnerUnit,
      retailUnitPrice: retailUnit,
      currency,
    });
  }
  writeCart(lines);
}

export function setLineQty(slugOrId, qty) {
  const lines = readCart()
    .map((line) => (line.slugOrId === slugOrId ? { ...line, qty } : line))
    .filter((line) => line.qty > 0);
  writeCart(lines);
}

export function removeLine(slugOrId) {
  writeCart(readCart().filter((line) => line.slugOrId !== slugOrId));
}

export function cartTotals(lines) {
  let partnerSubtotal = 0;
  let retailSubtotal = 0;
  let currency = 'USD';
  lines.forEach((line) => {
    currency = line.currency || currency;
    if (line.partnerUnitPrice != null) partnerSubtotal += line.partnerUnitPrice * line.qty;
    if (line.retailUnitPrice != null) retailSubtotal += line.retailUnitPrice * line.qty;
  });
  return {
    currency,
    partnerSubtotal: roundMoney(partnerSubtotal),
    retailSubtotal: roundMoney(retailSubtotal),
    margin: roundMoney(retailSubtotal - partnerSubtotal),
  };
}

window.addEventListener('cart-updated', updateCartBadge);
document.addEventListener('DOMContentLoaded', updateCartBadge);