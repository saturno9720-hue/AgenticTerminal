# AgenticTerminal

An Electron chat client for running LLMs locally (Ollama or LM Studio) with a built-in tmux-powered terminal for executing generated code.

![AgenticTerminal screenshot 1](screenshot_1.png)

![AgenticTerminal screenshot 2](screenshot_2.png)

## Features

- Chat with local models through configurable client profiles (Ollama, LM Studio)
- Multiple named profiles with per-profile URL / model / API key, switchable at any time
- Embed a live tmux session at the bottom of the window (view + type into it, Ctrl+L to clear)
- Run generated Python/Bash code directly in the targeted tmux session
- Ask / Run mode toggle and chat / python / bash language tag
- Per-reply token usage shown in the UI
- Command autocomplete for `/`-commands

## Requirements

- Node.js and npm
- Electron (installed via `npm install`)
- `tmux` on your system
- A running local model server: [Ollama](https://ollama.com) (default `http://localhost:11434`) or [LM Studio](https://lmstudio.ai) (default `http://localhost:1234/api/v1/chat`)
- You can also use a remote Ollama Cloud instance with the URL https://api.ollama.com/api/chat.

## Setup

```bash
npm install
npm start
```

## Configuration

Open **Settings** from the title bar to manage profiles:

- **Active profile** — select which profile is used for requests
- **New / Delete** — add or remove profiles
- **Name, Client, URL, Model, API key** — edit the selected profile

The active profile is shown in the title bar. Settings are persisted to `chat_config.json`, which is git-ignored (see `.gitignore`). The app falls back to default profiles if the file is missing.

### Client formats

- **ollama** — posts `{ model, messages, stream: false }` to the configured URL
- **lmstudio** — posts the native `{ model, input: [{ type: "text", content: ... }] }` format to `/api/v1/chat`

## Usage

Type a message and press Enter or click **Send**.

### Language tag

The tag button cycles **chat → python → bash → chat** (or press **Tab**):

- `chat` — normal conversational prompt
- `python` — asks the model for a single Python code block
- `bash` — asks the model for a single Bash command block

### Ask / Run mode

- **Ask** — generated code blocks show a *Run code* button (with a confirmation dialog)
- **Run** — generated code blocks run automatically in the targeted tmux session

### tmux commands

| Command | Description |
| --- | --- |
| `/tmux new <name>` | Create and target a new tmux session |
| `/tmux select <name>` | Target an existing tmux session |
| `/tmux list` | List tmux sessions |
| `/tmux kill <name>` | Kill a tmux session |
| `/run_bash <prompt>` | Ask the model for a single Bash command block |
| `/help` | Show available commands |

### Terminal panel

- Toggle it with the **Terminal** button in the title bar
- It attaches to the targeted tmux session (resized to the panel)
- Click it and type to send keystrokes; paste to insert text
- **Ctrl+L** clears the terminal screen and its scrollback
- The **Clear** button does the same; **Hide** closes the panel

### Token usage

Each assistant reply is followed by a message with the exact token usage. Code execution output (kept in the conversation history but not rendered) shows an estimated token count instead.

## Project structure

```
main.js        Electron main process: window, IPC, model requests, tmux bridge
preload.js     Context-isolated IPC bridge exposed as window.api
renderer.js    Chat UI, settings, terminal panel, tmux commands
index.html     UI markup
styles.css     Styling
chat_config.json  Local settings (git-ignored, contains API keys)
```

## License

See the `LICENSE` file in this repository.
