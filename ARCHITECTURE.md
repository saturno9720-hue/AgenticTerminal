# AgenticTerminal — Architecture

## Overview

AgenticTerminal is an Electron desktop app that combines a chat UI for local LLMs
(Ollama / LM Studio) with an embedded tmux terminal, letting users ask for code and
run it directly in a managed session.

## Directory Structure

```
AgenticTerminal/
├── alt_main.js              # New modular entry point (uses classes)
├── main.js                  # Original monolithic entry point
├── preload.js               # Electron preload — exposes IPC bridge to renderer
├── index.html               # Main window HTML — loads Web Components
├── styles.css               # Global styles (Catppuccin Mocha palette)
├── renderer.js              # Renderer-process logic (chat, terminal, settings)
│
├── ConfigManager.js         # OOP — config load/save/profile management
├── ChatClient.js            # OOP — LLM API calls (Ollama & LM Studio)
├── TmuxController.js        # OOP — all tmux session operations
├── AppController.js         # OOP — IPC handler registration (controller layer)
├── WindowManager.js         # OOP — Electron BrowserWindow creation (UI layer)
│
├── components/              # Web Components (no Shadow DOM)
│   ├── HeaderComponent.js       # Title bar with dots, labels, buttons
│   ├── ChatHistoryComponent.js  # Scrollable chat message area
│   ├── TerminalPanelComponent.js# Embedded tmux terminal viewer
│   ├── InputBarComponent.js     # Text input, mode/tag toggles, send button
│   ├── SettingsModalComponent.js# Profile settings modal
│   └── RunModalComponent.js     # Code execution confirmation modal
│
└── chat_config.json         # Persisted user config (profiles, active profile)
```

## Layer Diagram

```
┌─────────────────────────────────────────────────────┐
│                  Renderer Process                    │
│                                                      │
│  ┌──────────────┐   ┌────────────────────────────┐  │
│  │ Web Components│   │      renderer.js           │  │
│  │ (HTML/UI)     │◄──│  (chat logic, terminal,    │  │
│  │              │   │   settings, commands)       │  │
│  └──────────────┘   └────────────┬───────────────┘  │
│                                  │ window.api.*      │
├──────────────────────────────────┼──────────────────┤
│            preload.js            │ (contextBridge)   │
├──────────────────────────────────┼──────────────────┤
│                  Main Process     │                   │
│                                  ▼                   │
│  ┌──────────────────────────────────────────────┐   │
│  │              AppController.js                 │   │
│  │  Registers IPC handlers, delegates to:        │   │
│  │  ┌─────────────┐ ┌────────────┐ ┌──────────┐│   │
│  │  │ConfigManager│ │ ChatClient │ │TmuxCtrl  ││   │
│  │  └─────────────┘ └────────────┘ └──────────┘│   │
│  └──────────────────────────────────────────────┘   │
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │           WindowManager.js                    │   │
│  │  Creates BrowserWindow, loads index.html      │   │
│  └──────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

## Class Responsibilities

| Class | File | Role |
|-------|------|------|
| **ConfigManager** | `ConfigManager.js` | Load/save `chat_config.json`, normalize legacy formats, manage profiles |
| **ChatClient** | `ChatClient.js` | POST to Ollama/LM Studio API, parse responses, extract token usage |
| **TmuxController** | `TmuxController.js` | Create/kill/list sessions, run code, capture output, type/send keys |
| **AppController** | `AppController.js` | Wire IPC channels to ConfigManager, ChatClient, TmuxController |
| **WindowManager** | `WindowManager.js` | Create Electron window with preload, load `index.html` |

## IPC Channels (preload.js → Main)

| Channel | Args | Handler |
|---------|------|---------|
| `load-config` | — | `ConfigManager.load()` |
| `save-config` | `config` | `ConfigManager.save(config)` |
| `chat` | `messages[]` | `ChatClient.chat(messages)` |
| `tmux` | `action, ...args` | `TmuxController.handle(action, ...args)` |

## Web Components

Custom elements registered without Shadow DOM (light DOM for full CSS access):

| Tag | File | Purpose |
|-----|------|---------|
| `<header-component>` | `HeaderComponent.js` | Title bar, session/profile labels, toggle buttons |
| `<chat-history>` | `ChatHistoryComponent.js` | Scrollable message list container |
| `<terminal-panel>` | `TerminalPanelComponent.js` | tmux pane viewer with resize, clear, hide |
| `<input-bar>` | `InputBarComponent.js` | Chat input, autocomplete, mode/tag toggles |
| `<settings-modal>` | `SettingsModalComponent.js` | Multi-profile config editor |
| `<run-modal>` | `RunModalComponent.js` | Code preview + confirm before execution |

## Data Flow

1. **User types message** → `renderer.js` builds conversation array
2. **Send to model** → `window.api.sendMessage(conversation)` → IPC → `ChatClient.chat()`
3. **LLM reply** → returned via IPC → `renderer.js` renders markdown + syntax highlighting
4. **Run code** → `window.api.tmux('run', session, code)` → IPC → `TmuxController.run()`
5. **Terminal polling** → `renderer.js` polls `tmux capture` every 50ms to update the embedded terminal

## Entry Points

- **Original**: `main.js` (monolithic, all logic in one file)
- **Modular**: `alt_main.js` (wires ConfigManager → AppController → WindowManager)

To switch, change `"main"` in `package.json` to `"alt_main.js"`.
