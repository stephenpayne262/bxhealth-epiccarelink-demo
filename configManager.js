const fs = require('fs');
const path = require('path');

const CONFIG_DIR = path.join(__dirname, 'configs');
const CONFIG_FILE = path.join(CONFIG_DIR, 'tenants.json');

const DEFAULT_CONFIG = {
  id: 'default',
  label: 'Default Configuration',
  isDefault: true,
  createdAt: new Date().toISOString(),
  apps: {
    epiccarelink: {
      issuer: 'https://openam-scp-1025.forgeblocks.com:443/am/oauth2/realms/root/realms/alpha',
      discoveryUrl: 'https://openam-scp-1025.forgeblocks.com/am/oauth2/realms/root/realms/alpha/.well-known/openid-configuration',
      clientId: 'epiccarelink',
      clientSecret: '',
      tokenEndpointAuthMethod: 'client_secret_post'
    },
    mychart: {
      issuer: 'https://openam-scp-1025.forgeblocks.com:443/am/oauth2/realms/root/realms/alpha',
      discoveryUrl: 'https://openam-scp-1025.forgeblocks.com/am/oauth2/realms/root/realms/alpha/.well-known/openid-configuration',
      clientId: '',
      clientSecret: '',
      tokenEndpointAuthMethod: 'client_secret_basic'
    },
    'epiccare-pingone': {
      issuer: '',
      discoveryUrl: '',
      clientId: '',
      clientSecret: '',
      tokenEndpointAuthMethod: 'client_secret_basic'
    },
    'mychart-pingone': {
      issuer: '',
      discoveryUrl: '',
      clientId: '',
      clientSecret: '',
      tokenEndpointAuthMethod: 'client_secret_basic'
    }
  }
};

class ConfigManager {
  constructor() {
    this.configs = new Map();
    this.ensureConfigDir();
    this.loadConfigs();
  }

  ensureConfigDir() {
    try {
      if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
      }
    } catch (error) {
      if (error.code !== 'EEXIST') {
        console.warn('Warning: Could not create config directory, using in-memory storage only:', error.message);
      }
    }
  }

  loadConfigs() {
    this.configs.clear();
    this.configs.set('default', structuredClone(DEFAULT_CONFIG));

    if (fs.existsSync(CONFIG_FILE)) {
      try {
        const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed.tenants)) {
          for (const tenant of parsed.tenants) {
            if (tenant.id && tenant.id !== 'default') {
              this.configs.set(tenant.id, tenant);
            }
          }
        }
      } catch (error) {
        console.error('Failed to load tenant configurations:', error);
      }
    }
  }

  saveConfigs() {
    const tenants = Array.from(this.configs.values()).filter(c => c.id !== 'default');
    try {
      if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
      }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify({ tenants }, null, 2), 'utf-8');
    } catch (error) {
      console.warn('Warning: Could not persist configuration to disk:', error.message);
      // Continue anyway - configurations will be kept in memory for this session
    }
  }

  getAll() {
    return Array.from(this.configs.values());
  }

  getById(id) {
    return this.configs.get(id);
  }

  create(label, apps) {
    const id = `tenant-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const config = {
      id,
      label,
      isDefault: false,
      createdAt: new Date().toISOString(),
      apps
    };
    this.configs.set(id, config);
    this.saveConfigs();
    return config;
  }

  update(id, label, apps) {
    if (id === 'default') {
      throw new Error('Cannot modify default configuration');
    }
    if (!this.configs.has(id)) {
      throw new Error(`Configuration not found: ${id}`);
    }
    const config = this.configs.get(id);
    config.label = label;
    config.apps = apps;
    config.updatedAt = new Date().toISOString();
    this.saveConfigs();
    return config;
  }

  delete(id) {
    if (id === 'default') {
      throw new Error('Cannot delete default configuration');
    }
    if (!this.configs.has(id)) {
      throw new Error(`Configuration not found: ${id}`);
    }
    this.configs.delete(id);
    this.saveConfigs();
  }

  getAppConfig(configId, appName) {
    const config = this.getById(configId);
    if (!config) {
      throw new Error(`Configuration not found: ${configId}`);
    }
    return config.apps[appName];
  }

  getAICAppsConfig(configId) {
    const config = this.getById(configId);
    if (!config) {
      throw new Error(`Configuration not found: ${configId}`);
    }
    return {
      epiccarelink: config.apps.epiccarelink,
      mychart: config.apps.mychart
    };
  }

  getPingOneAppsConfig(configId) {
    const config = this.getById(configId);
    if (!config) {
      throw new Error(`Configuration not found: ${configId}`);
    }
    return {
      'epiccare-pingone': config.apps['epiccare-pingone'],
      'mychart-pingone': config.apps['mychart-pingone']
    };
  }
}

module.exports = new ConfigManager();
