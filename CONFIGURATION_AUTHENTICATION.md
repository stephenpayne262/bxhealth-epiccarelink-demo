# Configuration Admin Authentication

This document describes how the Configuration Admin portal works with authentication to protect multi-tenant configuration management.

## Overview

**Important:** Only the configuration management interface is behind authentication. The main demo applications (EpicCare Link, MyChart) are **publicly accessible** without login.

The configuration picker and management interface are protected behind a login screen. Only authenticated users can:
- View saved configurations
- Create new configurations
- Delete configurations
- Switch between tenant configurations

The main demo flows are always publicly accessible.

## Login Page

**URL**: `http://localhost:3010/login`

The login page provides a clean, secure interface for accessing the configuration portal. It features:
- Professional UI with Ping Identity branding
- Secure password input field
- Real-time form validation
- Error and success messages
- Demo credentials helper

### Features

| Feature | Description |
|---------|-------------|
| **HTTP-Only Cookies** | Session tokens stored in HttpOnly cookies (XSS protection) |
| **SameSite=Lax** | CSRF protection on session cookies |
| **Session TTL** | 1 hour (3600 seconds) per login session |
| **Failed Login Handling** | Returns 401 without exposing internal details |
| **Rate Limiting** | None (consider adding for production) |
| **HTTPS** | Required for production use |

## Credentials

Credentials are stored as environment variables and are **not persisted in the application**. Each restart resets the session but credentials remain from `.env` or `.env.k8s`.

### Environment Variables

```bash
# .env or .env.k8s
CONFIG_ADMIN=admin                    # Username (required)
CONFIG_PWD=demo-password              # Password (required)
```

### Demo Credentials

| Field | Value |
|-------|-------|
| **Username** | `admin` |
| **Password** | Check your `.env` file for `CONFIG_PWD` value |

## Authentication Flow

### 1. User Visits Configuration Picker

When a user tries to access `/api/config/list` or any protected config endpoint:

```
User Browser → GET /api/config/list
              ↓
       Server checks for config session cookie
              ↓
       Cookie missing or invalid?
              ↓ YES
       Return 401 Unauthorized
              ↓
       Browser JavaScript detects 401
              ↓
       Redirect to /login
```

### 2. User Logs In

```
User enters username & password
              ↓
       POST /api/config-login
              ↓
       Server validates credentials
              ↓
       Match CONFIG_ADMIN & CONFIG_PWD?
              ↓ YES
       Generate session token
              ↓
       Set HttpOnly cookie: __config_session=<token>
              ↓
       Return 200 OK
              ↓
       Browser redirects to home page (/)
```

### 3. Access Configuration Portal

```
User clicks "Manage" or uses config pickers
              ↓
       All requests include __config_session cookie
              ↓
       Server verifies token & expiration
              ↓
       Token valid & not expired?
              ↓ YES
       Process request (GET/POST/DELETE /api/config/*)
              ↓
       Return configuration data
```

### 4. Session Expiration

```
Server checks session TTL (1 hour)
              ↓
       Session expired?
              ↓ YES
       Delete session from memory
              ↓
       Next request: 401 Unauthorized
              ↓
       Browser redirects to /login
```

## API Endpoints

### Public Endpoints (No Authentication Required)

```bash
# Health check
GET /health → {"status":"ok"}

# Demo applications (always accessible, no login required)
GET /                    # Main overview
GET /epiccarelink        # EpicCare Link demo
GET /epiccare-pingone    # EpicCare Link PingOne demo  
GET /mychart             # MyChart demo
GET /mychart-pingone     # MyChart PingOne demo
GET /login               # Configuration login page

# Config session (returns default if not authenticated)
GET /api/config-session  # Returns {"aicConfigId":"default","pingoneConfigId":"default"}

# Login endpoint
POST /api/config-login
  Request: {"username":"admin","password":"demo-password"}
  Response (success): {"success":true}
  Response (failure): {"success":false,"error":"Invalid credentials"}
  Status: 200 (success) or 401 (failure)
```

### Protected Endpoints (Requires Authentication)

All other `/api/config/*` endpoints return **401 Unauthorized** if the session is invalid or expired.

```bash
GET /api/config/list              # Requires authentication
GET /api/config/:id               # Requires authentication
POST /api/config                  # Requires authentication
DELETE /api/config/:id            # Requires authentication
GET /api/config-session           # Requires authentication
POST /api/config-session          # Requires authentication
```

## Implementation Details

### Session Management

- **Cookie Name**: `__config_session`
- **Cookie Flags**: `HttpOnly`, `SameSite=Lax`, `Path=/`
- **Max-Age**: 3600 seconds (1 hour)
- **Storage**: In-memory Map in Node.js process

### Token Generation

```javascript
// Secure random token (32 bytes hex)
crypto.randomBytes(32).toString('hex')
```

### Expiration Cleanup

Expired sessions are automatically cleaned up when:
- A user makes a request with an expired token
- Server prunes expired sessions during OIDC session management

## Security Considerations

### For Demo Use

✅ This implementation is suitable for demos because:
- Simple username/password stored in environment (not database)
- In-memory session storage (no persistence across restarts)
- Secure cookie flags (HttpOnly, SameSite)
- Clear separation between OIDC flows and admin login

### For Production Use

⚠️ This implementation needs enhancement for production:

```
❌ MISSING IN PRODUCTION:
  - Rate limiting on /api/config-login (brute force protection)
  - Audit logging of login attempts
  - Multi-factor authentication (MFA)
  - Database-backed sessions (not in-memory)
  - Persistent audit trail
  - Password complexity requirements
  - Login attempt monitoring
  - Session invalidation on logout
  - IP-based restrictions
```

**Recommended Enhancements**:
1. Use a proper session store (Redis, PostgreSQL)
2. Add rate limiting (e.g., 5 failed attempts = 15 min lockout)
3. Implement audit logging
4. Add an admin logout endpoint
5. Require HTTPS in production
6. Consider OAuth2 / OIDC for admin login instead of local credentials

## Usage Examples

### 1. Login via Browser

```
1. Navigate to http://localhost:3010/login
2. Enter username: admin
3. Enter password: (from your .env CONFIG_PWD)
4. Click "Sign In"
5. Browser redirects to home page (/)
6. Config pickers now appear in top navigation
```

### 2. Login via API

```bash
# Get session cookie
curl -s -X POST http://localhost:3010/api/config-login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"demo-password"}' \
  -c /tmp/cookies.txt

# Use session to access config API
curl -s http://localhost:3010/api/config/list \
  -b /tmp/cookies.txt
```

### 3. Programmatic Access

```javascript
// Login
const loginRes = await fetch('/api/config-login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ 
    username: 'admin', 
    password: 'demo-password' 
  })
});

// Access protected endpoints (cookies auto-included)
const configRes = await fetch('/api/config/list');
const configs = await configRes.json();
```

## Troubleshooting

### "Invalid username or password" Error

**Solution**: Verify credentials in `.env` file:
```bash
grep CONFIG_ADMIN .env
grep CONFIG_PWD .env
```

### "Unauthorized" on Config API Calls

**Cause**: Session expired or not logged in

**Solution**:
1. Check if cookie `__config_session` is present
2. Try logging in again (session TTL is 1 hour)
3. Verify the cookie is HttpOnly (browser cannot access it via JavaScript)

### Session Lost on Container Restart

**Expected Behavior**: All sessions are cleared (in-memory storage)

**Solution**: Log in again after restart

### Logout Not Available

**Current State**: There is no explicit logout endpoint

**Workaround**: 
- Wait for session to expire (1 hour)
- Or delete the `__config_session` cookie from browser DevTools
- Or close the browser entirely

## Configuration via Environment

### Docker Environment Variables

Pass credentials when starting the container:

```bash
docker run \
  -e CONFIG_ADMIN=admin \
  -e CONFIG_PWD=your-secure-password \
  -e PORT=3010 \
  -p 3010:3010 \
  bxhealth-epiccarelink-demo
```

### Kubernetes Secrets

Create a secret with credentials:

```bash
kubectl create secret generic bxhealth-epiccarelink-demo-secrets \
  --from-literal=CONFIG_ADMIN=admin \
  --from-literal=CONFIG_PWD=your-secure-password
```

Then reference in Deployment `envFrom`:

```yaml
spec:
  containers:
  - name: app
    envFrom:
    - secretRef:
        name: bxhealth-epiccarelink-demo-secrets
```

## Version History

**v1.0.25** — Configuration Admin Authentication introduced
- Login page at `/login`
- POST `/api/config-login` endpoint
- Session-based authentication with HttpOnly cookies
- Protected configuration API endpoints
- 1-hour session TTL
- Credentials stored in environment variables

## Support

For issues with authentication:

1. Verify `.env` file contains `CONFIG_ADMIN` and `CONFIG_PWD`
2. Check container logs: `docker compose logs app`
3. Verify credentials are correct (case-sensitive)
4. Try login via browser at `/login`
5. Try login via API: `POST /api/config-login`

For production deployments, consult with your security team about credential management and session storage strategies.
