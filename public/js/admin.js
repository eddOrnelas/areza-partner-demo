import { escapeHtml, formatMoney, getQueryParam, renderAlert } from './utils.js';
import { beginFetch, endFetch, setButtonLoading } from './ui.js';

const root = document.querySelector('#admin-root');
const alerts = document.querySelector('#alerts');

let ordersCache = [];

async function api(path, options = {}) {
  beginFetch();
  try {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || res.statusText);
      err.status = res.status;
      err.details = data;
      throw err;
    }
    return data;
  } finally {
    endFetch();
  }
}

function adminSkeleton() {
  root.innerHTML = `
    <div class="admin-skeleton">
      <div class="skeleton skeleton-line w60"></div>
      <div class="skeleton skeleton-line w40"></div>
      <div class="admin-stats">
        ${[1, 2, 3].map(() => '<div class="stat-card skeleton-card"><div class="skeleton skeleton-line w40"></div><div class="skeleton skeleton-line w60"></div></div>').join('')}
      </div>
    </div>`;
}

function renderDisabled() {
  root.innerHTML = `
    <h1>Demo admin</h1>
    <div class="alert warn">
      <h2>Admin is disabled</h2>
      <p>Set <code>DEMO_ADMIN_PASSWORD</code> in your server environment (see <code>.env.example</code>), restart the app, then reload this page.</p>
    </div>`;
}

function renderLogin() {
  root.innerHTML = `
    <div class="admin-login">
      <h1>Demo admin</h1>
      <p class="meta">Sign in with the demo admin username and password configured on the server.</p>
      <form id="admin-login-form" class="admin-card">
        <label>Username
          <input type="text" name="username" autocomplete="username" required>
        </label>
        <label>Password
          <input type="password" name="password" autocomplete="current-password" required>
        </label>
        <div class="form-actions">
          <button type="submit" id="admin-login-btn">Sign in</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    alerts.innerHTML = '';
    const fd = new FormData(e.target);
    const username = fd.get('username');
    const password = fd.get('password');
    const btn = document.querySelector('#admin-login-btn');
    setButtonLoading(btn, true, 'Signing in…');
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      await loadDashboard();
    } catch (err) {
      renderAlert(alerts, {
        title: 'Sign-in failed',
        body: err.details?.error || err.message,
        hints: err.status === 401
          ? ['Check DEMO_ADMIN_USER (default admin) and DEMO_ADMIN_PASSWORD in your .env file.']
          : [],
      });
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

function catalogTestHtml(test) {
  if (!test) return '<p class="meta">—</p>';
  if (test.error) {
    return `<p class="alert error admin-alert">${escapeHtml(test.error)}</p>
      <p class="meta">${escapeHtml(test.guidance || '')}</p>`;
  }
  const ok = test.success;
  return `
    <p><span class="badge ${ok ? 'in-stock' : 'out-stock'}">${ok ? 'OK' : 'Failed'}</span>
      HTTP ${escapeHtml(String(test.httpStatus))} · ${escapeHtml(String(test.latencyMs))} ms</p>
    ${test.message ? `<p class="meta">${escapeHtml(test.message)}</p>` : ''}`;
}

function orderTimeline(order) {
  const steps = [
    { key: 'placed', label: 'Order placed', done: Boolean(order.createdAt), at: order.createdAt },
    { key: 'payment', label: 'Payment', done: order.paymentStatus === 'paid', at: order.paidAt, detail: order.paymentStatus },
    { key: 'fulfillment', label: 'Fulfillment', done: order.shipmentStatus && order.shipmentStatus !== 'pending', at: null, detail: order.shipmentStatus },
    { key: 'shipped', label: 'Shipped', done: Boolean(order.trackingNumber), at: null, detail: order.trackingNumber ? `Tracking ${order.trackingNumber}` : '' },
  ];
  return `
    <ol class="timeline">
      ${steps.map((step) => `
        <li class="timeline-step ${step.done ? 'done' : ''}">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div>
            <strong>${escapeHtml(step.label)}</strong>
            ${step.detail ? `<div class="meta">${escapeHtml(step.detail)}</div>` : ''}
            ${step.at ? `<div class="meta">${new Date(step.at).toLocaleString()}</div>` : ''}
          </div>
        </li>
      `).join('')}
    </ol>
  `;
}

function ordersTable(orders, statusFilter) {
  let rows = orders || [];
  if (statusFilter && statusFilter !== 'all') {
    rows = rows.filter((o) => o.paymentStatus === statusFilter || o.orderStatus === statusFilter);
  }
  if (!rows.length) {
    return '<p class="meta">No orders match this filter.</p>';
  }
  return `
    <table class="table">
      <thead>
        <tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        ${rows.map((order) => `
          <tr>
            <td><code>${escapeHtml(order.id)}</code></td>
            <td>${order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td>
            <td>${formatMoney(order.subtotal, order.currency)}</td>
            <td>${escapeHtml(order.paymentStatus)} / ${escapeHtml(order.orderStatus)}</td>
            <td><a href="/admin?orderId=${encodeURIComponent(order.id)}">Detail</a></td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

async function loadOrderDetail(orderId) {
  const panel = document.querySelector('#admin-order-detail');
  if (!panel) return;
  panel.innerHTML = '<div class="skeleton skeleton-line w80"></div>';
  try {
    const data = await api(`/api/orders/${encodeURIComponent(orderId)}`);
    const order = data.order;
    panel.innerHTML = `
      <div class="admin-order-detail-card">
        <div class="section-head">
          <h3>Order <code>${escapeHtml(order.id)}</code></h3>
          <a href="/admin?tab=orders" class="meta">Clear detail</a>
        </div>
        <p>
          <span class="badge ${order.paymentStatus === 'paid' ? 'in-stock' : 'unknown'}">${escapeHtml(order.paymentStatus)}</span>
          <span class="badge unknown">${escapeHtml(order.orderStatus)}</span>
        </p>
        ${orderTimeline(order)}
        <dl class="pricing-breakdown">
          <dt>Subtotal</dt><dd>${formatMoney(order.subtotal, order.currency)}</dd>
          <dt>Customer</dt>
          <dd>${escapeHtml(order.customer?.firstName || '')} ${escapeHtml(order.customer?.lastName || '')} · ${escapeHtml(order.customer?.email || '')}</dd>
        </dl>
      </div>`;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    panel.innerHTML = `<p class="alert error">${escapeHtml(err.message)}</p>`;
  }
}

function renderDashboard(data) {
  const { connection, catalog, orders, links, scopes, store } = data;
  ordersCache = orders.items || [];
  const tab = getQueryParam('tab') || (getQueryParam('orderId') ? 'orders' : 'overview');

  root.innerHTML = `
    <div class="admin-header-row">
      <h1>Demo admin</h1>
      <div class="row-actions">
        <button type="button" class="secondary" id="admin-refresh">Refresh</button>
        <button type="button" class="secondary" id="admin-logout">Sign out</button>
      </div>
    </div>
    <nav class="admin-tabs" aria-label="Admin sections">
      <a href="/admin" class="admin-tab ${tab === 'overview' ? 'active' : ''}">Overview</a>
      <a href="/admin?tab=orders" class="admin-tab admin-tab-orders ${tab === 'orders' ? 'active' : ''}">Orders</a>
    </nav>
    <div class="admin-stats">
      <div class="stat-card">
        <span class="stat-value">${escapeHtml(String(catalog.total ?? '—'))}</span>
        <span class="stat-label">Catalog products</span>
      </div>
      <div class="stat-card stat-card-orders">
        <span class="stat-value">${escapeHtml(String(orders.totalCount ?? orders.items?.length ?? '—'))}</span>
        <span class="stat-label">Orders (recent page)</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">${orders.revenue != null ? formatMoney(orders.revenue, orders.currency) : '—'}</span>
        <span class="stat-label">Paid revenue (recent)</span>
      </div>
    </div>
    <section id="admin-orders-panel" class="admin-card admin-card-wide admin-orders-prominent ${tab === 'orders' ? 'tab-active' : ''}">
      <div class="section-head">
        <h2>Orders &amp; lookup</h2>
        <select id="order-status-filter" aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="paid">Payment: paid</option>
          <option value="pending">Payment: pending</option>
          <option value="processing">Fulfillment: processing</option>
        </select>
      </div>
      <form id="admin-order-lookup" class="toolbar lookup-toolbar">
        <input type="search" name="orderId" id="admin-order-lookup-input" placeholder="Look up order by ID" aria-label="Order ID" value="${escapeHtml(getQueryParam('orderId') || '')}">
        <button type="submit" id="admin-lookup-btn">Look up</button>
      </form>
      <div id="admin-order-detail" aria-live="polite"></div>
      <div id="admin-orders-table">${ordersTable(ordersCache, 'all')}</div>
    </section>
    <div class="admin-grid">
      <section class="admin-card">
        <h2>API connection</h2>
        <dl class="stat-row">
          <div><dt>Partner API base</dt><dd><code>${escapeHtml(connection.apiBase)}</code></dd></div>
          <div><dt>Key configured</dt><dd>${connection.key.configured ? 'Yes' : 'No'}</dd></div>
          <div><dt>Key prefix</dt><dd>${connection.key.configured ? `<code class="key-mask">${escapeHtml(connection.key.maskedPrefix)}</code>` : '—'}</dd></div>
        </dl>
        <h3 class="admin-subhead">Catalog probe</h3>
        ${catalogTestHtml(connection.catalogTest)}
      </section>
      <section class="admin-card">
        <h2>Catalog sync</h2>
        <p>Status: <span class="badge ${catalog.syncStatus === 'live' ? 'in-stock' : 'unknown'}">${escapeHtml(catalog.syncStatus || 'unknown')}</span></p>
        <p class="meta">Last checked ${catalog.lastCheckedAt ? new Date(catalog.lastCheckedAt).toLocaleString() : '—'}</p>
        ${catalog.sample?.length ? `<ul class="sample-list">${catalog.sample.map((p) => `<li>${escapeHtml(p.name)} <span class="meta">(${escapeHtml(p.slug || p.id || '')}) ${p.inStock ? 'in stock' : 'check stock'}</span></li>`).join('')}</ul>` : '<p class="meta">No sample products.</p>'}
      </section>
      <section class="admin-card">
        <h2>Store settings</h2>
        <dl class="stat-row">
          <div><dt>STORE_NAME</dt><dd>${escapeHtml(store.storeName)}</dd></div>
          <div><dt>STORE_TAGLINE</dt><dd>${escapeHtml(store.storeTagline)}</dd></div>
          <div><dt>Success URL path</dt><dd><code>${escapeHtml(store.checkoutSuccessPath)}</code></dd></div>
          <div><dt>Cancel URL path</dt><dd><code>${escapeHtml(store.checkoutCancelPath)}</code></dd></div>
        </dl>
      </section>
      <section class="admin-card">
        <h2>Partner API scopes</h2>
        <table class="table scopes-table">
          <thead><tr><th>Scope</th><th>Used for</th></tr></thead>
          <tbody>
            ${scopes.map((row) => `<tr><td><code>${escapeHtml(row.scope)}</code></td><td>${escapeHtml(row.usedFor)}</td></tr>`).join('')}
          </tbody>
        </table>
      </section>
      <section class="admin-card">
        <h2>Developer resources</h2>
        <div class="admin-links">
          <a class="btn secondary" href="${escapeHtml(links.developerPortal)}" target="_blank" rel="noopener">Developer portal</a>
          <a class="btn secondary" href="${escapeHtml(links.openApiJson)}" target="_blank" rel="noopener">openapi.json</a>
        </div>
      </section>
    </div>`;

  document.querySelector('#admin-logout').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST', body: '{}' });
    renderLogin();
  });

  document.querySelector('#admin-refresh')?.addEventListener('click', async () => {
    const btn = document.querySelector('#admin-refresh');
    setButtonLoading(btn, true, 'Refreshing…');
    try {
      await loadDashboard();
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.querySelector('#order-status-filter')?.addEventListener('change', (e) => {
    const filter = e.target.value;
    document.querySelector('#admin-orders-table').innerHTML = ordersTable(ordersCache, filter);
  });

  document.querySelector('#admin-order-lookup')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = String(new FormData(e.target).get('orderId') || '').trim();
    if (!id) return;
    const btn = document.querySelector('#admin-lookup-btn');
    setButtonLoading(btn, true, 'Looking up…');
    try {
      window.history.replaceState(null, '', `/admin?tab=orders&orderId=${encodeURIComponent(id)}`);
      await loadOrderDetail(id);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  const orderId = getQueryParam('orderId');
  if (orderId) loadOrderDetail(orderId);
  if (tab === 'orders') {
    document.querySelector('#admin-orders-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function loadDashboard() {
  alerts.innerHTML = '';
  adminSkeleton();
  try {
    const data = await api('/api/admin/dashboard');
    renderDashboard(data);
  } catch (err) {
    if (err.status === 401) {
      renderLogin();
      return;
    }
    root.innerHTML = '';
    renderAlert(alerts, {
      title: 'Admin error',
      body: err.message,
      hints: [],
    });
  }
}

async function applyStoreBranding() {
  try {
    const cfg = await fetch('/api/config').then((r) => r.json());
    const name = cfg.storeName || 'Partner Store';
    document.querySelectorAll('[data-store-name]').forEach((el) => { el.textContent = name; });
    document.title = `Store admin · ${name}`;
  } catch {
    /* default branding stays */
  }
}

async function init() {
  await applyStoreBranding();
  try {
    const session = await api('/api/admin/session');
    if (!session.enabled) {
      renderDisabled();
      return;
    }
    if (session.authenticated) {
      await loadDashboard();
    } else {
      renderLogin();
    }
  } catch (err) {
    root.innerHTML = '';
    renderAlert(alerts, { title: 'Could not load admin', body: err.message, hints: [] });
  }
}

init();