import { demoApi, loadDemoConfig } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
  packagingLabel,
  renderAlert,
  skeletonProductGrid,
  stockBadge,
} from './utils.js';

const featuredGrid = document.querySelector('#featured-grid');
const categoryTiles = document.querySelector('#category-tiles');
const alerts = document.querySelector('#alerts');

function productCard(product) {
  const img = product.images?.[0] || '';
  const partner = product.partnerPrice;
  const href = `/product.html?slug=${encodeURIComponent(product.slug || product.id)}`;
  const pack = packagingLabel(product.packaging || product.variants?.[0]?.packaging);

  return `
    <article class="card">
      <a href="${href}" class="card-media-link">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" onerror="this.classList.add('img-fallback')">` : '<div class="img-placeholder" aria-hidden="true"></div>'}
      </a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        ${pack ? `<p class="meta">${escapeHtml(pack)}</p>` : ''}
        <div>${stockBadge(product.availability)}</div>
        <div class="price-row">
          ${partner ? `<div class="price">${formatMoney(partner.amount, partner.currency)}</div>` : '<p class="meta">Price requires pricing:read</p>'}
          <a class="btn btn-small" href="${href}">View product</a>
        </div>
      </div>
    </article>
  `;
}

function categoryTile(slug, name, count) {
  return `
    <a class="category-tile" href="/catalog.html?category=${encodeURIComponent(slug)}">
      <span class="category-tile-name">${escapeHtml(name)}</span>
      <span class="meta">${count ? `${count} products` : 'Browse'}</span>
    </a>
  `;
}

function collectCategories(products) {
  const map = new Map();
  (products || []).forEach((product) => {
    const cat = product.category || (product.categories && product.categories[0]);
    if (!cat?.slug) return;
    const prev = map.get(cat.slug) || { name: cat.name || cat.slug, count: 0 };
    prev.count += 1;
    map.set(cat.slug, prev);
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
        ? 'Showing live partner catalog — descriptions and images from the API only.'
        : 'Configure AREZA_PARTNER_API_KEY on the server to load the catalog.';
    }

    const data = await demoApi('/api/catalog/products?page=1&limit=48');
    const products = data.products || [];

    const cats = collectCategories(products);
    if (cats.size) {
      categoryTiles.innerHTML = [...cats.entries()]
        .sort((a, b) => a[1].name.localeCompare(b[1].name))
        .slice(0, 8)
        .map(([slug, info]) => categoryTile(slug, info.name, info.count))
        .join('');
    } else {
      categoryTiles.innerHTML = '<p class="meta empty-inline">Categories appear once products load from the API.</p>';
    }

    const featured = products.slice(0, 8);
    featuredGrid.innerHTML = featured.length
      ? featured.map((p) => productCard(p)).join('')
      : '<div class="empty-state">No products yet. Check your Partner API key and scopes.</div>';
  } catch (err) {
    featuredGrid.innerHTML = '';
    categoryTiles.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Could not load storefront', body: err.message, hints: [] }, {
      onRetry: loadHome,
    });
  }
}

initLayout({ pageTitle: 'Home' }).then(loadHome);