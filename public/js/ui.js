/** Global top progress bar, toasts, button loading states, image fade-in. */

let activeFetches = 0;

function progressEl() {
  let bar = document.querySelector('#global-progress');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'global-progress';
    bar.className = 'global-progress';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span class="global-progress-fill"></span>';
    document.body.prepend(bar);
  }
  return bar;
}

export function beginFetch() {
  activeFetches += 1;
  const bar = progressEl();
  bar.classList.add('active');
}

export function endFetch() {
  activeFetches = Math.max(0, activeFetches - 1);
  if (activeFetches === 0) {
    const bar = document.querySelector('#global-progress');
    bar?.classList.remove('active');
  }
}

export function initNavigationProgress() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.origin !== window.location.origin) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:')) return;
    if (a.download || a.hasAttribute('data-no-progress')) return;
    beginFetch();
    window.setTimeout(endFetch, 8000);
  });
  window.addEventListener('pageshow', endFetch);
}

function toastHost() {
  let host = document.querySelector('#toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    host.className = 'toast-host';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  return host;
}

/**
 * @param {string} message
 * @param {'success'|'error'|'info'} [variant]
 */
export function showToast(message, variant = 'success') {
  const host = toastHost();
  const el = document.createElement('div');
  el.className = `toast toast-${variant}`;
  el.textContent = message;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));
  window.setTimeout(() => {
    el.classList.remove('visible');
    window.setTimeout(() => el.remove(), 300);
  }, 3200);
}

/**
 * @param {HTMLButtonElement|null|undefined} button
 * @param {boolean} loading
 * @param {string} [loadingLabel]
 */
export function setButtonLoading(button, loading, loadingLabel = 'Loading…') {
  if (!button) return;
  if (loading) {
    if (!button.dataset.prevHtml) button.dataset.prevHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${loadingLabel}</span>`;
  } else {
    button.disabled = false;
    button.classList.remove('is-loading');
    if (button.dataset.prevHtml) {
      button.innerHTML = button.dataset.prevHtml;
      delete button.dataset.prevHtml;
    }
  }
}

/**
 * @param {ParentNode|null|undefined} root
 */
export function initImageFadeIn(root = document) {
  root.querySelectorAll('img.card-img, img.detail-image, .card-media-link img, .hero-collage img').forEach((img) => {
    if (!(img instanceof HTMLImageElement)) return;
    if (img.complete && img.naturalWidth) {
      img.classList.add('img-loaded');
      return;
    }
    const onLoad = () => {
      img.classList.add('img-loaded');
      img.removeEventListener('load', onLoad);
    };
    img.addEventListener('load', onLoad);
  });
}

/**
 * @param {{ label: string, href?: string }[]} crumbs
 */
export function renderBreadcrumbs(crumbs) {
  if (!crumbs?.length) return '';
  const parts = crumbs.map((c, i) => {
    const isLast = i === crumbs.length - 1;
    if (isLast || !c.href) {
      return `<span${isLast ? ' aria-current="page"' : ''}>${c.label}</span>`;
    }
    return `<a href="${c.href}">${c.label}</a>`;
  });
  return `<nav class="breadcrumb" aria-label="Breadcrumb">${parts.join(' <span aria-hidden="true">/</span> ')}</nav>`;
}