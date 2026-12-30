/**
 * Normalize catalog payloads so partnerPrice is consistent between list and detail
 * (including variant-only prices from the upstream API).
 */

function coercePartnerPrice(raw) {
  if (raw == null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { amount: raw, currency: 'USD' };
  }
  if (typeof raw !== 'object') return null;
  if (raw.partnerPrice) return coercePartnerPrice(raw.partnerPrice);

  const amount = raw.amount ?? raw.value ?? raw.unitAmount;
  const currency = raw.currency || raw.currencyCode || 'USD';
  if (!Number.isFinite(Number(amount))) return null;
  return { amount: Number(amount), currency: String(currency) };
}

function extractPartnerPrice(entity) {
  if (!entity || typeof entity !== 'object') return null;
  return (
    coercePartnerPrice(entity.partnerPrice)
    || coercePartnerPrice(entity.pricing)
    || coercePartnerPrice(entity.profilePrice)
    || (Number.isFinite(Number(entity.unitProfilePrice))
      ? { amount: Number(entity.unitProfilePrice), currency: entity.currency || 'USD' }
      : null)
    || (Number.isFinite(Number(entity.wholesalePrice))
      ? { amount: Number(entity.wholesalePrice), currency: entity.currency || 'USD' }
      : null)
  );
}

function normalizeProduct(product) {
  if (!product || typeof product !== 'object') return product;
  const out = { ...product };

  const variants = Array.isArray(product.variants)
    ? product.variants.map((variant) => {
      const next = { ...variant };
      next.partnerPrice = extractPartnerPrice(variant) || null;
      return next;
    })
    : undefined;
  if (variants) out.variants = variants;

  out.partnerPrice = extractPartnerPrice(product);
  if (!out.partnerPrice && variants?.length) {
    const withPrice = variants.filter((v) => v.partnerPrice);
    if (withPrice.length) {
      const cheapest = withPrice.reduce((min, v) => (
        v.partnerPrice.amount < min.partnerPrice.amount ? v : min
      ));
      out.partnerPrice = cheapest.partnerPrice;
    }
  }

  return out;
}

function normalizeListResponse(data) {
  if (!data || typeof data !== 'object') return data;
  const copy = { ...data };
  if (Array.isArray(copy.products)) {
    copy.products = copy.products.map(normalizeProduct);
  }
  if (Array.isArray(copy.items)) {
    copy.items = copy.items.map(normalizeProduct);
  }
  return copy;
}

function normalizeDetailResponse(data) {
  if (!data || typeof data !== 'object') return data;
  const copy = { ...data };
  if (copy.product) copy.product = normalizeProduct(copy.product);
  return copy;
}

function collectCategoriesFromProducts(products) {
  const map = new Map();
  (products || []).forEach((product) => {
    const refs = [];
    if (product.category?.slug) refs.push(product.category);
    if (Array.isArray(product.categories)) refs.push(...product.categories);
    refs.forEach((cat) => {
      if (!cat?.slug) return;
      map.set(cat.slug, { slug: cat.slug, name: cat.name || cat.slug });
    });
  });
  return map;
}

module.exports = {
  coercePartnerPrice,
  extractPartnerPrice,
  normalizeProduct,
  normalizeListResponse,
  normalizeDetailResponse,
  collectCategoriesFromProducts,
};