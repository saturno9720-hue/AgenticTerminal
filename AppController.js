class AppController {
  constructor({ configManager, chatClient, tmuxController }) {
    this.configManager = configManager
    this.chatClient = chatClient
    this.tmuxController = tmuxController
  }

  registerIpcHandlers() {
    const { ipcMain } = require('electron')

    ipcMain.handle('load-config', () => this.configManager.load())
    ipcMain.handle('save-config', (_event, config) => {
      this.configManager.save(config)
      return { ok: true }
    })
    ipcMain.handle('chat', (_event, messages) => this.chatClient.chat(messages))
    ipcMain.handle('tmux', (_event, action, ...args) => this.tmuxController.handle(action, ...args))
  }
}

module.exports = AppController
