import { demoApi, loadDemoConfig } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatProductCount,
  hasPartnerPrice,
  packagingLabel,
  PRICE_ON_REQUEST,
  productHref,
  renderAlert,
  skeletonProductGrid,
  stockBadge,
  displayUnitPrice,
} from './utils.js';

const featuredGrid = document.querySelector('#featured-grid');
const categoryTiles = document.querySelector('#category-tiles');
const alerts = document.querySelector('#alerts');

function productCard(product) {
  const img = product.images?.[0] || '';
  const href = productHref(product);
  const pack = packagingLabel(product.packaging || product.variants?.[0]?.packaging);
  const priceHtml = hasPartnerPrice(product)
    ? `<div class="price">${displayUnitPrice(product)}</div>`
    : `<p class="meta">${PRICE_ON_REQUEST}</p>`;

  return `
    <article class="card">
      <a href="${href}" class="card-media-link">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" class="card-img" onerror="this.classList.add('img-fallback')">` : '<div class="img-placeholder" aria-hidden="true"></div>'}
      </a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        ${pack ? `<p class="meta">${escapeHtml(pack)}</p>` : ''}
        <div>${stockBadge(product.availability)}</div>
        <div class="price-row">
          ${priceHtml}
          <a class="btn btn-small" href="${href}">View product</a>
        </div>
      </div>
    </article>
  `;
}

function categoryTile(slug, name, count) {
  const countLabel = count ? formatProductCount(count) : 'Browse';
  return `
    <a class="category-tile" href="/shop?category=${encodeURIComponent(slug)}">
      <span class="category-tile-name">${escapeHtml(name)}</span>
      <span class="meta">${countLabel}</span>
    </a>
  `;
}

function collectCategories(products) {
  const map = new Map();
  (products || []).forEach((product) => {
    const refs = [];
    if (product.category?.slug) refs.push(product.category);
    if (Array.isArray(product.categories)) refs.push(...product.categories);
    refs.forEach((cat) => {
      if (!cat?.slug) return;
      const prev = map.get(cat.slug) || { name: cat.name || cat.slug, count: 0 };
      prev.count += 1;
      map.set(cat.slug, prev);
    });
  });
  return map;
}

async function loadHome() {
  featuredGrid.innerHTML = skeletonProductGrid(4);
  categoryTiles.innerHTML = '<div class="skeleton skeleton-line w60"></div>';

  try {
    const cfg = await loadDemoConfig();
    const note = document.querySelector('#home-catalog-note');
    if (note) {
      note.textContent = cfg.hasApiKey
        ? 'Products, prices, and stock update from our live catalog.'
        : 'The catalog will appear here once the store is connected.';
    }

    let categories = [];
    try {
      const catData = await demoApi('/api/catalog/categories');
      categories = catData.categories || [];
    } catch {
      categories = [];
    }

    const data = await demoApi('/api/catalog/products?page=1&limit=48');
    const products = data.products || [];

    if (categories.length) {
      const counts = collectCategories(products);
      categoryTiles.innerHTML = categories
        .slice(0, 12)
        .map((cat) => categoryTile(cat.slug, cat.name, counts.get(cat.slug)?.count || 0))
        .join('');
    } else {
      const cats = collectCategories(products);
      if (cats.size) {
        categoryTiles.innerHTML = [...cats.entries()]
          .sort((a, b) => a[1].name.localeCompare(b[1].name))
          .slice(0, 8)
          .map(([slug, info]) => categoryTile(slug, info.name, info.count))
          .join('');
      } else {
        categoryTiles.innerHTML = '<p class="meta empty-inline">Categories will appear once products load.</p>';
      }
    }

    const featured = products.slice(0, 8);
    featuredGrid.innerHTML = featured.length
      ? featured.map((p) => productCard(p)).join('')
      : '<div class="empty-state">No products to show yet. Please check back soon.</div>';
  } catch (err) {
    featuredGrid.innerHTML = '';
    categoryTiles.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Could not load storefront', body: err.message, hints: [] }, {
      onRetry: loadHome,
    });
  }
}

initLayout({ pageTitle: 'Home' }).then(loadHome);