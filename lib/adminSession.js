const crypto = require('crypto');

const COOKIE_NAME = 'areza_demo_admin';
const MAX_AGE_SEC = 60 * 60 * 24;

function getAdminUsername() {
  const raw = String(process.env.DEMO_ADMIN_USER ?? 'admin').trim();
  return raw || 'admin';
}

function getAdminPassword() {
  return String(process.env.DEMO_ADMIN_PASSWORD || '').trim();
}

function isAdminEnabled() {
  return Boolean(getAdminPassword());
}

function parseCookieHeader(header) {
  const out = {};
  String(header || '')
    .split(';')
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) return;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) out[key] = decodeURIComponent(val);
    });
  return out;
}

function signToken(password) {
  const exp = Date.now() + MAX_AGE_SEC * 1000;
  const payload = Buffer.from(JSON.stringify({ v: 1, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', password).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token, password) {
  if (!token || !password) return false;
  const parts = String(token).split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', password).update(payload).digest('base64url');
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || Date.now() > data.exp) return false;
    return true;
  } catch {
    return false;
  }
}

function maskPartnerKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) {
    return { configured: false, maskedPrefix: null };
  }
  if (key.length <= 10) {
    return { configured: true, maskedPrefix: 'arez_pk_***' };
  }
  return { configured: true, maskedPrefix: `${key.slice(0, 10)}…` };
}

function setAdminCookie(res, password) {
  const token = signToken(password);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${secure}`,
  );
}

function clearAdminCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
}

function isRequestAuthenticated(req) {
  const password = getAdminPassword();
  if (!password) return false;
  const cookies = parseCookieHeader(req.headers.cookie);
  return verifyToken(cookies[COOKIE_NAME], password);
}

function timingSafeEqualString(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function verifyAdminCredentials(username, password) {
  const expectedPassword = getAdminPassword();
  if (!expectedPassword) return false;
  const userOk = timingSafeEqualString(username, getAdminUsername());
  const passOk = timingSafeEqualString(password, expectedPassword);
  return userOk && passOk;
}

module.exports = {
  COOKIE_NAME,
  clearAdminCookie,
  getAdminPassword,
  getAdminUsername,
  isAdminEnabled,
  isRequestAuthenticated,
  maskPartnerKey,
  setAdminCookie,
  timingSafeEqualString,
  verifyAdminCredentials,
};