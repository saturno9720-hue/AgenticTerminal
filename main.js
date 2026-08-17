const path = require('path')
const ConfigManager = require('./ConfigManager')
const ChatClient = require('./ChatClient')
const TmuxController = require('./TmuxController')
const AppController = require('./AppController')
const WindowManager = require('./WindowManager')

const CONFIG_PATH = path.join(__dirname, 'chat_config.json')
const configManager = new ConfigManager(CONFIG_PATH)
const chatClient = new ChatClient(configManager)
const tmuxController = new TmuxController()

const appController = new AppController({ configManager, chatClient, tmuxController })
const windowManager = new WindowManager()

const { app } = require('electron')

app.whenReady().then(() => {
  appController.registerIpcHandlers()
  windowManager.createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  const { BrowserWindow } = require('electron')
  if (BrowserWindow.getAllWindows().length === 0) windowManager.createWindow()
})
