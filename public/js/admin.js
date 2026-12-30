import { escapeHtml, formatMoney, renderAlert } from './utils.js';

const root = document.querySelector('#admin-root');
const alerts = document.querySelector('#alerts');

async function api(path, options = {}) {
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
      <p class="meta">Sign in with the demo admin password configured on the server. This area is for developers running the repo locally — not exposed to store customers.</p>
      <form id="admin-login-form" class="admin-card">
        <label>Password
          <input type="password" name="password" autocomplete="current-password" required>
        </label>
        <div class="form-actions">
          <button type="submit">Sign in</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    alerts.innerHTML = '';
    const password = new FormData(e.target).get('password');
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      await loadDashboard();
    } catch (err) {
      renderAlert(alerts, {
        title: 'Sign-in failed',
        body: err.details?.error || err.message,
        hints: err.status === 401 ? ['Check DEMO_ADMIN_PASSWORD in your .env file.'] : [],
      });
    }
  });
}

function catalogTestHtml(test) {
  if (!test) return '<p class="meta">—</p>';
  if (test.error) {
    return `<p class="alert error" style="margin-top:0">${escapeHtml(test.error)}</p>
      <p class="meta">${escapeHtml(test.guidance || '')}</p>`;
  }
  const ok = test.success;
  return `
    <p><span class="badge ${ok ? 'in-stock' : 'out-stock'}">${ok ? 'OK' : 'Failed'}</span>
      HTTP ${escapeHtml(String(test.httpStatus))} · ${escapeHtml(String(test.latencyMs))} ms</p>
    ${test.message ? `<p class="meta">${escapeHtml(test.message)}</p>` : ''}`;
}

function ordersTable(orders) {
  if (!orders?.length) {
    return '<p class="meta">No orders returned for this API key.</p>';
  }
  return `
    <table class="table">
      <thead>
        <tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        ${orders.map((order) => `
          <tr>
            <td><code>${escapeHtml(order.id)}</code></td>
            <td>${order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td>
            <td>${formatMoney(order.subtotal, order.currency)}</td>
            <td>${escapeHtml(order.paymentStatus)} / ${escapeHtml(order.orderStatus)}</td>
            <td><a href="/orders.html?id=${encodeURIComponent(order.id)}">Detail</a></td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

function renderDashboard(data) {
  const { connection, catalog, orders, links, scopes } = data;
  root.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem">
      <h1>Demo admin</h1>
      <button type="button" class="secondary" id="admin-logout">Sign out</button>
    </div>
    <p class="meta">Operational view for this demo server. API keys are never shown in full — only configuration status and a masked prefix.</p>
    <div class="admin-grid">
      <section class="admin-card">
        <h2>API connection</h2>
        <dl class="stat-row">
          <div><dt>Partner API base</dt><dd><code>${escapeHtml(connection.apiBase)}</code></dd></div>
          <div><dt>Key configured</dt><dd>${connection.key.configured ? 'Yes' : 'No'}</dd></div>
          <div><dt>Key prefix</dt><dd>${connection.key.configured ? `<code class="key-mask">${escapeHtml(connection.key.maskedPrefix)}</code>` : '—'}</dd></div>
        </dl>
        <h3 style="font-size:0.95rem;padding-top:0.75rem">Catalog probe</h3>
        ${catalogTestHtml(connection.catalogTest)}
      </section>
      <section class="admin-card">
        <h2>Catalog snapshot</h2>
        <p>Total products (this page): <strong>${escapeHtml(String(catalog.total ?? '—'))}</strong></p>
        ${catalog.sample?.length ? `<ul class="sample-list">${catalog.sample.map((p) => `<li>${escapeHtml(p.name)} <span class="meta">(${escapeHtml(p.slug || p.id || '')})</span></li>`).join('')}</ul>` : '<p class="meta">No sample products.</p>'}
      </section>
      <section class="admin-card">
        <h2>Recent orders</h2>
        ${ordersTable(orders.items)}
      </section>
      <section class="admin-card">
        <h2>Partner API scopes</h2>
        <p class="meta">Assign these in the <a href="${escapeHtml(links.developerPortal)}" target="_blank" rel="noopener">developer portal</a> for full demo functionality.</p>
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
          <a class="btn secondary" href="${escapeHtml(links.developerPortal)}" target="_blank" rel="noopener">developers.arezaportal.com</a>
          <a class="btn secondary" href="${escapeHtml(links.openApiJson)}" target="_blank" rel="noopener">openapi.json</a>
        </div>
      </section>
    </div>`;
  document.querySelector('#admin-logout').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST', body: '{}' });
    renderLogin();
  });
}

async function loadDashboard() {
  alerts.innerHTML = '';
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

async function init() {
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