class ConfigManager {
  constructor(configPath) {
    this.configPath = configPath
  }

  defaultProfiles() {
    return [
      {
        name: 'ollama',
        client: 'ollama',
        url: 'http://localhost:11434',
        model: 'llama3.2',
        api_key: '',
      },
      {
        name: 'lmstudio',
        client: 'lmstudio',
        url: 'http://localhost:1234/api/v1/chat',
        model: '',
        api_key: '',
      },
    ]
  }

  normalizeConfig(saved) {
    if (saved && Array.isArray(saved.profiles)) {
      return {
        profiles: saved.profiles,
        active: saved.active || (saved.profiles[0] && saved.profiles[0].name) || '',
      }
    }
    if (saved && (saved.client !== undefined || saved.url !== undefined)) {
      const name = saved.name || 'default'
      return {
        profiles: [
          {
            name,
            client: saved.client || 'ollama',
            url: saved.url || '',
            model: saved.model || '',
            api_key: saved.api_key || '',
          },
        ],
        active: name,
      }
    }
    const defaults = this.defaultProfiles()
    return { profiles: defaults, active: defaults[0].name }
  }

  load() {
    try {
      return this.normalizeConfig(JSON.parse(require('fs').readFileSync(this.configPath, 'utf-8')))
    } catch {
      return this.normalizeConfig(null)
    }
  }

  save(config) {
    require('fs').writeFileSync(this.configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8')
  }

  getActiveProfile() {
    const cfg = this.load()
    return cfg.profiles.find((p) => p.name === cfg.active) || cfg.profiles[0] || {}
  }
}

module.exports = ConfigManager
