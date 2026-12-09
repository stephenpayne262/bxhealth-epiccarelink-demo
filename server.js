const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const configManager = require('./configManager');

const PORT = Number(process.env.PORT || 3010);
const OIDC_DEBUG = process.env.OIDC_DEBUG === 'true';
const SESSION_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_SESSIONS = 1000;
const OIDC_REQUEST_TIMEOUT_MS = 10000;

// Initialize CONFIG from environment variables
let CONFIG = buildConfigFromEnv();

function buildConfigFromEnv() {
  return {
    apps: {
      epiccarelink: {
        clientId: process.env.CLIENT_ID || 'epiccarelink',
        clientSecret: process.env.CLIENT_SECRET || 'epicsecret',
        tokenEndpointAuthMethod: process.env.TOKEN_ENDPOINT_AUTH_METHOD || 'client_secret_post',
        redirectUri: process.env.REDIRECT_URI || `http://localhost:${PORT}/epiccarelink/auth/callback`,
        postLogoutRedirectUri: process.env.POST_LOGOUT_REDIRECT_URI || `${new URL(process.env.REDIRECT_URI || `http://localhost:${PORT}/epiccarelink/auth/callback`).origin}/`,
        issuer: process.env.ISSUER || 'https://openam-scp-1025.forgeblocks.com:443/am/oauth2/realms/root/realms/alpha'
      },
      mychart: {
        clientId: process.env.MYCHART_CLIENT_ID || 'demo-mychart',
        clientSecret: process.env.MYCHART_CLIENT_SECRET || 'demomychartsecret',
        tokenEndpointAuthMethod: process.env.MYCHART_TOKEN_ENDPOINT_AUTH_METHOD || 'client_secret_basic',
        redirectUri: process.env.MYCHART_REDIRECT_URI || `http://localhost:${PORT}/mychart/auth/callback`,
        postLogoutRedirectUri: process.env.MYCHART_POST_LOGOUT_REDIRECT_URI || `${new URL(process.env.MYCHART_REDIRECT_URI || `http://localhost:${PORT}/mychart/auth/callback`).origin}/`,
        issuer: process.env.ISSUER || 'https://openam-scp-1025.forgeblocks.com:443/am/oauth2/realms/root/realms/alpha'
      },
      'mychart-pingone': {
        clientId: process.env.MYCHART_PINGONE_CLIENT_ID || '',
        clientSecret: process.env.MYCHART_PINGONE_CLIENT_SECRET || '',
        tokenEndpointAuthMethod: process.env.MYCHART_PINGONE_TOKEN_ENDPOINT_AUTH_METHOD || 'client_secret_basic',
        discoveryUrl: process.env.MYCHART_PINGONE_DISCOVERY_URL || '',
        scope: process.env.MYCHART_PINGONE_SCOPE || 'openid profile email',
        redirectUri: process.env.MYCHART_PINGONE_REDIRECT_URI || `http://localhost:${PORT}/mychart-pingone/auth/callback`,
        postLogoutRedirectUri: process.env.MYCHART_PINGONE_POST_LOGOUT_REDIRECT_URI || `${new URL(process.env.MYCHART_PINGONE_REDIRECT_URI || `http://localhost:${PORT}/mychart-pingone/auth/callback`).origin}/`,
        issuer: process.env.MYCHART_PINGONE_ISSUER || ''
      },
      'epiccare-pingone': {
        clientId: process.env.EPICCARE_PINGONE_CLIENT_ID || '',
        clientSecret: process.env.EPICCARE_PINGONE_CLIENT_SECRET || '',
        tokenEndpointAuthMethod: process.env.EPICCARE_PINGONE_TOKEN_ENDPOINT_AUTH_METHOD || 'client_secret_basic',
        discoveryUrl: process.env.EPICCARE_PINGONE_DISCOVERY_URL || '',
        scope: process.env.EPICCARE_PINGONE_SCOPE || 'openid profile email',
        redirectUri: process.env.EPICCARE_PINGONE_REDIRECT_URI || `http://localhost:${PORT}/epiccare-pingone/auth/callback`,
        postLogoutRedirectUri: process.env.EPICCARE_PINGONE_POST_LOGOUT_REDIRECT_URI || `${new URL(process.env.EPICCARE_PINGONE_REDIRECT_URI || `http://localhost:${PORT}/epiccare-pingone/auth/callback`).origin}/`,
        issuer: process.env.EPICCARE_PINGONE_ISSUER || ''
      }
    },
    scope: process.env.SCOPE || 'openid profile email',
    discoveryUrl: process.env.DISCOVERY_URL || 'https://openam-scp-1025.forgeblocks.com/am/oauth2/realms/root/realms/alpha/.well-known/openid-configuration',
    jwksUri: process.env.JWKS_URI || '',
    endSessionEndpoint: process.env.END_SESSION_ENDPOINT || '',
    authorizationEndpoint: process.env.AUTHORIZATION_ENDPOINT || 'https://openam-scp-1025.forgeblocks.com/am/oauth2/alpha/authorize',
    tokenEndpoint: process.env.TOKEN_ENDPOINT || 'https://openam-scp-1025.forgeblocks.com/am/oauth2/alpha/access_token',
    userInfoEndpoint: process.env.USERINFO_ENDPOINT || 'https://openam-scp-1025.forgeblocks.com/am/oauth2/alpha/userinfo',
    issuer: process.env.ISSUER || 'https://openam-scp-1025.forgeblocks.com:443/am/oauth2/realms/root/realms/alpha',
    registerAuthIndexType: process.env.AIC_REGISTER_AUTH_INDEX_TYPE || '',
    registerAuthIndexValue: process.env.AIC_REGISTER_AUTH_INDEX_VALUE || '',
    recoverAuthIndexType: process.env.AIC_RECOVER_AUTH_INDEX_TYPE || '',
    recoverAuthIndexValue: process.env.AIC_RECOVER_AUTH_INDEX_VALUE || ''
  };
}

// Apply app config from stored configuration
function applyConfigFromTenant(tenantConfig, appName) {
  if (!CONFIG.apps[appName]) return;
  const appConfig = tenantConfig.apps[appName];
  if (!appConfig) return;
  
  CONFIG.apps[appName].clientId = appConfig.clientId;
  CONFIG.apps[appName].clientSecret = appConfig.clientSecret;
  CONFIG.apps[appName].tokenEndpointAuthMethod = appConfig.tokenEndpointAuthMethod;
  if (appConfig.discoveryUrl) CONFIG.apps[appName].discoveryUrl = appConfig.discoveryUrl;
  if (appConfig.scope) CONFIG.apps[appName].scope = appConfig.scope;
  if (appConfig.issuer) CONFIG.apps[appName].issuer = appConfig.issuer;
}

// Apply all app configs for a tenant
function applyFullConfig(tenantConfig) {
  if (!tenantConfig || !tenantConfig.apps) return;
  for (const appName of Object.keys(CONFIG.apps)) {
    applyConfigFromTenant(tenantConfig, appName);
  }
  // Update shared AIC settings if present
  if (tenantConfig.apps.epiccarelink?.issuer) {
    CONFIG.issuer = tenantConfig.apps.epiccarelink.issuer;
    CONFIG.discoveryUrl = tenantConfig.apps.epiccarelink.discoveryUrl || CONFIG.discoveryUrl;
  }
}

for (const [app, config] of Object.entries(CONFIG.apps)) {
  if (!['client_secret_basic', 'client_secret_post'].includes(config.tokenEndpointAuthMethod)) {
    throw new Error(`Unsupported token endpoint authentication method for ${app}: ${config.tokenEndpointAuthMethod}`);
  }
}

function getAppConfig(app = 'epiccarelink') {
  const appConfig = CONFIG.apps[app];
  if (!appConfig) throw new Error(`Unknown demo app: ${app}`);
  return appConfig;
}

function isPingOneApp(app) {
  return app === 'mychart-pingone' || app === 'epiccare-pingone';
}

function getClientConfig(app = 'epiccarelink') {
  const appConfig = getAppConfig(app);
  return {
    clientId: appConfig.clientId,
    clientSecret: appConfig.clientSecret,
    tokenEndpointAuthMethod: appConfig.tokenEndpointAuthMethod
  };
}

function buildTokenRequest(client, tokenBody) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (client.tokenEndpointAuthMethod === 'client_secret_basic') {
    const encodedCredentials = new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret
    });
    const credentials = encodedCredentials.toString().split('&').map(part => part.slice(part.indexOf('=') + 1));
    headers.Authorization = `Basic ${Buffer.from(credentials.join(':')).toString('base64')}`;
    tokenBody.delete('client_id');
    tokenBody.delete('client_secret');
  } else if (client.tokenEndpointAuthMethod === 'client_secret_post') {
    tokenBody.set('client_id', client.clientId);
    tokenBody.set('client_secret', client.clientSecret);
  } else {
    throw new Error(`Unsupported token endpoint authentication method: ${client.tokenEndpointAuthMethod}`);
  }
  return { method: 'POST', headers, body: tokenBody.toString() };
}

const sessions = new Map();
const configSessions = new Map(); // Maps sessionId (from cookie) to { aicConfigId, pingoneConfigId, startedAt }

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [state, session] of sessions) {
    if (now - session.createdAt >= SESSION_TTL_MS) sessions.delete(state);
  }
  for (const [sessionId, session] of configSessions) {
    if (now - session.startedAt >= SESSION_TTL_MS) configSessions.delete(sessionId);
  }
}

const oauthErrors = new Set([
  'invalid_request', 'unauthorized_client', 'access_denied', 'unsupported_response_type',
  'invalid_scope', 'server_error', 'temporarily_unavailable', 'login_required',
  'interaction_required', 'consent_required', 'invalid_client', 'invalid_grant'
]);
const validationErrors = new Set([
  'ERR_JWT_EXPIRED', 'ERR_JWT_CLAIM_VALIDATION_FAILED', 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWKS_TIMEOUT', 'ERR_JWT_INVALID', 'ERR_JWS_INVALID'
]);

function logOidc(context, event, details = {}, level = 'debug') {
  if (!OIDC_DEBUG && level === 'debug') return;
  const entry = {
    timestamp: new Date().toISOString(), level, event,
    correlationId: context.correlationId, app: context.app, flow: context.flow,
    elapsedMs: Math.max(0, Date.now() - context.startedAt)
  };
  // Only allow diagnostic metadata, never arbitrary request/response fields.
  for (const key of ['hasCode', 'hasState', 'stateMatched', 'hasProviderError', 'usingFallback']) {
    if (typeof details[key] === 'boolean') entry[key] = details[key];
  }
  for (const key of ['httpStatus', 'durationMs']) {
    if (Number.isFinite(details[key])) entry[key] = details[key];
  }
  if (details.oauthError !== undefined) {
    entry.oauthError = oauthErrors.has(details.oauthError) ? details.oauthError : 'redacted';
  }
  if (details.providerReason !== undefined) {
    entry.providerReason = details.providerReason === 'Verification failed' ? 'verification_failed' : 'redacted';
  }
  if (details.validationCode !== undefined) {
    entry.validationCode = validationErrors.has(details.validationCode) ? details.validationCode : 'validation_failed';
  }
  if (['MYCHART_PINGONE_CLIENT_ID', 'MYCHART_PINGONE_CLIENT_SECRET', 'MYCHART_PINGONE_DISCOVERY_URL',
    'MYCHART_PINGONE_SCOPE', 'EPICCARE_PINGONE_CLIENT_ID', 'EPICCARE_PINGONE_CLIENT_SECRET',
    'EPICCARE_PINGONE_DISCOVERY_URL', 'EPICCARE_PINGONE_SCOPE',
    'issuer', 'authorization_endpoint', 'token_endpoint', 'jwks_uri',
    'userinfo_endpoint', 'end_session_endpoint'].includes(details.configurationField)) {
    entry.configurationField = details.configurationField;
  }
  console[level === 'debug' ? 'log' : level](JSON.stringify(entry));
}

const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const loginHtml = fs.readFileSync(path.join(__dirname, 'login.html'), 'utf8');
const epiccarelinkHtml = fs.readFileSync(path.join(__dirname, 'epiccarelink.html'), 'utf8');
const mychartHtml = fs.readFileSync(path.join(__dirname, 'mychart.html'), 'utf8');

function renderMyChartPage(app) {
  const isPingOne = isPingOneApp(app);
  return mychartHtml
    .replaceAll('{{APP_PATH}}', `/${app}`)
    .replaceAll('{{PROVIDER}}', isPingOne ? 'PingOne and DaVinci' : 'PingOne AIC');
}

function renderEpicCareLinkPage(app) {
  const isPingOne = isPingOneApp(app);
  return epiccarelinkHtml
    .replaceAll('{{APP_PATH}}', `/${app}`)
    .replaceAll('{{PROVIDER}}', isPingOne ? 'PingOne and DaVinci' : 'PingOne AIC')
    .replace('{{FLOW_GUIDANCE}}', isPingOne
      ? 'Configure DaVinci to branch on flowType=login, flowType=register, and flowType=reset.'
      : 'Use the AIC authIndex settings to route registration and recovery journeys.');
}

function send(res, status, body, type = 'text/html; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function randomString(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sha256base64url(input) {
  return crypto.createHash('sha256').update(input).digest('base64url');
}

// Configuration Admin Authentication
const CONFIG_ADMIN = process.env.CONFIG_ADMIN || 'admin';
const CONFIG_PWD = process.env.CONFIG_PWD || 'demo-password';
const CONFIG_ADMIN_COOKIE_NAME = '__config_session';
const CONFIG_ADMIN_SESSION_TTL = 60 * 60 * 1000; // 1 hour

const configAdminSessions = new Map(); // Maps sessionToken to { createdAt, expiresAt }

function generateConfigAdminToken() {
  return crypto.randomBytes(32).toString('hex');
}

function isConfigAdminAuthenticated(req) {
  const cookies = req.headers.cookie || '';
  const match = cookies.match(new RegExp(`${CONFIG_ADMIN_COOKIE_NAME}=([^;]+)`));
  if (!match) return false;
  
  const token = match[1];
  const session = configAdminSessions.get(token);
  if (!session) return false;
  
  if (Date.now() > session.expiresAt) {
    configAdminSessions.delete(token);
    return false;
  }
  
  return true;
}

function setConfigAdminCookie(res) {
  const token = generateConfigAdminToken();
  const expiresAt = Date.now() + CONFIG_ADMIN_SESSION_TTL;
  configAdminSessions.set(token, { createdAt: Date.now(), expiresAt });
  
  const cookieValue = `${CONFIG_ADMIN_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(CONFIG_ADMIN_SESSION_TTL / 1000)}`;
  res.setHeader('Set-Cookie', cookieValue);
  
  return token;
}

function handleConfigAdminLogin(req, res) {
  let body = '';
  req.on('data', chunk => {
    body += chunk.toString();
    if (body.length > 65536) {
      req.socket.destroy();
    }
  });
  
  req.on('end', () => {
    try {
      const payload = JSON.parse(body);
      const { username, password } = payload;
      
      if (username === CONFIG_ADMIN && password === CONFIG_PWD) {
        setConfigAdminCookie(res);
        send(res, 200, JSON.stringify({ success: true }), 'application/json');
      } else {
        send(res, 401, JSON.stringify({ success: false, error: 'Invalid credentials' }), 'application/json');
      }
    } catch (err) {
      send(res, 400, JSON.stringify({ success: false, error: 'Invalid request' }), 'application/json');
    }
  });
}

async function loadDiscovery(app = 'epiccarelink', diagnostic) {
  const isPingOne = isPingOneApp(app);
  const discoveryUrl = isPingOne ? getAppConfig(app).discoveryUrl : CONFIG.discoveryUrl;
  if (!discoveryUrl) return null;
  const startedAt = Date.now();
  logOidc(diagnostic, 'discovery.started');
  try {
    const response = await fetch(discoveryUrl, { signal: AbortSignal.timeout(OIDC_REQUEST_TIMEOUT_MS) });
    logOidc(diagnostic, 'discovery.response', { httpStatus: response.status, durationMs: Date.now() - startedAt });
    if (!response.ok) throw new Error(`Discovery failed: ${response.status}`);
    const discovery = await response.json();
    logOidc(diagnostic, 'discovery.completed', { durationMs: Date.now() - startedAt });
    return discovery;
  } catch (error) {
    logOidc(diagnostic, 'discovery.failed', { durationMs: Date.now() - startedAt, usingFallback: !isPingOne }, 'warn');
    if (isPingOne) throw new Error("PingOne discovery is unavailable. Check this demo's discovery URL and provider connectivity.");
    return null;
  }
}

async function resolveEndpoints(app = 'epiccarelink', diagnostic) {
  if (isPingOneApp(app)) {
    const config = getAppConfig(app);
    const prefix = app === 'epiccare-pingone' ? 'EPICCARE_PINGONE' : 'MYCHART_PINGONE';
    for (const [key, name] of [
      ['clientId', `${prefix}_CLIENT_ID`],
      ['clientSecret', `${prefix}_CLIENT_SECRET`],
      ['discoveryUrl', `${prefix}_DISCOVERY_URL`]
    ]) {
      if (!config[key]) {
        logOidc(diagnostic, 'configuration.invalid', { configurationField: name }, 'error');
        throw new Error(`Configure ${name} to use this PingOne demo.`);
      }
    }
    if (new URL(config.discoveryUrl).protocol !== 'https:') {
      logOidc(diagnostic, 'configuration.invalid', { configurationField: `${prefix}_DISCOVERY_URL` }, 'error');
      throw new Error(`${prefix}_DISCOVERY_URL must use HTTPS.`);
    }
    if (!config.scope.split(/\s+/).includes('openid')) {
      logOidc(diagnostic, 'configuration.invalid', { configurationField: `${prefix}_SCOPE` }, 'error');
      throw new Error(`${prefix}_SCOPE must include openid.`);
    }
    const discovery = await loadDiscovery(app, diagnostic);
    for (const name of ['issuer', 'authorization_endpoint', 'token_endpoint', 'jwks_uri']) {
      if (!discovery?.[name] || new URL(discovery[name]).protocol !== 'https:') {
        logOidc(diagnostic, 'discovery.invalid_metadata', { configurationField: name }, 'error');
        throw new Error(`PingOne discovery must provide an HTTPS ${name}.`);
      }
    }
    for (const name of ['userinfo_endpoint', 'end_session_endpoint']) {
      if (discovery[name] && new URL(discovery[name]).protocol !== 'https:') {
        logOidc(diagnostic, 'discovery.invalid_metadata', { configurationField: name }, 'error');
        throw new Error(`PingOne discovery must provide an HTTPS ${name}.`);
      }
    }
    return {
      authorizationEndpoint: discovery.authorization_endpoint,
      tokenEndpoint: discovery.token_endpoint,
      userInfoEndpoint: discovery.userinfo_endpoint || null,
      jwksUri: discovery.jwks_uri,
      endSessionEndpoint: discovery.end_session_endpoint || null,
      issuer: discovery.issuer,
      claimsSupported: discovery.claims_supported || []
    };
  }
  const discovery = await loadDiscovery(app, diagnostic);
  return {
    authorizationEndpoint: discovery?.authorization_endpoint || CONFIG.authorizationEndpoint,
    tokenEndpoint: discovery?.token_endpoint || CONFIG.tokenEndpoint,
    userInfoEndpoint: discovery?.userinfo_endpoint || CONFIG.userInfoEndpoint,
    jwksUri: discovery?.jwks_uri || CONFIG.jwksUri || null,
    endSessionEndpoint: discovery?.end_session_endpoint || CONFIG.endSessionEndpoint || null,
    issuer: discovery?.issuer || CONFIG.issuer,
    claimsSupported: discovery?.claims_supported || []
  };
}

const jwksCache = new Map();

async function verifyIdToken(token, expectedNonce, endpoints, clientId) {
  if (!token || !endpoints.jwksUri) {
    throw new Error('ID token or JWKS URI is missing');
  }

  const { createRemoteJWKSet, jwtVerify } = await import('jose');
  const jwksUrl = new URL(endpoints.jwksUri);
  let jwks = jwksCache.get(jwksUrl.href);
  if (!jwks) {
    jwks = createRemoteJWKSet(jwksUrl);
    jwksCache.set(jwksUrl.href, jwks);
  }

  const { payload } = await jwtVerify(token, jwks, {
    issuer: endpoints.issuer,
    audience: clientId,
    algorithms: ['RS256', 'PS256', 'ES256'],
    requiredClaims: ['iss', 'sub', 'aud', 'exp', 'iat'],
    maxTokenAge: '10m',
    clockTolerance: 5
  });

  if (payload.nonce !== expectedNonce) {
    throw new Error('ID token nonce mismatch');
  }
  if (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId) {
    throw new Error('ID token authorized party mismatch');
  }

  return payload;
}

function extractMappedClaims(claims = {}, userInfo = {}) {
  const merged = { ...claims, ...userInfo };
  const address = merged.address || {};
  return {
    'Email Address': merged.email || '',
    'Date of Birth': merged.birthdate || '',
    'Zip Code': merged.postal_code || address.postal_code || '',
    'Full Name': merged.name || [merged.given_name, merged.family_name].filter(Boolean).join(' '),
    'Home Phone': merged.phone_number || ''
  };
}

function buildClaimsParameter() {
  return JSON.stringify({
    id_token: {
      given_name: { essential: false },
      family_name: { essential: false },
      birthdate: { essential: false },
      name: { essential: false },
      email: { essential: false },
      postal_code: { essential: false },
      phone_number: { essential: false }
    },
    userinfo: {
      given_name: { essential: false },
      family_name: { essential: false },
      birthdate: { essential: false },
      name: { essential: false },
      email: { essential: false },
      postal_code: { essential: false },
      phone_number: { essential: false }
    }
  });
}

function serializeForInlineScript(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, character =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

function renderPostLoginPage({ flow, app, tokenResponse, idTokenClaims, userInfo, mappedClaims }) {
  const isMyChart = app.startsWith('mychart');
  const isPingOne = isPingOneApp(app);
  const appTitle = isMyChart ? 'Demo MyChart' : 'EpicCare Link';
  const appPath = `/${app}`;
  const provider = isPingOne ? 'PingOne and DaVinci' : 'PingOne AIC';
  const demoData = serializeForInlineScript({ flow, tokenResponse, idTokenClaims, userInfo, mappedClaims });
  const isReset = flow === 'reset';
  const needsPasswordStep = flow === 'register' || isReset;
  const passwordStepEyebrow = isReset ? `${appTitle} | Account recovery` : `${appTitle} | Initial account setup`;
  const accountName = isMyChart ? 'Epic MyChart' : 'EpicCare Link';
  const passwordStepTitle = isReset
    ? `Recover your ${accountName} account`
    : (isMyChart ? 'Create your Epic MyChart Password' : 'Set an initial EpicCare Link password');
  const passwordStepIntro = isReset
    ? `Your identity is verified. Provide a new Epic password to recover your ${accountName} account.`
    : `Your identity is verified. Set an initial password for your mock Epic ${accountName} account.`;
  const passwordStepAction = isReset ? 'Set new Epic password' : 'Set initial password';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${appTitle} | BX-Health Demo</title>
<style>
:root {
  --ink: #17324d;
  --muted: #65788b;
  --line: #dce5ec;
  --paper: #ffffff;
  --canvas: #f2f6f8;
  --blue: #17618c;
  --blue-dark: #103d61;
  --blue-soft: #e9f2f7;
  --green: #247149;
  --green-soft: #e8f4ed;
  --red: #a52b3a;
  --shadow: 0 16px 40px rgba(24, 52, 77, 0.09);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; min-height: 100vh; background: var(--canvas); color: var(--ink); font-family: Inter, Arial, sans-serif; }
button, input { font: inherit; }
.topbar { min-height: 68px; display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 12px clamp(18px, 5vw, 72px); background: var(--paper); border-bottom: 1px solid var(--line); }
.brand { display: flex; align-items: center; gap: 12px; color: var(--ink); text-decoration: none; font-weight: 700; }
.brand img { width: 38px; height: 38px; object-fit: contain; }
.brand-name { display: grid; gap: 2px; }
.brand-name small { color: var(--muted); font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.brand-name strong { font-size: 15px; }
.topbar-actions { display: flex; align-items: center; gap: 14px; }
.demo-label { color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.top-link { color: var(--blue); font-size: 13px; font-weight: 700; text-decoration: none; }
.logout-form { display: inline-flex; margin: 0; }
.logout-button { padding: 0; border: 0; background: none; cursor: pointer; }
.top-link:hover { text-decoration: underline; }
.setup-wrap { width: min(100% - 32px, 760px); margin: 34px auto 56px; }
.setup-banner { position: relative; min-height: 108px; display: grid; place-items: center; overflow: hidden; border: 1px solid #dbe5eb; border-radius: 14px; background-color: #f9fbfc; background-image: radial-gradient(circle at 20px 22px, rgba(23, 97, 140, 0.07) 1px, transparent 2px), radial-gradient(circle at 52px 46px, rgba(23, 97, 140, 0.05) 1px, transparent 2px); background-size: 70px 64px; }
.lock-mark { position: relative; width: 46px; height: 36px; margin-top: 18px; border-radius: 9px; background: #f2b528; box-shadow: 0 8px 16px rgba(147, 108, 17, 0.2); }
.lock-mark::before { content: ""; position: absolute; left: 12px; top: -20px; width: 20px; height: 24px; border: 5px solid #d4dee6; border-bottom: 0; border-radius: 15px 15px 0 0; }
.lock-mark::after { content: ""; position: absolute; left: 21px; top: 12px; width: 4px; height: 11px; border-radius: 3px; background: var(--blue-dark); }
.verified-banner { display: flex; align-items: center; gap: 9px; margin: 22px 0 24px; padding: 12px 14px; border: 1px solid #cce4d4; border-radius: 7px; background: var(--green-soft); color: var(--green); font-size: 13px; font-weight: 700; }
.check-mark { width: 18px; height: 18px; display: grid; place-items: center; flex: 0 0 18px; border-radius: 50%; background: var(--green); color: #fff; font-size: 12px; }
.setup-content { width: min(100%, 480px); margin: 0 auto; padding: 0 8px; }
.eyebrow { margin: 0 0 9px; color: var(--blue); font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
h1 { margin: 0 0 9px; color: var(--ink); font-size: 27px; line-height: 1.18; }
.intro { margin: 0 0 19px; color: var(--muted); font-size: 14px; line-height: 1.6; }
.identity-line { margin: -5px 0 20px; padding: 10px 12px; border-left: 3px solid #8bb6ce; background: #edf4f7; color: #3d5b70; font-size: 13px; overflow-wrap: anywhere; }
.field { margin: 0 0 15px; }
.field label { display: block; margin-bottom: 6px; color: var(--ink); font-size: 13px; font-weight: 700; }
.field input { width: 100%; height: 44px; padding: 0 12px; border: 1px solid #bdcbd5; border-radius: 6px; background: #fff; color: var(--ink); font-size: 14px; }
.field input:focus { border-color: var(--blue); outline: 3px solid rgba(23, 97, 140, 0.13); }
.field-hint { margin: 6px 0 0; color: var(--muted); font-size: 11px; line-height: 1.5; }
.form-error { min-height: 20px; margin: 4px 0 7px; color: var(--red); font-size: 12px; }
.primary-action { width: 100%; min-height: 44px; border: 0; border-radius: 5px; background: var(--blue); color: #fff; font-size: 14px; font-weight: 700; cursor: pointer; }
.primary-action:hover { background: var(--blue-dark); }
.primary-action:focus-visible, .copy-button:focus-visible, .top-link:focus-visible { outline: 3px solid #78aeca; outline-offset: 2px; }
.fine-note { margin: 16px 0 0; color: #758696; font-size: 11px; line-height: 1.55; }
.fine-note strong { color: #526a7d; }
.demo-footer { margin-top: 28px; padding-top: 13px; border-top: 1px solid var(--line); color: #8392a0; font-size: 11px; text-align: center; }
.dashboard-wrap { width: min(100% - 32px, 1160px); margin: 30px auto 60px; }
.welcome-panel { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 24px; padding: 26px 30px; border-radius: 12px; background: var(--blue-dark); color: #fff; }
.welcome-panel .eyebrow { color: #a9d0e2; }
.welcome-panel h1 { color: #fff; font-size: 30px; }
.welcome-panel p { max-width: 64ch; margin: 8px 0 0; color: #e3eef4; font-size: 14px; line-height: 1.6; }
.section { margin-top: 22px; }
.section-heading { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.section-heading h2 { margin: 0; font-size: 18px; }
.section-heading p { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
.profile-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.profile-item, .token-card, .claims-panel { min-width: 0; border: 1px solid var(--line); border-radius: 8px; background: var(--paper); box-shadow: var(--shadow); }
.profile-item { padding: 14px; }
.profile-item dt { margin-bottom: 7px; color: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; }
.profile-item dd { margin: 0; color: var(--ink); font-size: 14px; overflow-wrap: anywhere; white-space: pre-wrap; }
.token-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.token-card { padding: 15px; }
.token-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.token-head h3 { margin: 0; font-size: 14px; }
.copy-button { min-height: 34px; padding: 0 11px; border: 1px solid #a9c2d1; border-radius: 5px; background: #f5fafc; color: var(--blue-dark); font-size: 12px; font-weight: 700; cursor: pointer; }
.copy-button:hover { background: var(--blue-soft); }
.copy-status { min-height: 17px; margin: 6px 0 0; color: var(--green); font-size: 11px; }
.token-details { margin-top: 7px; }
.token-details summary { color: var(--blue); font-size: 12px; cursor: pointer; }
.token-raw { max-height: 180px; margin: 8px 0 0; padding: 10px; overflow: auto; border-radius: 5px; background: #f2f6f8; color: #244258; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; white-space: pre-wrap; }
.claims-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.claims-panel { padding: 18px; }
.claims-panel h3 { margin: 0 0 12px; font-size: 15px; }
.claim-list { display: grid; grid-template-columns: minmax(100px, 0.7fr) minmax(0, 1.3fr); gap: 0 14px; margin: 0; }
.claim-list dt, .claim-list dd { padding: 9px 0; border-bottom: 1px solid #edf1f4; font-size: 12px; line-height: 1.45; overflow-wrap: anywhere; white-space: pre-wrap; }
.claim-list dt { color: var(--muted); font-weight: 700; }
.claim-list dd { margin: 0; color: var(--ink); }
.empty-state { color: var(--muted); font-size: 13px; }
@media (max-width: 740px) {
  .topbar { padding: 12px 16px; }
  .demo-label { display: none; }
  .setup-wrap { margin-top: 20px; }
  .welcome-panel { align-items: flex-start; flex-direction: column; padding: 22px; }
  .profile-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .token-grid, .claims-grid { grid-template-columns: 1fr; }
}
@media (max-width: 440px) {
  .brand img { width: 32px; height: 32px; }
  .brand-name strong { font-size: 13px; }
  .top-link { font-size: 12px; }
  h1 { font-size: 23px; }
  .profile-grid { grid-template-columns: 1fr; }
  .claim-list { grid-template-columns: 1fr; }
  .claim-list dd { padding-top: 0; }
}
</style>
</head>
<body>
  <header class="topbar">
    <a class="brand" href="${appPath}" aria-label="BX-Health demo home">
      <img src="https://demo.bxindustry.org/health/logo.svg" alt="" />
      <span class="brand-name"><small>BX-Health demo</small><strong>${appTitle}</strong></span>
    </a>
    <div class="topbar-actions">
      <span class="demo-label">${isMyChart || isPingOne ? `${provider} identity demo` : 'Epic Toolbox integration'}</span>
      <form class="logout-form" action="${appPath}/auth/logout" method="post">
        <input type="hidden" name="id_token_hint" value="${escapeHtml(tokenResponse.id_token || '')}" />
        <button class="top-link logout-button" type="submit">Logout</button>
      </form>
    </div>
  </header>
  <main>
    <section class="setup-wrap" id="password-step" aria-labelledby="setup-title"${needsPasswordStep ? '' : ' hidden'}>
      <div class="setup-banner" aria-hidden="true"><span class="lock-mark"></span></div>
      <div class="verified-banner"><span class="check-mark" aria-hidden="true">&#10003;</span><span>Your identity was successfully verified with Ping.</span></div>
      <div class="setup-content">
        <p class="eyebrow">${passwordStepEyebrow}</p>
        <h1 id="setup-title">${passwordStepTitle}</h1>
        <p class="intro">${passwordStepIntro}</p>
        <p class="identity-line" id="provider-identity">${isMyChart ? 'Verified demo patient' : 'Verified external provider'}</p>
        <form id="password-form" novalidate>
          <div class="field">
            <label for="initial-password">Password</label>
            <input id="initial-password" type="password" minlength="4" maxlength="256" autocomplete="new-password" required />
            <p class="field-hint">Use between 4 and 256 characters.</p>
          </div>
          <div class="field">
            <label for="confirm-password">Confirm password</label>
            <input id="confirm-password" type="password" minlength="4" maxlength="256" autocomplete="new-password" required />
          </div>
          <p class="form-error" id="password-error" role="alert" aria-live="polite"></p>
          <button class="primary-action" type="submit">${passwordStepAction}</button>
        </form>
        <p class="fine-note"><strong>${appTitle} demo:</strong> This mock checks that the entries match, then discards them without sending or saving either value. No Epic password is set or changed.</p>
        <p class="demo-footer">Demonstration only | No Epic account changes are made</p>
      </div>
    </section>

    <section class="dashboard-wrap" id="provider-dashboard" aria-labelledby="dashboard-title" tabindex="-1"${needsPasswordStep ? ' hidden' : ''}>
      <header class="welcome-panel">
        <div>
          <p class="eyebrow">${appTitle} | Demo workspace</p>
          <h1 id="dashboard-title">Your demo workspace is ready</h1>
          <p>Authentication completed through ${provider}. The profile and OIDC data below are provided for this demonstration.</p>
        </div>
        <form class="logout-form" action="${appPath}/auth/logout" method="post">
          <input type="hidden" name="id_token_hint" value="${escapeHtml(tokenResponse.id_token || '')}" />
          <button class="top-link logout-button" type="submit" style="color:#fff">Logout</button>
        </form>
      </header>
      <section class="section" aria-labelledby="profile-heading">
        <div class="section-heading"><div><h2 id="profile-heading">${isMyChart ? 'Verified demo patient profile' : 'Verified provider profile'}</h2><p>Business-friendly identity fields mapped from the verified claims.</p></div></div>
        <dl class="profile-grid" id="mapped-claims"></dl>
      </section>
      <section class="section" aria-labelledby="tokens-heading">
        <div class="section-heading"><div><h2 id="tokens-heading">Session tokens</h2><p>Raw token values are shown for demonstration only. Use a copy button to copy an individual token.</p></div></div>
        <div class="token-grid" id="token-list"></div>
      </section>
      <section class="section claims-grid" aria-label="All identity claims">
        <article class="claims-panel"><h3>ID token claims</h3><dl class="claim-list" id="id-claims"></dl></article>
        <article class="claims-panel"><h3>UserInfo claims</h3><dl class="claim-list" id="userinfo-claims"></dl></article>
      </section>
      <p class="demo-footer">Demonstration only | Tokens and claims are not stored by this page</p>
    </section>
  </main>
  <script>
    const demoData = ${demoData};
    const passwordForm = document.getElementById('password-form');
    const passwordInput = document.getElementById('initial-password');
    const confirmInput = document.getElementById('confirm-password');
    const passwordError = document.getElementById('password-error');
    const passwordStep = document.getElementById('password-step');
    const dashboard = document.getElementById('provider-dashboard');

    function showDashboard() {
      addProfileItems(demoData.mappedClaims);
      addTokenCards(demoData.tokenResponse);
      addClaimRows('id-claims', demoData.idTokenClaims);
      addClaimRows('userinfo-claims', demoData.userInfo);
      passwordStep.hidden = true;
      dashboard.hidden = false;
      dashboard.focus();
      window.scrollTo(0, 0);
    }

    function formatValue(value) {
      if (typeof value === 'string') return value;
      if (value === null || value === undefined) return '';
      return JSON.stringify(value, null, 2);
    }

    function addClaimRows(targetId, claims) {
      const target = document.getElementById(targetId);
      const entries = Object.entries(claims || {});
      if (!entries.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No claims returned.';
        target.appendChild(empty);
        return;
      }
      entries.forEach(function(entry) {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = entry[0];
        detail.textContent = formatValue(entry[1]);
        target.append(term, detail);
      });
    }

    function addProfileItems(claims) {
      const target = document.getElementById('mapped-claims');
      Object.entries(claims || {}).forEach(function(entry) {
        const item = document.createElement('div');
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        item.className = 'profile-item';
        term.textContent = entry[0];
        detail.textContent = formatValue(entry[1]) || 'Not provided';
        item.append(term, detail);
        target.appendChild(item);
      });
    }

    function copyToken(value) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(value);
      }
      const temporaryInput = document.createElement('textarea');
      temporaryInput.value = value;
      temporaryInput.setAttribute('readonly', '');
      temporaryInput.style.position = 'fixed';
      temporaryInput.style.opacity = '0';
      document.body.appendChild(temporaryInput);
      temporaryInput.select();
      const copied = document.execCommand('copy');
      temporaryInput.remove();
      return copied ? Promise.resolve() : Promise.reject(new Error('Clipboard unavailable'));
    }

    function addTokenCards(tokenResponse) {
      const target = document.getElementById('token-list');
      const tokens = Object.entries(tokenResponse || {}).filter(function(entry) {
        return /token$/i.test(entry[0]) && typeof entry[1] === 'string' && entry[1].length > 0;
      });
      if (!tokens.length) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'No raw tokens returned.';
        target.appendChild(empty);
        return;
      }
      tokens.forEach(function(entry) {
        const card = document.createElement('article');
        const header = document.createElement('div');
        const title = document.createElement('h3');
        const button = document.createElement('button');
        const status = document.createElement('p');
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        const raw = document.createElement('pre');
        card.className = 'token-card';
        header.className = 'token-head';
        title.textContent = entry[0].replace(/_/g, ' ').replace(/\b\w/g, function(letter) { return letter.toUpperCase(); });
        button.className = 'copy-button';
        button.type = 'button';
        button.textContent = 'Copy raw token';
        status.className = 'copy-status';
        status.setAttribute('aria-live', 'polite');
        summary.textContent = 'View raw token';
        raw.className = 'token-raw';
        raw.textContent = entry[1];
        button.addEventListener('click', function() {
          copyToken(entry[1]).then(function() {
            status.textContent = 'Copied to clipboard';
          }).catch(function() {
            status.textContent = 'Unable to access clipboard in this browser';
          });
        });
        details.className = 'token-details';
        details.append(summary, raw);
        header.append(title, button);
        card.append(header, status, details);
        target.appendChild(card);
      });
    }

    const identity = demoData.mappedClaims['Full Name'] || demoData.mappedClaims['Email Address'] || demoData.idTokenClaims.email || demoData.idTokenClaims.sub;
    document.getElementById('provider-identity').textContent = '${isMyChart ? 'Verified demo patient' : 'Verified provider'}: ' + formatValue(identity);

    passwordForm.addEventListener('submit', function(event) {
      event.preventDefault();
      passwordError.textContent = '';
      const password = passwordInput.value;
      const confirmation = confirmInput.value;
      if (password.length < 4 || password.length > 256) {
        passwordError.textContent = 'Use a password between 4 and 256 characters.';
        passwordInput.focus();
        return;
      }
      if (password !== confirmation) {
        passwordError.textContent = 'The passwords do not match. Please try again.';
        confirmInput.focus();
        return;
      }

      passwordInput.value = '';
      confirmInput.value = '';
      showDashboard();
    });

    if (demoData.flow === 'login') showDashboard();
  </script>
</body>
</html>`;
}

function renderResultPage({ flow, app = 'epiccarelink', endpoints, tokenResponse, idTokenClaims, userInfo, mappedClaims, error, correlationId }) {
  const appTitle = app.startsWith('mychart') ? 'Demo MyChart' : 'EpicCare Link';
  const appPath = `/${app}`;
  const payload = tokenResponse ? JSON.stringify(tokenResponse, null, 2) : '';
  const idPayload = idTokenClaims ? JSON.stringify(idTokenClaims, null, 2) : '';
  const uiPayload = userInfo ? JSON.stringify(userInfo, null, 2) : '';
  const mappedRows = Object.entries(mappedClaims || {}).map(([k, v]) => `
    <tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v || '—')}</td></tr>`).join('');
  const client = getClientConfig(app);
  const appConfig = getAppConfig(app);
  const allClaimRows = Object.entries(idTokenClaims || {}).map(([k, v]) => {
    const rendered = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
    return `\n    <tr><th>${escapeHtml(k)}</th><td>${escapeHtml(rendered || '—')}</td></tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${appTitle} OIDC Result</title>
<style>
:root {
  --bg: #0d1b2a; --panel: #ffffff; --panel-soft: #f4f7fb; --text: #132238; --muted: #5d6b80;
  --brand: #0b4c8c; --brand-dark: #082f57; --line: #d9e0ea; --good: #e9f7ef; --good-text: #19502b;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, Arial, sans-serif; background: linear-gradient(180deg, #eef4fa 0%, #f8fbfe 100%); color: var(--text); }
.shell { max-width: 1200px; margin: 0 auto; padding: 28px; }
.hero { background: linear-gradient(135deg, var(--brand-dark), var(--brand)); color: #fff; border-radius: 18px; padding: 28px; margin-bottom: 22px; }
.hero h1 { margin: 0 0 8px; font-size: 30px; }
.hero p { margin: 0; max-width: 70ch; line-height: 1.6; }
.grid { display: grid; grid-template-columns: 1.05fr 1fr; gap: 20px; }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 20px; box-shadow: 0 10px 30px rgba(19,34,56,0.08); }
.card h2 { margin: 0 0 12px; font-size: 18px; }
.card h3 { margin: 16px 0 8px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
.meta { display: grid; gap: 10px; }
.meta-row { display: grid; grid-template-columns: 170px 1fr; gap: 14px; font-size: 14px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.meta-row:last-child { border-bottom: none; }
.meta-row strong { color: var(--brand-dark); }
.table { width: 100%; border-collapse: collapse; font-size: 14px; }
.table th, .table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
.table th { width: 170px; color: var(--brand-dark); }
pre { margin: 0; padding: 14px; background: var(--panel-soft); border: 1px solid var(--line); border-radius: 12px; overflow: auto; font-size: 12px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
.badge { display: inline-flex; align-items: center; gap: 8px; background: var(--good); color: var(--good-text); border-radius: 999px; padding: 8px 12px; font-size: 12px; font-weight: 700; }
.actions { margin-top: 18px; display: flex; gap: 10px; flex-wrap: wrap; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 42px; padding: 0 16px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px; }
.btn-primary { background: var(--brand); color: #fff; }
.btn-secondary { background: #fff; color: var(--brand); border: 1px solid var(--line); }
.error { background: #fff1f2; color: #9f1239; border: 1px solid #fecdd3; border-radius: 12px; padding: 14px; }
@media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .meta-row { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<div class="shell">
  <section class="hero">
    <div class="badge">OIDC ${escapeHtml(flow || 'login')} ${error ? 'failed' : 'complete'}</div>
    <h1>${appTitle} token viewer</h1>
    <p>This page shows the raw token response, verified ID token claims, optional UserInfo claims, and mapped business claims for this demo app.</p>
  </section>
  ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
  ${correlationId ? `<p>Diagnostic reference: <code>${escapeHtml(correlationId)}</code></p>` : ''}
  <section class="grid">
    <article class="card">
      <h2>Mapped claims</h2>
      <table class="table">${mappedRows}</table>
      <h3>Flow details</h3>
      <div class="meta">
        <div class="meta-row"><strong>Flow</strong><span>${escapeHtml(flow || 'login')}</span></div>
        <div class="meta-row"><strong>Client ID</strong><span>${escapeHtml(client.clientId)}</span></div>
        <div class="meta-row"><strong>Redirect URI</strong><span>${escapeHtml(appConfig.redirectUri)}</span></div>
        <div class="meta-row"><strong>Authorization endpoint</strong><span>${escapeHtml(endpoints.authorizationEndpoint)}</span></div>
        <div class="meta-row"><strong>Token endpoint</strong><span>${escapeHtml(endpoints.tokenEndpoint)}</span></div>
        <div class="meta-row"><strong>UserInfo endpoint</strong><span>${escapeHtml(endpoints.userInfoEndpoint)}</span></div>
        <div class="meta-row"><strong>Issuer</strong><span>${escapeHtml(endpoints.issuer)}</span></div>
      </div>
      <div class="actions">
        <a class="btn btn-primary" href="${appPath}">Back to login</a>
        <a class="btn btn-secondary" href="${appPath}/auth/register">Run registration again</a>
      </div>
    </article>
    <article class="card">
      <h2>OIDC payloads</h2>
      <h3>Token response</h3>
      <pre>${escapeHtml(payload || 'No token response captured.')}</pre>
      <h3>Verified ID token</h3>
      <pre>${escapeHtml(idPayload || 'No ID token claims decoded.')}</pre>
      <h3>All ID token claims</h3>
      <table class="table">${allClaimRows || '<tr><th>Claims</th><td>No ID token claims decoded.</td></tr>'}</table>
      <h3>UserInfo response</h3>
      <pre>${escapeHtml(uiPayload || 'No UserInfo payload returned.')}</pre>
    </article>
  </section>
</div>
</body>
</html>`;
}

async function handleAuthorize(req, res, flow, app = 'epiccarelink') {
  const isPingOne = isPingOneApp(app);
  logOidc(req.oidc, 'authorization.started');
  const endpoints = await resolveEndpoints(app, req.oidc);
  pruneExpiredSessions();
  if (sessions.size >= MAX_PENDING_SESSIONS) {
    logOidc(req.oidc, 'authorization.capacity_exceeded', {}, 'warn');
    res.setHeader('Retry-After', '60');
    return send(res, 429, 'Too many pending sign-in attempts. Please try again later.', 'text/plain; charset=utf-8');
  }
  const state = randomString(24);
  const nonce = randomString(24);
  const codeVerifier = randomString(48);
  const codeChallenge = sha256base64url(codeVerifier);
  sessions.set(state, { codeVerifier, nonce, flow, app, createdAt: Date.now(), correlationId: req.oidc.correlationId });

  const client = getClientConfig(app);
  const appConfig = getAppConfig(app);
  const url = new URL(endpoints.authorizationEndpoint);
  url.searchParams.set('client_id', client.clientId);
  url.searchParams.set('redirect_uri', appConfig.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('flowType', flow);
  url.searchParams.set('scope', isPingOne ? appConfig.scope : CONFIG.scope);
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (!isPingOne) url.searchParams.set('claims', buildClaimsParameter());

  const authIndexType = flow === 'register'
    ? CONFIG.registerAuthIndexType
    : flow === 'reset' ? CONFIG.recoverAuthIndexType : '';
  const authIndexValue = flow === 'register'
    ? CONFIG.registerAuthIndexValue
    : flow === 'reset' ? CONFIG.recoverAuthIndexValue : '';
  if (!isPingOne && authIndexType && authIndexValue) {
    url.searchParams.set('authIndexType', authIndexType);
    url.searchParams.set('authIndexValue', authIndexValue);
  }

  logOidc(req.oidc, 'authorization.redirect');
  res.writeHead(302, { Location: url.toString() });
  res.end();
}

async function handleLogout(req, res, app = 'epiccarelink') {
  logOidc(req.oidc, 'logout.started');
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST' });
    return res.end('Method not allowed');
  }

  const chunks = [];
  let bodySize = 0;
  for await (const chunk of req) {
    bodySize += chunk.length;
    if (bodySize > 65536) {
      logOidc(req.oidc, 'logout.request_too_large', {}, 'warn');
      return send(res, 413, 'Logout request is too large.', 'text/plain; charset=utf-8');
    }
    chunks.push(chunk);
  }

  const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
  const idTokenHint = form.get('id_token_hint');
  if (!idTokenHint) {
    logOidc(req.oidc, 'logout.missing_token_hint', {}, 'warn');
    return send(res, 400, 'ID token hint is required for logout.', 'text/plain; charset=utf-8');
  }

  const endpoints = await resolveEndpoints(app, req.oidc);
  if (!endpoints.endSessionEndpoint) {
    logOidc(req.oidc, 'logout.endpoint_unavailable', {}, 'warn');
    return send(res, 503, isPingOneApp(app)
      ? 'PingOne discovery does not advertise an end-session endpoint.'
      : 'Ping end-session endpoint is unavailable. Configure END_SESSION_ENDPOINT.', 'text/plain; charset=utf-8');
  }

  const client = getClientConfig(app);
  const appConfig = getAppConfig(app);
  const url = new URL(endpoints.endSessionEndpoint);
  url.searchParams.set('id_token_hint', idTokenHint);
  url.searchParams.set('client_id', client.clientId);
  url.searchParams.set('post_logout_redirect_uri', appConfig.postLogoutRedirectUri);
  logOidc(req.oidc, 'logout.redirect');
  res.writeHead(302, {
    Location: url.toString(),
    'Cache-Control': 'no-store'
  });
  res.end();
}

async function handleCallback(req, res, requestUrl, app = 'epiccarelink') {
  const code = requestUrl.searchParams.get('code');
  const state = requestUrl.searchParams.get('state');
  const error = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');
  pruneExpiredSessions();
  const session = state ? sessions.get(state) : null;
  const stateMatched = Boolean(session && session.app === app);
  if (stateMatched) {
    req.oidc.correlationId = session.correlationId;
    req.oidc.flow = session.flow;
    req.oidc.startedAt = session.createdAt;
    res.setHeader('X-OIDC-Correlation-ID', req.oidc.correlationId);
  }
  logOidc(req.oidc, 'callback.received', { hasCode: Boolean(code), hasState: Boolean(state), stateMatched, hasProviderError: Boolean(error) });

  if (error) {
    logOidc(req.oidc, 'callback.provider_error', {
      oauthError: error, providerReason: errorDescription, stateMatched
    }, 'warn');
    if (stateMatched) sessions.delete(state);
    const endpoints = await resolveEndpoints(app, req.oidc);
    return send(res, 400, renderResultPage({
      flow: 'error',
      app,
      correlationId: req.oidc.correlationId,
      endpoints,
      mappedClaims: {},
      error: `${error}${errorDescription ? `: ${errorDescription}` : ''}`
    }));
  }

  if (!stateMatched || !code) {
    logOidc(req.oidc, 'callback.rejected', { hasCode: Boolean(code), hasState: Boolean(state), stateMatched }, 'warn');
    const endpoints = await resolveEndpoints(app, req.oidc);
    return send(res, 400, renderResultPage({
      flow: 'error',
      app,
      correlationId: req.oidc.correlationId,
      endpoints,
      mappedClaims: {},
      error: 'Missing or expired state/code. Start the flow again from the login page.'
    }));
  }

  sessions.delete(state);

  const endpoints = await resolveEndpoints(app, req.oidc);
  const client = getClientConfig(session.app);
  const appConfig = getAppConfig(session.app);
  const tokenBody = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: appConfig.redirectUri,
    client_id: client.clientId,
    code_verifier: session.codeVerifier
  });

  let tokenResponse;
  const tokenStartedAt = Date.now();
  logOidc(req.oidc, 'token_exchange.started');
  try {
    const tokenRes = await fetch(endpoints.tokenEndpoint, {
      ...buildTokenRequest(client, tokenBody),
      signal: AbortSignal.timeout(OIDC_REQUEST_TIMEOUT_MS)
    });
    logOidc(req.oidc, 'token_exchange.response', { httpStatus: tokenRes.status, durationMs: Date.now() - tokenStartedAt });
    tokenResponse = await tokenRes.json();
    if (!tokenRes.ok) {
      logOidc(req.oidc, 'token_exchange.failed', {
        httpStatus: tokenRes.status, oauthError: tokenResponse.error, durationMs: Date.now() - tokenStartedAt
      }, 'warn');
      return send(res, 400, renderResultPage({
        flow: session.flow,
        app: session.app,
        correlationId: req.oidc.correlationId,
        endpoints,
        tokenResponse,
        mappedClaims: {},
        error: `Token exchange failed with ${tokenRes.status}.`
      }));
    }
  } catch (err) {
    logOidc(req.oidc, 'token_exchange.failed', { durationMs: Date.now() - tokenStartedAt }, 'warn');
    return send(res, 500, renderResultPage({
      flow: session.flow,
      app: session.app,
      correlationId: req.oidc.correlationId,
      endpoints,
      mappedClaims: {},
      error: 'Token exchange request or response could not be processed.'
    }));
  }

  let idTokenClaims;
  const validationStartedAt = Date.now();
  logOidc(req.oidc, 'id_token_validation.started');
  try {
    idTokenClaims = await verifyIdToken(tokenResponse.id_token, session.nonce, endpoints, client.clientId);
    logOidc(req.oidc, 'id_token_validation.completed', { durationMs: Date.now() - validationStartedAt });
  } catch (err) {
    logOidc(req.oidc, 'id_token_validation.failed', { validationCode: err.code || 'validation_failed', durationMs: Date.now() - validationStartedAt }, 'warn');
    return send(res, 400, renderResultPage({
      flow: session.flow,
      app: session.app,
      correlationId: req.oidc.correlationId,
      endpoints,
      mappedClaims: {},
      error: 'ID token validation failed.'
    }));
  }

  let userInfo = null;
  if (tokenResponse.access_token && endpoints.userInfoEndpoint) {
    const userInfoStartedAt = Date.now();
    logOidc(req.oidc, 'userinfo.started');
    try {
      const uiRes = await fetch(endpoints.userInfoEndpoint, {
        headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        signal: AbortSignal.timeout(OIDC_REQUEST_TIMEOUT_MS)
      });
      if (uiRes.ok) {
        userInfo = await uiRes.json();
        logOidc(req.oidc, 'userinfo.completed', { httpStatus: uiRes.status, durationMs: Date.now() - userInfoStartedAt });
      } else {
        logOidc(req.oidc, 'userinfo.failed', { httpStatus: uiRes.status, durationMs: Date.now() - userInfoStartedAt }, 'warn');
      }
    } catch (err) {
      logOidc(req.oidc, 'userinfo.failed', { durationMs: Date.now() - userInfoStartedAt }, 'warn');
    }
  } else {
    logOidc(req.oidc, 'userinfo.skipped');
  }

  const mappedClaims = extractMappedClaims(idTokenClaims, userInfo);
  logOidc(req.oidc, 'callback.completed');
  return send(res, 200, renderPostLoginPage({
    flow: session.flow,
    app: session.app,
    tokenResponse,
    idTokenClaims,
    userInfo,
    mappedClaims
  }));
}

function getSessionIdFromCookie(cookieHeader) {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'x-config-session') return decodeURIComponent(value);
  }
  return null;
}

function setConfigSessionCookie(res, sessionId) {
  res.setHeader('Set-Cookie', `x-config-session=${encodeURIComponent(sessionId)}; Path=/; Max-Age=${SESSION_TTL_MS / 1000}; HttpOnly; SameSite=Lax`);
}

async function handleConfigRequest(req, res, pathname, requestUrl) {
  const method = req.method;

  // POST /api/config-login - Login for configuration admin
  if (method === 'POST' && pathname === '/api/config-login') {
    return handleConfigAdminLogin(req, res);
  }

  // POST /api/config-logout - Logout and clear session
  if (method === 'POST' && pathname === '/api/config-logout') {
    const sessionId = getSessionIdFromCookie(req.headers.cookie);
    if (sessionId) {
      configSessions.delete(sessionId);
    }
    // Clear the cookie
    res.setHeader('Set-Cookie', 'x-config-session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
    return send(res, 200, JSON.stringify({ success: true }), 'application/json');
  }

  // GET /api/config-session - Get current session configuration (always allowed, returns default if not authenticated)
  if (method === 'GET' && pathname === '/api/config-session') {
    try {
      const sessionId = getSessionIdFromCookie(req.headers.cookie);
      const session = sessionId ? configSessions.get(sessionId) : null;
      return send(res, 200, JSON.stringify({
        aicConfigId: session?.aicConfigId || 'default',
        pingoneConfigId: session?.pingoneConfigId || 'default'
      }), 'application/json');
    } catch (error) {
      console.error('Config session get error:', error);
      return send(res, 500, JSON.stringify({ error: error.message }), 'application/json');
    }
  }

  // Check authentication for protected config endpoints
  if (!isConfigAdminAuthenticated(req)) {
    return send(res, 401, JSON.stringify({ error: 'Unauthorized' }), 'application/json');
  }

  // GET /api/config/list - List all saved configurations
  if (method === 'GET' && pathname === '/api/config/list') {
    try {
      const configs = configManager.getAll().map(c => ({
        id: c.id,
        label: c.label,
        isDefault: c.isDefault,
        createdAt: c.createdAt
      }));
      return send(res, 200, JSON.stringify(configs), 'application/json');
    } catch (error) {
      console.error('Config list error:', error);
      return send(res, 500, JSON.stringify({ error: error.message }), 'application/json');
    }
  }

  // GET /api/config/:id - Get a specific configuration
  if (method === 'GET' && pathname.startsWith('/api/config/') && pathname !== '/api/config/list' && !pathname.startsWith('/api/config-session')) {
    try {
      const id = pathname.slice('/api/config/'.length);
      const config = configManager.getById(id);
      if (!config) return send(res, 404, JSON.stringify({ error: 'Configuration not found' }), 'application/json');
      return send(res, 200, JSON.stringify(config), 'application/json');
    } catch (error) {
      console.error('Config get error:', error);
      return send(res, 500, JSON.stringify({ error: error.message }), 'application/json');
    }
  }

  // Handle POST/PUT/DELETE requests
  if (!['POST', 'PUT', 'DELETE'].includes(method)) {
    return send(res, 405, JSON.stringify({ error: 'Method not allowed' }), 'application/json');
  }

  const chunks = [];
  let bodySize = 0;
  for await (const chunk of req) {
    bodySize += chunk.length;
    if (bodySize > 65536) {
      return send(res, 413, JSON.stringify({ error: 'Request is too large' }), 'application/json');
    }
    chunks.push(chunk);
  }

  let body = {};
  if (chunks.length > 0) {
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return send(res, 400, JSON.stringify({ error: 'Invalid JSON' }), 'application/json');
    }
  }

  try {
    // POST /api/config - Create a new configuration
    if (method === 'POST' && pathname === '/api/config') {
      const { label, apps } = body;
      if (!label || !apps) {
        return send(res, 400, JSON.stringify({ error: 'Missing label or apps' }), 'application/json');
      }
      const config = configManager.create(label, apps);
      return send(res, 201, JSON.stringify(config), 'application/json');
    }

    // PUT /api/config/:id - Update a configuration
    if (method === 'PUT' && pathname.startsWith('/api/config/')) {
      const id = pathname.slice('/api/config/'.length);
      const { label, apps } = body;
      if (!label || !apps) {
        return send(res, 400, JSON.stringify({ error: 'Missing label or apps' }), 'application/json');
      }
      const config = configManager.update(id, label, apps);
      return send(res, 200, JSON.stringify(config), 'application/json');
    }

    // DELETE /api/config/:id - Delete a configuration
    if (method === 'DELETE' && pathname.startsWith('/api/config/')) {
      const id = pathname.slice('/api/config/'.length);
      configManager.delete(id);
      return send(res, 204, '');
    }

    // POST /api/config-session - Set session configuration
    if (method === 'POST' && pathname === '/api/config-session') {
      const { aicConfigId, pingoneConfigId } = body;
      const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      configSessions.set(sessionId, {
        aicConfigId: aicConfigId || 'default',
        pingoneConfigId: pingoneConfigId || 'default',
        startedAt: Date.now()
      });
      setConfigSessionCookie(res, sessionId);
      return send(res, 200, JSON.stringify({
        aicConfigId: aicConfigId || 'default',
        pingoneConfigId: pingoneConfigId || 'default'
      }), 'application/json');
    }

    return send(res, 404, JSON.stringify({ error: 'Endpoint not found' }), 'application/json');
  } catch (error) {
    console.error('Config request error:', error);
    return send(res, 500, JSON.stringify({ error: error.message }), 'application/json');
  }
}

const server = http.createServer(async (req, res) => {
  req.oidc = {
    correlationId: crypto.randomUUID(), app: 'unknown', flow: 'unknown', startedAt: Date.now()
  };
  res.setHeader('X-OIDC-Correlation-ID', req.oidc.correlationId);
  let requestUrl;
  try {
    requestUrl = new URL(req.url, `http://${req.headers.host}`);
  } catch {
    logOidc(req.oidc, 'request.invalid_url', {}, 'warn');
    return send(res, 400, 'Invalid request URL.', 'text/plain; charset=utf-8');
  }
  const pathname = requestUrl.pathname;

  if (pathname === '/health') return send(res, 200, JSON.stringify({ status: 'ok' }), 'application/json');
  if (pathname === '/login' || pathname === '/login/') return send(res, 200, loginHtml);
  if (pathname === '/') return send(res, 200, indexHtml);
  
  // Configuration API endpoints
  if (pathname.startsWith('/api/config')) {
    return await handleConfigRequest(req, res, pathname, requestUrl);
  }
  
  if (pathname === '/epiccarelink' || pathname === '/epiccarelink/') return send(res, 200, renderEpicCareLinkPage('epiccarelink'));
  if (pathname === '/epiccare-pingone' || pathname === '/epiccare-pingone/') return send(res, 200, renderEpicCareLinkPage('epiccare-pingone'));
  if (pathname === '/mychart' || pathname === '/mychart/') return send(res, 200, renderMyChartPage('mychart'));
  if (pathname === '/mychart-pingone' || pathname === '/mychart-pingone/') return send(res, 200, renderMyChartPage('mychart-pingone'));

  const app = Object.keys(CONFIG.apps).find(name => pathname.startsWith(`/${name}/`)) || 'epiccarelink';
  const appPath = `/${app}`;
  const routePath = pathname.startsWith(`${appPath}/`) ? pathname.slice(appPath.length) : pathname;
  const requestedFlow = routePath.slice('/auth/'.length);
  req.oidc.app = app;
  req.oidc.flow = requestedFlow === 'recover'
    ? 'reset'
    : ['login', 'register', 'reset', 'logout'].includes(requestedFlow) ? requestedFlow : 'unknown';

  try {
    if (routePath === '/auth/login') return await handleAuthorize(req, res, 'login', app);
    if (routePath === '/auth/register') return await handleAuthorize(req, res, 'register', app);
    if (routePath === '/auth/recover') return await handleAuthorize(req, res, 'reset', app);
    if (routePath === '/auth/logout') return await handleLogout(req, res, app);
    if (routePath === '/auth/callback') return await handleCallback(req, res, requestUrl, app);
  } catch (error) {
    logOidc(req.oidc, 'request.failed', {}, 'error');
    return send(res, 503, `<h1>Authentication unavailable</h1><p>Check this demo's OIDC configuration and provider connectivity.</p><p>Diagnostic reference: <code>${escapeHtml(req.oidc.correlationId)}</code></p><a href="${appPath}">Back to login</a>`);
  }

  send(res, 404, '<h1>Not found</h1>');
});

server.listen(PORT, () => {
  console.log(`BX-Health EpicCare Link and MyChart OIDC demos listening on http://localhost:${PORT}`);
});
