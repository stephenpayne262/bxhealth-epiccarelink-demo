# Multi-Tenant Configuration Management

This guide explains how to use the multi-tenant configuration system to manage credentials and settings for multiple PingOne tenants.

## Overview

The configuration system allows you to:
- Save multiple tenant configurations with custom labels
- Switch between AIC and PingOne tenant configurations separately
- Manage tenant-specific credentials including:
  - Issuer URLs
  - Discovery URLs
  - Client IDs and Secrets
  - For both EpicCare Link and MyChart applications
  - For both AIC and PingOne integrations

## User Interface

### Configuration Pickers in the Top Navigation

The home page (`/`) displays two configuration dropdowns in the top-right corner:

1. **AIC Tenant** - For EpicCare Link and MyChart AIC applications
2. **PingOne Tenant** - For EpicCare Link and MyChart PingOne applications

### Manage Configurations

Click the **Manage** button to open the configuration management modal where you can:
- Create new configurations
- View all saved configurations
- Delete custom configurations (default cannot be deleted)

## Creating a New Configuration

1. Navigate to the home page (`http://localhost:3010`)
2. Click the **Manage** button in the top-right corner
3. Fill in the **Configuration Label** (e.g., "Production Tenant", "Dev Environment")
4. Enter the credentials for each app:

### AIC Apps Section
- **AIC Issuer** - The OAuth2 issuer URL for your AIC instance
- **Discovery URL** - The OpenID Connect discovery endpoint
- **EpicCare Link Client ID** - OAuth2 client ID for EpicCare Link app
- **EpicCare Link Client Secret** - OAuth2 client secret for EpicCare Link
- **MyChart Client ID** - OAuth2 client ID for MyChart AIC app
- **MyChart Client Secret** - OAuth2 client secret for MyChart AIC

### PingOne Apps Section
- **PingOne Discovery URL (EpicCare Link)** - OpenID Connect discovery endpoint for PingOne
- **EpicCare Link PingOne Client ID** - OAuth2 client ID for EpicCare Link (PingOne)
- **EpicCare Link PingOne Client Secret** - OAuth2 client secret for EpicCare Link (PingOne)
- **PingOne Discovery URL (MyChart)** - OpenID Connect discovery endpoint for MyChart (may be the same)
- **MyChart PingOne Client ID** - OAuth2 client ID for MyChart (PingOne)
- **MyChart PingOne Client Secret** - OAuth2 client secret for MyChart (PingOne)

5. Click **Save New Configuration**

## Switching Tenant Configurations

After creating configurations:

1. Use the **AIC Tenant** dropdown to select which configuration to use for EpicCare Link AIC and MyChart AIC demos
2. Use the **PingOne Tenant** dropdown to select which configuration to use for EpicCare Link PingOne and MyChart PingOne demos
3. When you change either dropdown, you'll see a confirmation message

The selection is stored in a session cookie that persists for 10 minutes.

## Default Configuration

The system includes a "Default Configuration" that cannot be deleted. It contains:
- The initial settings from your `.env` file at startup
- Placeholder values for PingOne apps (empty by default)

You can always revert to the default configuration by selecting it from either dropdown.

## API Reference

### List All Configurations
```
GET /api/config/list
```

Returns an array of configuration metadata (excluding sensitive credentials).

### Get a Specific Configuration
```
GET /api/config/{id}
```

Returns the full configuration for the specified ID.

### Create a New Configuration
```
POST /api/config
Content-Type: application/json

{
  "label": "My Tenant",
  "apps": {
    "epiccarelink": {
      "clientId": "...",
      "clientSecret": "...",
      "tokenEndpointAuthMethod": "client_secret_post",
      "issuer": "https://...",
      "discoveryUrl": "https://.../.well-known/openid-configuration"
    },
    "mychart": {
      "clientId": "...",
      "clientSecret": "...",
      "tokenEndpointAuthMethod": "client_secret_basic",
      "issuer": "https://...",
      "discoveryUrl": "https://.../.well-known/openid-configuration"
    },
    "epiccare-pingone": {
      "clientId": "...",
      "clientSecret": "...",
      "tokenEndpointAuthMethod": "client_secret_basic",
      "discoveryUrl": "https://.../.well-known/openid-configuration",
      "scope": "openid profile email",
      "issuer": ""
    },
    "mychart-pingone": {
      "clientId": "...",
      "clientSecret": "...",
      "tokenEndpointAuthMethod": "client_secret_basic",
      "discoveryUrl": "https://.../.well-known/openid-configuration",
      "scope": "openid profile email",
      "issuer": ""
    }
  }
}
```

Returns the created configuration with a generated ID.

### Update a Configuration
```
PUT /api/config/{id}
Content-Type: application/json

{
  "label": "Updated Tenant Name",
  "apps": { ... }
}
```

**Note:** Cannot update the default configuration (id=default).

### Delete a Configuration
```
DELETE /api/config/{id}
```

**Note:** Cannot delete the default configuration.

### Get Current Session Configuration
```
GET /api/config-session
```

Returns the currently active configuration IDs for this session:
```json
{
  "aicConfigId": "default",
  "pingoneConfigId": "tenant-xyz"
}
```

### Set Session Configuration
```
POST /api/config-session
Content-Type: application/json

{
  "aicConfigId": "tenant-xyz",
  "pingoneConfigId": "default"
}
```

Sets the active configuration for this session and returns a cookie.

## Storage

Configurations are stored in memory and optionally persisted to the filesystem at `/app/configs/tenants.json` when the app can write to the directory.

- **In-memory storage**: Configurations are always available during the current session
- **Persistent storage**: If the app has write permissions, configurations are saved to disk and loaded at startup
- **No storage**: If the app cannot write to disk, configurations persist for the current session only

The default configuration is always generated from environment variables at startup and cannot be deleted.

## Security Considerations

- **Demo Application**: This is a demonstration app. Do not use production credentials.
- **Local Storage**: Configurations are stored locally on the server. For production use, implement secure credential management (e.g., HashiCorp Vault, AWS Secrets Manager).
- **Session Cookies**: The session configuration is stored in an HttpOnly, SameSite=Lax cookie valid for 10 minutes.
- **API Access**: The configuration API is not authenticated. In production, add authentication and authorization.

## Troubleshooting

### "Cannot modify default configuration" error
The default configuration is protected and cannot be edited or deleted. Create a new configuration instead.

### "Failed to persist configurations" warning
The app does not have permission to write to the `/app/configs` directory. Configurations will work for this session but will be lost when the app restarts. This is expected in Docker containers without mounted volumes.

### Configuration not persisting after restart
Make sure to mount a volume to `/app/configs` in your Docker Compose configuration:
```yaml
volumes:
  - ./configs:/app/configs
```

## Examples

### Example: Creating a Development Environment Configuration

```bash
curl -X POST http://localhost:3010/api/config \
  -H "Content-Type: application/json" \
  -d '{
    "label": "Development Environment",
    "apps": {
      "epiccarelink": {
        "clientId": "dev-epiccare-aic",
        "clientSecret": "dev-secret-123",
        "tokenEndpointAuthMethod": "client_secret_post",
        "issuer": "https://dev-aic.example.com/oauth2/issuer",
        "discoveryUrl": "https://dev-aic.example.com/oauth2/.well-known/openid-configuration"
      },
      "mychart": {
        "clientId": "dev-mychart-aic",
        "clientSecret": "dev-secret-456",
        "tokenEndpointAuthMethod": "client_secret_basic",
        "issuer": "https://dev-aic.example.com/oauth2/issuer",
        "discoveryUrl": "https://dev-aic.example.com/oauth2/.well-known/openid-configuration"
      },
      "epiccare-pingone": {
        "clientId": "dev-epiccare-p1",
        "clientSecret": "dev-secret-789",
        "tokenEndpointAuthMethod": "client_secret_basic",
        "discoveryUrl": "https://auth.dev.pingone.com/abc123/as/.well-known/openid-configuration",
        "scope": "openid profile email",
        "issuer": ""
      },
      "mychart-pingone": {
        "clientId": "dev-mychart-p1",
        "clientSecret": "dev-secret-012",
        "tokenEndpointAuthMethod": "client_secret_basic",
        "discoveryUrl": "https://auth.dev.pingone.com/abc123/as/.well-known/openid-configuration",
        "scope": "openid profile email",
        "issuer": ""
      }
    }
  }'
```

### Example: Switching to Production Configuration
```bash
# First, get the config ID
curl http://localhost:3010/api/config/list | jq '.[] | select(.label=="Production") | .id'

# Then switch to it
curl -X POST http://localhost:3010/api/config-session \
  -H "Content-Type: application/json" \
  -d '{
    "aicConfigId": "tenant-prod-123",
    "pingoneConfigId": "tenant-prod-123"
  }'
```

## Related Documentation

- [README.md](README.md) - Main application documentation
- [.env.example](.env.example) - Environment variable reference
