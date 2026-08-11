const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  loadConfig: () => ipcRenderer.invoke('load-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  sendMessage: (messages) => ipcRenderer.invoke('chat', messages),
  tmux: (action, ...args) => ipcRenderer.invoke('tmux', action, ...args),
})
