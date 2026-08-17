class WindowManager {
  createWindow() {
    const { BrowserWindow } = require('electron')
    const path = require('path')

    const win = new BrowserWindow({
      width: 480,
      height: 640,
      minWidth: 360,
      minHeight: 480,
      title: 'AgenticTerminal',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.js'),
      },
    })
    win.maximize()
    win.loadFile(path.join(__dirname, 'index.html'))
    return win
  }
}

module.exports = WindowManager
