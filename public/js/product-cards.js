import {
  escapeHtml,
  hasPartnerPrice,
  isOutOfStock,
  packagingLabel,
  PRICE_ON_REQUEST,
  productHref,
  stockBadge,
  displayUnitPrice,
} from './utils.js';

export function saleReadyBadge(product) {
  const inStock = product?.availability?.inStock === true;
  const priced = hasPartnerPrice(product);
  if (inStock && priced) {
    return '<span class="badge sale-ready">Sale ready</span>';
  }
  return '';
}

/**
 * @param {object} product
 * @param {{ quickAdd?: boolean, showTrust?: boolean }} [opts]
 */
export function renderProductCard(product, opts = {}) {
  const img = product.images?.[0] || '';
  const href = productHref(product);
  const outOfStock = isOutOfStock(product.availability);
  const pack = packagingLabel(product.packaging || product.variants?.[0]?.packaging);
  const priceHtml = hasPartnerPrice(product)
    ? `<div class="price">${displayUnitPrice(product)}</div>`
    : `<p class="meta price-on-request">${PRICE_ON_REQUEST}</p>`;
  const badges = `<div class="card-badges">${stockBadge(product.availability)} ${saleReadyBadge(product)}</div>`;

  const quickAdd = opts.quickAdd
    ? `<button type="button" class="btn btn-small" data-add="${escapeHtml(product.slug || product.id)}" ${outOfStock ? 'disabled title="Out of stock"' : ''}>Quick add</button>`
    : `<a class="btn btn-small" href="${href}">View product</a>`;

  const actions = opts.quickAdd
    ? `<div class="card-actions"><a class="btn btn-small secondary" href="${href}">Details</a>${quickAdd}</div>`
    : `<div class="price-row">${priceHtml}${quickAdd}</div>`;

  return `
    <article class="card">
      <a href="${href}" class="card-media-link">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" class="card-img" onerror="this.classList.add('img-fallback')">` : '<div class="img-placeholder" aria-hidden="true"></div>'}
      </a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        ${pack ? `<p class="meta">${escapeHtml(pack)}</p>` : ''}
        ${badges}
        ${opts.quickAdd ? `<div class="price-row">${priceHtml}</div>${actions}` : actions}
        ${opts.showTrust ? '<p class="meta card-trust">Ships via Areza · Secure checkout</p>' : ''}
      </div>
    </article>
  `;
}