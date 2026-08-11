const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')
const { execFile, spawn } = require('child_process')
const { promisify } = require('util')

const execFileAsync = promisify(execFile)

const CONFIG_PATH = path.join(__dirname, 'chat_config.json')

function defaultProfiles() {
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

// Migrates the legacy single-config format into the profile-list format.
function normalizeConfig(saved) {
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
  const defaults = defaultProfiles()
  return { profiles: defaults, active: defaults[0].name }
}

function loadConfig() {
  try {
    return normalizeConfig(JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')))
  } catch {
    return normalizeConfig(null)
  }
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n', 'utf-8')
}

function getActiveProfile() {
  const cfg = loadConfig()
  return cfg.profiles.find((p) => p.name === cfg.active) || cfg.profiles[0] || {}
}

function createWindow() {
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
}

async function chatWithModel(messages) {
  const profile = getActiveProfile()
  const url = (profile.url || '').trim()
  if (!url) return { error: 'No model URL configured. Open Settings and set a URL.' }
  if (!profile.model) {
    return { error: 'No model configured for the active profile. Open Settings and set a Model.' }
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: 'Cannot send an empty message history to the model.' }
  }

  const isLmStudio = (profile.client || '').toLowerCase() === 'lmstudio'
  // LM Studio's local server speaks its own native API: /api/v1/chat with an
  // "input" field that must be an array of content blocks discriminated by
  // type ('text' | 'image'). Keep the message role on each block so the model
  // can actually produce a reply instead of an empty prompt.
  const payload = isLmStudio
    ? {
        model: profile.model,
        input: messages.map((m) => ({
          type: 'text',
          content: m.content,
        })),
      }
    : { model: profile.model, messages, stream: false }
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'AgenticTerminal/0.1' }
  if (profile.api_key) headers['Authorization'] = `Bearer ${profile.api_key}`

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(120000),
    })
    if (!resp.ok) {
      // Surface the server's own error text so real causes (like LM Studio's
      // "input is required") are visible in the UI instead of a bare status.
      let detail = ''
      try {
        const err = await resp.json()
        detail = typeof err?.error === 'string' ? err.error : JSON.stringify(err)
      } catch {
        try {
          detail = await resp.text()
        } catch {}
      }
      return {
        error: `Model request failed with HTTP ${resp.status}${detail ? ` — ${detail}` : ''}`,
      }
    }
    const data = await resp.json()
    if (data && data.error) {
      return { error: typeof data.error === 'string' ? data.error : JSON.stringify(data.error) }
    }
    // LM Studio's native /api/v1/chat returns the reply under output[] as
    // {type:'message', content}, with usage under stats.
    const lmOutput = Array.isArray(data.output)
      ? data.output
          .map((o) =>
            typeof o.content === 'string'
              ? o.content
              : Array.isArray(o.content)
                ? o.content.map((b) => (b && typeof b.text === 'string' ? b.text : '')).join('')
                : ''
          )
          .filter(Boolean)
          .join('\n')
      : ''
    const reply =
      lmOutput ||
      (data.message && typeof data.message.content === 'string' && data.message.content) ||
      (data.choices &&
        data.choices[0] &&
        data.choices[0].message &&
        typeof data.choices[0].message.content === 'string' &&
        data.choices[0].message.content) ||
      (data.choices && data.choices[0] && typeof data.choices[0].text === 'string' && data.choices[0].text) ||
      (data.choices && data.choices[0] && typeof data.choices[0].content === 'string' && data.choices[0].content) ||
      (typeof data.output === 'string' && data.output) ||
      (typeof data.completion === 'string' && data.completion) ||
      (typeof data.text === 'string' && data.text) ||
      ''
    // Token usage comes back in several shapes: OpenAI-style under data.usage
    // (prompt_tokens / completion_tokens), Ollama-style at the top level
    // (prompt_eval_count / eval_count), and LM Studio native under data.stats
    // (input_tokens / total_output_tokens). Handle all three.
    const raw = data.usage || data.stats || {}
    const prompt = raw.prompt_tokens ?? raw.input_tokens ?? data.prompt_eval_count
    const completion =
      raw.completion_tokens ?? raw.total_output_tokens ?? data.eval_count
    const usage =
      prompt !== undefined || completion !== undefined
        ? {
            prompt: prompt ?? 0,
            completion: completion ?? 0,
            total:
              raw.total_tokens ?? (Number(prompt || 0) + Number(completion || 0)),
          }
        : null
    if (!reply.trim()) {
      // Include the response shape so a wrong-format reply is easy to spot.
      let preview = ''
      try {
        preview = JSON.stringify(data).slice(0, 300)
      } catch {}
      return {
        error: `Empty reply from model. Response keys: ${Object.keys(data).join(', ')}. Body: ${preview}`,
      }
    }
    return { reply: reply.trim(), usage }
  } catch (err) {
    return { error: `Could not reach the model at ${url}: ${err.message}` }
  }
}

async function tmux(args) {
  return execFileAsync('tmux', args, { timeout: 10000 }).catch((err) => {
    throw new Error((err.stderr || err.message || '').trim() || 'tmux error')
  })
}

async function tmuxNew(name) {
  await tmux(['new-session', '-d', '-s', name])
  return { ok: true }
}

async function tmuxList() {
  try {
    const { stdout } = await tmux(['list-sessions', '-F', '#{session_name}'])
    return { ok: true, sessions: stdout.split('\n').map((s) => s.trim()).filter(Boolean) }
  } catch {
    // tmux server not running yet: no sessions exist.
    return { ok: true, sessions: [] }
  }
}

async function tmuxKill(name) {
  await tmux(['kill-session', '-t', name])
  return { ok: true }
}

function tmuxLoadBuffer(input) {
  return new Promise((resolve, reject) => {
    const child = spawn('tmux', ['load-buffer', '-'])
    child.stdin.write(input)
    child.stdin.end()
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`tmux load-buffer failed (code ${code})`))
    })
  })
}

async function tmuxRun(name, code, enters) {
  // Clear the terminal screen first, so only the new run's output is visible.
  await tmux(['send-keys', '-t', name, '-l', 'clear'])
  await tmux(['send-keys', '-t', name, 'Enter'])
  // Paste the whole block through tmux's paste buffer with bracketed paste
  // (-p). This preserves the exact text and stops the Python REPL from
  // re-indenting pasted lines.
  await tmuxLoadBuffer(code)
  await tmux(['paste-buffer', '-t', name, '-p'])
  // Bash needs one Enter; a Python REPL block needs two (complete + execute).
  const count = enters || 2
  for (let i = 0; i < count; i++) {
    await tmux(['send-keys', '-t', name, 'Enter'])
  }
  // Give the code a moment, then capture the latest pane output.
  await new Promise((r) => setTimeout(r, 1500))
  let output = ''
  try {
    const { stdout } = await tmux(['capture-pane', '-t', name, '-p'])
    output = stdout.trim().split('\n').slice(-50).join('\n')
  } catch {
    // capture failed; still report success for the send
  }
  return { ok: true, output }
}

async function tmuxCapture(name) {
  // -S - captures from the start of scrollback, not just the visible screen,
  // so earlier output is never trimmed away.
  const { stdout } = await tmux(['capture-pane', '-t', name, '-p', '-S', '-'])
  return { ok: true, output: stdout }
}

async function tmuxType(name, text) {
  await tmux(['send-keys', '-t', name, '-l', text])
  return { ok: true }
}

async function tmuxSendKey(name, key) {
  await tmux(['send-keys', '-t', name, key])
  return { ok: true }
}

async function tmuxResize(name, cols, rows) {
  await tmux(['resize-window', '-t', name, '-x', String(cols), '-y', String(rows)])
  return { ok: true }
}

async function tmuxClear(name) {
  // Clear the visible screen (C-l) and purge tmux's scrollback history.
  // Because capture reads from scrollback start, clearing history is what
  // actually empties the terminal panel.
  await tmux(['send-keys', '-t', name, 'C-l'])
  try {
    await tmux(['clear-history', '-t', name])
  } catch {
    // clear-history is best-effort; never fail the whole clear over it.
  }
  return { ok: true }
}

async function handleTmux(action, ...args) {
  try {
    switch (action) {
      case 'new':
        return await tmuxNew(args[0])
      case 'list':
        return await tmuxList()
      case 'kill':
        return await tmuxKill(args[0])
      case 'run':
        return await tmuxRun(args[0], args[1], args[2])
      case 'capture':
        return await tmuxCapture(args[0])
      case 'type':
        return await tmuxType(args[0], args[1])
      case 'sendkey':
        return await tmuxSendKey(args[0], args[1])
      case 'resize':
        return await tmuxResize(args[0], args[1], args[2])
      case 'clear':
        return await tmuxClear(args[0])
      default:
        return { ok: false, error: `Unknown tmux action: ${action}` }
    }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}

app.whenReady().then(() => {
  ipcMain.handle('load-config', () => loadConfig())
  ipcMain.handle('save-config', (_event, config) => {
    saveConfig(config)
    return { ok: true }
  })
  ipcMain.handle('chat', (_event, messages) => chatWithModel(messages))
  ipcMain.handle('tmux', (_event, action, ...args) => handleTmux(action, ...args))
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
