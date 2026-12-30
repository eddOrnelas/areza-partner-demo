#!/usr/bin/env node
/**
 * Lightweight smoke checks for catalog normalization (no live API key required).
 */
const assert = require('assert');
const {
  normalizeProduct,
  normalizeListResponse,
  normalizeDetailResponse,
} = require('../lib/catalogNormalize');

const listParentOnly = normalizeProduct({
  slug: 'a',
  name: 'A',
  partnerPrice: { amount: 12.5, currency: 'USD' },
});
assert.strictEqual(listParentOnly.partnerPrice.amount, 12.5);

const variantOnly = normalizeProduct({
  slug: 'parent',
  name: 'Parent',
  variants: [
    { slug: 'v1', name: 'V1', unitProfilePrice: 9, currency: 'USD' },
    { slug: 'v2', name: 'V2', partnerPrice: { amount: 11, currency: 'USD' } },
  ],
});
assert.strictEqual(variantOnly.partnerPrice.amount, 9);
assert.strictEqual(variantOnly.variants[0].partnerPrice.amount, 9);
assert.strictEqual(variantOnly.variants[1].partnerPrice.amount, 11);

const listPayload = normalizeListResponse({
  success: true,
  products: [listParentOnly, variantOnly],
});
assert.strictEqual(listPayload.products.length, 2);

const detailPayload = normalizeDetailResponse({
  success: true,
  product: variantOnly,
});
assert.strictEqual(detailPayload.product.partnerPrice.amount, 9);

console.log('smoke-catalog: OK');