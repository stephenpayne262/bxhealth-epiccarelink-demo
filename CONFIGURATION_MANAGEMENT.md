# Multi-Tenant Configuration Management

Effortlessly manage credentials for multiple PingOne tenants without restarting the application. Switch between tenant configurations on-the-fly using intuitive dropdown pickers in the top navigation.

## Quick Start

1. Open **http://localhost:3010**
2. Click the **"Manage"** button in the top-right corner (next to the version)
3. Enter a configuration label (e.g., "Production", "Staging", "Client Demo")
4. Fill in the OAuth2 credentials and discovery URLs for both AIC and PingOne apps
5. Click **"Save New Configuration"**
6. Use the **AIC Tenant** and **PingOne Tenant** dropdowns to switch between configurations

Your configurations are automatically saved and will persist across container restarts.

---

## Overview

The configuration system allows you to:

- **Save multiple tenant configurations** with custom labels for easy identification
- **Switch between AIC and PingOne configurations independently** — use different tenants for different app groups
- **Store all tenant-specific credentials** in one place:
  - Issuer URLs
  - Discovery URLs
  - Client IDs and Secrets
  - For both EpicCare Link and MyChart applications
  - For both AIC and PingOne integrations
- **Persist configurations to disk** — changes survive container restarts
- **Fall back to in-memory storage** — works even if the app doesn't have write permissions

### Key Features

| Feature | Benefit |
|---------|---------|
| **Persistent Storage** | Configurations saved to `/app/configs/tenants.json` survive restarts |
| **Independent Pickers** | Switch AIC and PingOne configurations separately for maximum flexibility |
| **Custom Labeling** | Give each configuration a memorable name for easy identification |
| **Default Config** | Cannot be deleted; always available as a fallback to your `.env` settings |
| **Session-Based Selection** | Your chosen configuration persists for 10 minutes per session |
| **Secure Storage** | Credentials stored server-side; session cookies are HttpOnly and SameSite=Lax |

---

## User Interface

### Configuration Pickers in the Top Navigation

The home page (`/`) displays a configuration section in the top-right corner with:

1. **AIC Tenant** dropdown
   - Controls EpicCare Link AIC and MyChart AIC applications
   - Change this to test different AIC tenants
   - Selection persists for 10 minutes in the user's session

2. **PingOne Tenant** dropdown
   - Controls EpicCare Link PingOne and MyChart PingOne applications
   - Change this independently of the AIC selection
   - Useful for demoing different PingOne environments

3. **Manage** button
   - Opens the configuration management modal
   - Allows you to create, update, and delete configurations

### Manage Configurations Modal

Click the **Manage** button to open a modal where you can:

- **View all saved configurations** with creation timestamps
- **Create new configurations** by filling in the form
- **Update existing configurations** (editing label and credentials)
- **Delete custom configurations** (the default cannot be deleted)
- **Manage credentials separately** for AIC and PingOne apps

---

## Creating a New Configuration

### Step-by-Step Guide

1. Navigate to **http://localhost:3010**
2. Click the **Manage** button in the top-right corner
3. Enter your **Configuration Label** (e.g., "Production Tenant", "Dev Environment", "Acme Corp Demo")
4. Fill in all the credentials below
5. Click **"Save New Configuration"**
6. Confirm the success message appears

### Configuration Fields

#### AIC Apps Section

Configure these for EpicCare Link AIC and MyChart AIC demos:

| Field | Description | Example |
|-------|-------------|---------|
| **AIC Issuer** | OAuth2 issuer URL for your AIC instance | `https://openam-prod.forgeblocks.com:443/am/oauth2/realms/root/realms/prod` |
| **AIC Discovery URL** | OpenID Connect discovery endpoint | `https://openam-prod.forgeblocks.com/am/oauth2/realms/root/realms/prod/.well-known/openid-configuration` |
| **EpicCare Link Client ID** | OAuth2 client ID for EpicCare Link AIC | `epiccare-link-prod` |
| **EpicCare Link Client Secret** | OAuth2 client secret for EpicCare Link AIC | `abc123def456...` |
| **MyChart Client ID** | OAuth2 client ID for MyChart AIC | `mychart-prod` |
| **MyChart Client Secret** | OAuth2 client secret for MyChart AIC | `xyz789uvw012...` |

#### PingOne Apps Section

Configure these for EpicCare Link PingOne and MyChart PingOne demos:

| Field | Description | Example |
|-------|-------------|---------|
| **EpicCare Link Discovery URL** | PingOne OpenID Connect discovery endpoint | `https://auth.pingone.com/abc123/as/.well-known/openid-configuration` |
| **EpicCare Link Client ID** | OAuth2 client ID for EpicCare Link (PingOne) | `epiccare-link-p1-prod` |
| **EpicCare Link Client Secret** | OAuth2 client secret for EpicCare Link (PingOne) | `p1secret123...` |
| **MyChart Discovery URL** | PingOne OpenID Connect discovery endpoint (may be same as above) | `https://auth.pingone.com/abc123/as/.well-known/openid-configuration` |
| **MyChart Client ID** | OAuth2 client ID for MyChart (PingOne) | `mychart-p1-prod` |
| **MyChart Client Secret** | OAuth2 client secret for MyChart (PingOne) | `p1mychart456...` |

### Tips for Creating Configurations

- **Naming Convention**: Use clear, descriptive names that indicate the tenant/environment:
  - ✅ "Production AIC", "Staging PingOne", "Client: Acme Corp"
  - ❌ "Config1", "Test", "Demo"

- **Sharing Discovery URLs**: The discovery URL is often the same for all apps in the same AIC or PingOne realm:
  - You can usually copy the same discovery URL for both EpicCare Link and MyChart within the same identity platform
  - Different issuer URLs might point to different realms, so keep them separate

- **Secret Management**:
  - Store secrets securely — configurations are stored server-side, not in browser storage
  - Use least-privilege client credentials when possible
  - Consider using environment-specific client secrets for better auditability

---

## Switching Tenant Configurations

After creating configurations, switching is simple:

### Via the AIC Tenant Dropdown

1. Click the **AIC Tenant** dropdown in the top-right corner
2. Select the configuration you want to use
3. A confirmation message appears: "Using AIC Tenant: [Configuration Name]"
4. Navigate to either the **EpicCare Link AIC** or **MyChart AIC** demo to see the new credentials in use

### Via the PingOne Tenant Dropdown

1. Click the **PingOne Tenant** dropdown in the top-right corner
2. Select the configuration you want to use
3. A confirmation message appears: "Using PingOne Tenant: [Configuration Name]"
4. Navigate to either the **EpicCare Link PingOne** or **MyChart PingOne** demo to see the new credentials in use

### Independent Selection

Each dropdown is completely independent, allowing you to:

- Use **Production AIC** with **Staging PingOne**
- Use **Dev AIC** with **Dev PingOne**
- Use **Client A's AIC** with **Client B's PingOne**
- Or any other combination that fits your testing needs

The selection is stored in a session cookie (HttpOnly, SameSite=Lax) that persists for 10 minutes.

---

## Default Configuration

The system includes a **"Default Configuration"** that is special:

- **Cannot be deleted or modified** — it's a permanent fallback
- **Built from your `.env` file** at application startup
- **Always available** in both dropdown menus
- **Used for initial app load** until you select a different configuration

### Resetting to Defaults

To reset the demo to its original environment variables:

1. Select **"Default Configuration"** from the **AIC Tenant** dropdown
2. Select **"Default Configuration"** from the **PingOne Tenant** dropdown
3. All settings revert to your `.env` file

### Why a Default Configuration?

The default configuration ensures that:
- You always have a known working baseline
- You can't accidentally delete all configurations
- Reverting to original settings is just one click away
- The app gracefully handles configuration errors

---

## Managing Existing Configurations

### Updating a Configuration

Currently, you can update configurations by:

1. Click **Manage**
2. Find the configuration you want to modify
3. Click the configuration to select it
4. Edit the fields (this feature may be expanded in future versions)
5. Save your changes

**Note:** Direct editing in the modal is not yet implemented; to change a configuration, delete it and create a new one.

### Deleting a Configuration

1. Click **Manage**
2. Find the configuration you want to delete
3. Click the **Delete** button next to it
4. Confirm the deletion in the alert
5. The configuration is removed

**Important:** 
- The "Default Configuration" cannot be deleted
- If you delete the currently selected configuration, the selection automatically switches to "Default Configuration"
- This action cannot be undone

---

## API Reference

The configuration system exposes REST endpoints for programmatic access (useful for automation and integration):

### List All Configurations

```bash
GET /api/config/list
```

**Response:**
```json
{
  "success": true,
  "configs": [
    {
      "id": "default",
      "label": "Default Configuration",
      "createdAt": "2024-01-15T10:30:00Z",
      "apps": {
        "aicIssuer": "https://...",
        "aicDiscoveryUrl": "https://...",
        "epiccareLinkClientId": "...",
        "epiccareLinkClientSecret": "...",
        "mychartClientId": "...",
        "mychartClientSecret": "...",
        "pingoneEpiccareDiscoveryUrl": "https://...",
        "pingoneEpiccareClientId": "...",
        "pingoneEpiccareClientSecret": "...",
        "pingoneMychartDiscoveryUrl": "https://...",
        "pingoneMychartClientId": "...",
        "pingoneMychartClientSecret": "..."
      }
    }
  ]
}
```

### Get a Specific Configuration

```bash
GET /api/config/:id
```

**Response:**
```json
{
  "success": true,
  "config": {
    "id": "prod-aic",
    "label": "Production AIC",
    "createdAt": "2024-01-15T10:30:00Z",
    "apps": { ... }
  }
}
```

### Create a New Configuration

```bash
POST /api/config
Content-Type: application/json

{
  "label": "My New Configuration",
  "apps": {
    "aicIssuer": "https://openam-prod.forgeblocks.com:443/am/oauth2/realms/root/realms/prod",
    "aicDiscoveryUrl": "https://openam-prod.forgeblocks.com/am/oauth2/realms/root/realms/prod/.well-known/openid-configuration",
    "epiccareLinkClientId": "epiccare-link-prod",
    "epiccareLinkClientSecret": "secret123",
    "mychartClientId": "mychart-prod",
    "mychartClientSecret": "secret456",
    "pingoneEpiccareDiscoveryUrl": "https://auth.pingone.com/abc123/as/.well-known/openid-configuration",
    "pingoneEpiccareClientId": "epiccare-link-p1",
    "pingoneEpiccareClientSecret": "p1secret123",
    "pingoneMychartDiscoveryUrl": "https://auth.pingone.com/abc123/as/.well-known/openid-configuration",
    "pingoneMychartClientId": "mychart-p1",
    "pingoneMychartClientSecret": "p1secret456"
  }
}
```

**Response:**
```json
{
  "success": true,
  "config": {
    "id": "config-1234567890",
    "label": "My New Configuration",
    "createdAt": "2024-01-15T14:22:00Z",
    "apps": { ... }
  }
}
```

### Delete a Configuration

```bash
DELETE /api/config/:id
```

**Response:**
```json
{
  "success": true,
  "message": "Configuration deleted"
}
```

**Note:** Attempting to delete "default" returns a 400 error.

### Get Current Session Configuration

```bash
GET /api/config-session
```

**Response:**
```json
{
  "success": true,
  "sessionId": "abc123def456",
  "aicConfigId": "prod-aic",
  "pingoneConfigId": "prod-p1",
  "startedAt": "2024-01-15T14:22:00Z"
}
```

### Set Session Configuration

```bash
POST /api/config-session
Content-Type: application/json

{
  "aicConfigId": "prod-aic",
  "pingoneConfigId": "prod-p1"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Session configuration updated"
}
```

---

## Storage

### File-Based Persistence

Configurations are stored in `/app/configs/tenants.json` (inside the Docker container):

```json
{
  "configs": [
    {
      "id": "config-1234567890",
      "label": "Production",
      "createdAt": "2024-01-15T10:30:00Z",
      "apps": { ... }
    }
  ]
}
```

### In-Memory Fallback

If the container doesn't have write permissions to `/app/configs/`:
- Configurations are stored in memory for the current session
- Changes persist while the container is running
- Configurations are lost when the container stops
- No errors are displayed to the user (graceful degradation)

### Docker Volume Mount

To persist configurations across container restarts, mount a volume:

```bash
docker compose up -d
# Or manually:
docker run -v config-volume:/app/configs ... bxhealth-epiccarelink-demo
```

---

## Troubleshooting

### "Configuration not found" error

**Cause:** You selected a configuration that was deleted while your session was active.

**Solution:**
- Refresh the page (Ctrl+R or Cmd+R)
- The app will automatically fall back to the Default Configuration
- Select a different configuration from the dropdown

### Configurations not persisting after restart

**Cause:** The container is running in read-only mode, or `/app/configs/` directory doesn't have write permissions.

**Solution:**
1. Ensure the volume mount is writable: `docker compose down` then `docker compose up --build`
2. Check Docker Desktop permissions for the volume
3. Configurations will work in-memory for the current session, but won't survive a restart

### Session configuration keeps reverting

**Cause:** Your browser's cookie settings might be blocking HttpOnly session cookies, or your session expired (10-minute TTL).

**Solution:**
- Ensure third-party cookies are allowed in your browser
- Select the configuration again (the 10-minute timer restarts)
- Try a different browser if the issue persists

### Can't create a new configuration

**Cause:** 
- Required field is empty
- Payload size exceeds 65KB
- Invalid JSON format

**Solution:**
- Fill in all fields in the form
- Ensure all discovery URLs are valid HTTPS URLs
- Try refreshing the page and try again

---

## Security Considerations

### For Demo Purposes

- This demo stores credentials server-side, not in browser storage
- Session cookies are HttpOnly and SameSite=Lax to prevent XSS and CSRF attacks
- All communication with the server uses HTTP (acceptable for localhost development)
- Default credentials and secrets are demo values only

### Production Recommendations

- **Do not** use this configuration system in production
- Store secrets in a secure vault (HashiCorp Vault, AWS Secrets Manager, etc.)
- Use environment variables or configuration management services
- Implement role-based access control (RBAC) for configuration changes
- Audit all configuration changes with proper logging
- Rotate secrets regularly
- Never commit secrets to version control

### Best Practices for Demo Use

- Use unique configuration labels for different clients/tenants
- Keep the app behind a firewall during demos
- Reset to Default Configuration when done with a demo
- Don't reuse client secrets across multiple configurations
- Use separate client credentials per tenant when possible

---

## Persistence and Restarts

### Docker Compose

When running with `docker compose`:
```bash
# Stop the container
docker compose down

# Start again - configurations are persisted
docker compose up -d
```

Configurations survive restarts when the volume is mounted properly.

### Manual Docker Run

When using `docker run`:
```bash
# With volume (configurations persist)
docker run -v config-volume:/app/configs ... bxhealth-epiccarelink-demo

# Without volume (configurations lost on restart)
docker run ... bxhealth-epiccarelink-demo
```

---

## Version History

**v1.0.24** — Configuration Management system introduced
- Multi-tenant configuration support
- Independent AIC and PingOne pickers
- File-based persistent storage with in-memory fallback
- Configuration management API
- Session-based selection tracking

---

## Support

For issues or questions:

1. Check the **Troubleshooting** section above
2. Review the **API Reference** for programmatic access
3. Check the application logs: `docker compose logs`
4. Verify `.env` file contains valid configuration values
5. Consult the main [README.md](README.md) for overall app setup
