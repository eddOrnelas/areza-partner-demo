import { demoApi, loadDemoConfig } from './api.js';
import { initLayout } from './layout.js';
import { initImageFadeIn } from './ui.js';
import { renderProductCard } from './product-cards.js';
import {
  escapeHtml,
  formatProductCount,
  hasPartnerPrice,
  isOutOfStock,
  renderAlert,
  skeletonProductGrid,
} from './utils.js';

const featuredGrid = document.querySelector('#featured-grid');
const bestGrid = document.querySelector('#best-grid');
const categoryTiles = document.querySelector('#category-tiles');
const alerts = document.querySelector('#alerts');
const heroCollage = document.querySelector('#hero-collage');

function categoryTile(slug, name, count) {
  const countLabel = count ? formatProductCount(count) : 'Browse';
  return `
    <a class="category-tile" href="/shop?category=${encodeURIComponent(slug)}">
      <span class="category-tile-icon" aria-hidden="true">▸</span>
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

function bestSellers(products) {
  return (products || [])
    .filter((p) => hasPartnerPrice(p) && !isOutOfStock(p.availability))
    .slice(0, 4);
}

async function loadHome() {
  featuredGrid.innerHTML = skeletonProductGrid(4);
  if (bestGrid) bestGrid.innerHTML = skeletonProductGrid(4);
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

    if (heroCollage) {
      const imgs = (products || [])
        .map((p) => p.images?.[0])
        .filter(Boolean)
        .slice(0, 4);
      heroCollage.classList.remove('skeleton');
      if (!imgs.length) {
        heroCollage.classList.add('placeholder');
        heroCollage.innerHTML = '';
      } else {
        heroCollage.classList.remove('placeholder');
        heroCollage.innerHTML = imgs
          .map((src, i) => `<img src="${escapeHtml(src)}" alt="" loading="${i === 0 ? 'eager' : 'lazy'}" class="hero-collage-img">`)
          .join('');
      }
    }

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
      ? featured.map((p) => renderProductCard(p, { showTrust: true })).join('')
      : '<div class="empty-state">No products to show yet. Please check back soon.</div>';

    const best = bestSellers(products);
    if (bestGrid) {
      bestGrid.innerHTML = best.length
        ? best.map((p) => renderProductCard(p, { showTrust: true })).join('')
        : '<p class="meta">Best sellers appear when priced in-stock items are available.</p>';
    }

    initImageFadeIn(document);
  } catch (err) {
    featuredGrid.innerHTML = '';
    if (bestGrid) bestGrid.innerHTML = '';
    categoryTiles.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Could not load storefront', body: err.message, hints: [] }, {
      onRetry: loadHome,
    });
  }
}

initLayout({ pageTitle: 'Home' }).then(loadHome);