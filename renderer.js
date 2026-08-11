// AgenticTerminal chat UI + settings (loaded from / saved to chat_config.json).

// Migrate localStorage keys from the old app name so no settings are lost.
const KEY_MIGRATIONS = [
  ['agenticcoder_session', 'agenticterminal_session'],
  ['agenticcoder_run_mode', 'agenticterminal_run_mode'],
  ['agenticcoder_lang_tag', 'agenticterminal_lang_tag'],
  ['agenticcoder_conversation', 'agenticterminal_conversation'],
  ['agenticcoder_terminal', 'agenticterminal_terminal'],
]
for (const [oldKey, newKey] of KEY_MIGRATIONS) {
  if (localStorage.getItem(newKey) === null && localStorage.getItem(oldKey) !== null) {
    localStorage.setItem(newKey, localStorage.getItem(oldKey))
  }
  localStorage.removeItem(oldKey)
}

const history = document.getElementById('history')
const input = document.getElementById('input')
const sendBtn = document.getElementById('send')

// Settings UI elements
const settingsBtn = document.getElementById('settings-btn')
const modal = document.getElementById('settings-modal')
const cfgProfiles = document.getElementById('cfg-profiles')
const cfgName = document.getElementById('cfg-name')
const cfgNew = document.getElementById('cfg-new')
const cfgDelete = document.getElementById('cfg-delete')
const cfgClient = document.getElementById('cfg-client')
const cfgUrl = document.getElementById('cfg-url')
const cfgModel = document.getElementById('cfg-model')
const cfgApiKey = document.getElementById('cfg-api-key')
const cfgSave = document.getElementById('cfg-save')
const cfgCancel = document.getElementById('cfg-cancel')

// Active tmux session (persisted so the app remembers which one is targeted)
const sessionLabel = document.getElementById('session-label')
let activeSession = localStorage.getItem('agenticterminal_session') || ''

// Type of the most recently generated code block ('py' or 'bash').
let lastCodeType = 'py'

function updateSessionLabel() {
  sessionLabel.textContent = activeSession ? `Session: ${activeSession}` : 'No session'
  if (activeSession) {
    localStorage.setItem('agenticterminal_session', activeSession)
  } else {
    localStorage.removeItem('agenticterminal_session')
  }
}

const profileLabel = document.getElementById('profile-label')

function updateProfileLabel() {
  profileLabel.textContent = activeProfile ? `Profile: ${activeProfile.name}` : 'No profile'
}

let config = null
let activeProfile = null

// Render code blocks with syntax highlighting when both libs are present.
if (window.marked && window.hljs) {
  marked.use({
    renderer: {
      code(code, infostring) {
        const lang = (infostring || '').split(/\s+/)[0]
        let highlighted
        if (lang && hljs.getLanguage(lang)) {
          highlighted = hljs.highlight(code, { language: lang }).value
        } else {
          highlighted = hljs.highlightAuto(code).value
        }
        const cls = lang ? ` class="language-${lang}"` : ''
        return `<pre><code class="hljs"${cls}>${highlighted}</code></pre>`
      },
    },
  })
}

async function loadConfig() {
  if (!window.api) return
  config = await window.api.loadConfig()
  activeProfile = null
  populateProfiles()
  selectProfile(config.active)
  updateProfileLabel()
}

function populateProfiles() {
  cfgProfiles.innerHTML = ''
  config.profiles.forEach((p) => {
    const opt = document.createElement('option')
    opt.value = p.name
    opt.textContent = p.name
    cfgProfiles.appendChild(opt)
  })
}

function selectProfile(name) {
  activeProfile = config.profiles.find((p) => p.name === name) || config.profiles[0]
  cfgProfiles.value = activeProfile ? activeProfile.name : ''
  fillSettingsForm()
}

function fillSettingsForm() {
  if (!activeProfile) return
  cfgName.value = activeProfile.name || ''
  cfgClient.value = activeProfile.client || 'ollama'
  cfgUrl.value = activeProfile.url || ''
  cfgModel.value = activeProfile.model || ''
  cfgApiKey.value = activeProfile.api_key || ''
}

function openSettings() {
  fillSettingsForm()
  modal.classList.remove('hidden')
}

function closeSettings() {
  modal.classList.add('hidden')
}

function clientDefaultUrl(client) {
  return client === 'lmstudio'
    ? 'http://localhost:1234/api/v1/chat'
    : 'http://localhost:11434'
}

async function saveSettings() {
  if (!window.api || !activeProfile) return
  activeProfile.name = cfgName.value.trim() || activeProfile.name
  activeProfile.client = cfgClient.value
  activeProfile.url = cfgUrl.value.trim()
  activeProfile.model = cfgModel.value.trim()
  activeProfile.api_key = cfgApiKey.value
  config.active = activeProfile.name
  await window.api.saveConfig(config)
  populateProfiles()
  cfgProfiles.value = activeProfile.name
  updateProfileLabel()
  closeSettings()
}

const clearBtn = document.getElementById('clear-btn')

clearBtn.addEventListener('click', () => {
  history.innerHTML = ''
  clearConversation()
  addMessage('system', 'Session cleared.')
})

settingsBtn.addEventListener('click', openSettings)
cfgSave.addEventListener('click', saveSettings)
cfgCancel.addEventListener('click', closeSettings)

cfgProfiles.addEventListener('change', () => selectProfile(cfgProfiles.value))

cfgNew.addEventListener('click', () => {
  const client = cfgClient.value || 'ollama'
  const base = client === 'lmstudio' ? 'lmstudio' : 'ollama'
  const name = `${base}-${config.profiles.length + 1}`
  config.profiles.push({
    name,
    client,
    url: clientDefaultUrl(client),
    model: '',
    api_key: '',
  })
  config.active = name
  populateProfiles()
  selectProfile(name)
  cfgName.focus()
})

cfgDelete.addEventListener('click', () => {
  if (config.profiles.length <= 1) {
    addMessage('system', 'Cannot delete the last profile.')
    return
  }
  const name = cfgProfiles.value
  config.profiles = config.profiles.filter((p) => p.name !== name)
  if (config.active === name) config.active = config.profiles[0].name
  populateProfiles()
  selectProfile(config.active)
})

// --- Ask/Run mode toggle (next to the chat box) ---
const modeBtn = document.getElementById('mode-btn')
let runMode = localStorage.getItem('agenticterminal_run_mode') || 'ask'

function updateModeBtn() {
  modeBtn.textContent = runMode === 'auto' ? 'Run' : 'Ask'
  modeBtn.classList.toggle('run', runMode === 'auto')
  modeBtn.classList.toggle('ask', runMode !== 'auto')
}

modeBtn.addEventListener('click', () => {
  runMode = runMode === 'auto' ? 'ask' : 'auto'
  localStorage.setItem('agenticterminal_run_mode', runMode)
  updateModeBtn()
})

// --- Code language tag (sticky: chat / py / bash) ---
const tagBtn = document.getElementById('tag-btn')
let langTag = localStorage.getItem('agenticterminal_lang_tag') || 'off'

function updateTagBtn() {
  tagBtn.textContent = langTag === 'py' ? 'python' : langTag === 'bash' ? 'bash' : 'chat'
  tagBtn.className = `tag-btn ${langTag}`
}

function cycleTag() {
  langTag = langTag === 'py' ? 'bash' : langTag === 'bash' ? 'off' : 'py'
  localStorage.setItem('agenticterminal_lang_tag', langTag)
  updateTagBtn()
}

tagBtn.addEventListener('click', cycleTag)

function estimateTokens(text) {
  // Rough estimate: ~4 characters per token (used for code output, which the
  // model API does not report usage for).
  return Math.max(1, Math.ceil(text.length / 4))
}

function addMessage(sender, text, runnable = true, tag = '') {
  const div = document.createElement('div')
  div.className = `message ${sender}`
  if (sender === 'assistant' && window.marked) {
    div.innerHTML = marked.parse(text)
    // If the reply contains code: auto-run in "Run" mode, otherwise offer a
    // "Run code" button.
    const codeBlock = div.querySelector('pre code')
    if (runnable && codeBlock) {
      if (runMode === 'auto') {
        executeCode(codeBlock.textContent)
      } else {
        const btn = document.createElement('button')
        btn.className = 'run-btn'
        btn.textContent = 'Run code'
        btn.addEventListener('click', () => openRunModal(codeBlock.textContent))
        div.appendChild(btn)
      }
    }
  } else {
    div.textContent = text
  }
  if (tag) {
    const badge = document.createElement('span')
    badge.className = 'msg-tag'
    badge.textContent = tag
    div.appendChild(badge)
  }
  history.appendChild(div)
  history.scrollTop = history.scrollHeight
}

// --- Run-code confirmation (UI preview, no execution) ---
const runModal = document.getElementById('run-modal')
const runCode = document.getElementById('run-code')
const runConfirm = document.getElementById('run-confirm')
const runCancel = document.getElementById('run-cancel')
function openRunModal(code) {
  runCode.value = code
  runModal.classList.remove('hidden')
}

function closeRunModal() {
  runModal.classList.add('hidden')
}

async function executeCode(code) {
  if (!window.api) return
  if (!activeSession) {
    addMessage(
      'system',
      'No tmux session targeted. Use /tmux new <name> or /tmux select <name> first.'
    )
    return
  }
  addMessage('system', `Running in session "${activeSession}"...`)
  const result = await window.api.tmux(
    'run',
    activeSession,
    code,
    lastCodeType === 'bash' ? 1 : 2
  )
  if (result.ok) {
    const out = result.output.trim()
    conversation.push({
      role: 'assistant',
      content: out
        ? `[Code output from session "${activeSession}"]\n${out}`
        : `[Code executed in session "${activeSession}" with no output]`,
    })
    saveConversation()
    if (out) {
      addMessage('tokens', `Code output — ~${estimateTokens(out)} tokens`)
    }
  } else {
    addMessage('system', `Error running code:\n${result.error}`)
    conversation.push({
      role: 'assistant',
      content: `[Code execution error]\n${result.error}`,
    })
    saveConversation()
  }
}

runConfirm.addEventListener('click', () => {
  const code = runCode.value
  closeRunModal()
  executeCode(code)
})
runCancel.addEventListener('click', closeRunModal)

const HELP_TEXT = `Available commands:
/run_bash <prompt>  Ask the model to reply with a single Bash command block.
/tmux new <name>    Create a new tmux session and target it.
/tmux list          List available tmux sessions.
/tmux kill <name>   Kill a tmux session.
/tmux select <name> Target a tmux session for running code.
/help               Show this help.`

// --- Command autocomplete ---
const autocomplete = document.getElementById('autocomplete')
const COMMANDS = [
  { cmd: '/help', desc: 'Show available commands' },
  { cmd: '/run_bash ', desc: 'Generate a single Bash command block' },
  { cmd: '/tmux new ', desc: 'Create a new tmux session' },
  { cmd: '/tmux list', desc: 'List tmux sessions' },
  { cmd: '/tmux kill ', desc: 'Kill a tmux session' },
  { cmd: '/tmux select ', desc: 'Target a tmux session' },
]

function updateAutocomplete() {
  const val = input.value
  if (!val.startsWith('/')) {
    hideAutocomplete()
    return
  }
  const matches = COMMANDS.filter((c) => c.cmd.startsWith(val))
  if (matches.length === 0) {
    hideAutocomplete()
    return
  }
  autocomplete.innerHTML = ''
  matches.forEach(({ cmd, desc }) => {
    const item = document.createElement('div')
    item.className = 'autocomplete-item'
    const label = document.createElement('span')
    label.textContent = cmd
    item.appendChild(label)
    const hint = document.createElement('span')
    hint.className = 'desc'
    hint.textContent = desc
    item.appendChild(hint)
    item.addEventListener('click', () => {
      input.value = cmd
      input.focus()
      hideAutocomplete()
    })
    autocomplete.appendChild(item)
  })
  autocomplete.classList.remove('hidden')
}

function hideAutocomplete() {
  autocomplete.classList.add('hidden')
  autocomplete.innerHTML = ''
}

input.addEventListener('input', updateAutocomplete)
input.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideAutocomplete()
})
input.addEventListener('blur', () => setTimeout(hideAutocomplete, 150))

async function handleSend() {
  const text = input.value.trim()
  hideAutocomplete()
  if (!text) return

  // /help: show predefined help without calling the model.
  if (text.startsWith('/help')) {
    addMessage('user', text, true, currentAgent())
    addMessage('system', HELP_TEXT)
    input.value = ''
    return
  }

  // /run_bash <prompt>: ask the model for exactly one Bash command block.
  if (text.startsWith('/run_bash')) {
    const prompt = text.slice(9).trim()
    if (!prompt) {
      addMessage('system', 'Usage: /run_bash <prompt>')
      return
    }
    lastCodeType = 'bash'
    addMessage('user', text, true, 'bash')
    input.value = ''
    const instruction =
      'Reply with only a single Bash fenced code block containing the commands. ' +
      'Do not include any explanation, markdown headings, or surrounding text.'
    await sendToModel(`${instruction}\n\n${prompt}`, 'bash')
    return
  }

  // /tmux ...: manage the targeted tmux session.
  if (text.startsWith('/tmux')) {
    addMessage('user', text, true, currentAgent())
    input.value = ''
    await handleTmuxCommand(text.slice(5).trim())
    return
  }

  // Unknown command starting with "/": point to /help.
  if (text.startsWith('/')) {
    addMessage('user', text, true, currentAgent())
    addMessage('system', `Unknown command. ${HELP_TEXT}`)
    input.value = ''
    return
  }

  addMessage('user', text, true, currentAgent())
  input.value = ''
  let message
  const agent = currentAgent()
  if (langTag === 'py') {
    lastCodeType = 'py'
    message =
      'Reply with only a single Python fenced code block containing the code. ' +
      'Do not include any explanation, markdown headings, or surrounding text.\n\n' +
      text
  } else if (langTag === 'bash') {
    lastCodeType = 'bash'
    message =
      'Reply with only a single Bash fenced code block containing the commands. ' +
      'Do not include any explanation, markdown headings, or surrounding text.\n\n' +
      text
  } else {
    message = `${text}\n\nAnswer in one line.`
  }
  await sendToModel(message, agent)
}

function currentAgent() {
  return langTag === 'off' ? 'chat' : langTag
}

async function sendToModel(message, agent) {
  if (!window.api) return
  conversation.push({ role: 'user', content: message })
  saveConversation()
  setBusy(true)
  const result = await window.api.sendMessage(conversation)
  setBusy(false)
  if (result.reply) {
    conversation.push({ role: 'assistant', content: result.reply })
    saveConversation()
    addMessage('assistant', result.reply, true, agent)
    if (result.usage) {
      addMessage(
        'tokens',
        `Tokens — ${result.usage.total} total (${result.usage.prompt} in, ${result.usage.completion} out)`
      )
    }
  } else {
    addMessage('system', `Error: ${result.error}`)
  }
}

// Conversation history persisted locally and sent to the provider each call.
let conversation = []
const CONVERSATION_KEY = 'agenticterminal_conversation'
function saveConversation() {
  localStorage.setItem(CONVERSATION_KEY, JSON.stringify(conversation))
}
function loadConversation() {
  try {
    conversation = JSON.parse(localStorage.getItem(CONVERSATION_KEY)) || []
  } catch {
    conversation = []
  }
}
function clearConversation() {
  conversation = []
  saveConversation()
}

async function handleTmuxCommand(args) {
  if (!window.api) return
  const [action, name] = args.split(/\s+/)
  switch (action) {
    case 'new':
      if (!name) {
        addMessage('system', 'Usage: /tmux new <name>')
        return
      }
      {
        const result = await window.api.tmux('new', name)
        if (result.ok) {
          activeSession = name
          updateSessionLabel()
          addMessage('system', `Created and targeted tmux session "${name}".`)
          termAttach()
        } else {
          addMessage('system', `Error creating session: ${result.error}`)
        }
      }
      break
    case 'list':
      {
        const result = await window.api.tmux('list')
        if (result.ok) {
          addMessage(
            'system',
            result.sessions.length
              ? `Sessions:\n${result.sessions.join('\n')}`
              : 'No tmux sessions.'
          )
        } else {
          addMessage('system', `Error listing sessions: ${result.error}`)
        }
      }
      break
    case 'kill':
      if (!name) {
        addMessage('system', 'Usage: /tmux kill <name>')
        return
      }
      {
        const result = await window.api.tmux('kill', name)
        if (result.ok) {
          if (activeSession === name) {
            activeSession = ''
            updateSessionLabel()
            termAttach()
          }
          addMessage('system', `Killed tmux session "${name}".`)
        } else {
          addMessage('system', `Error killing session: ${result.error}`)
        }
      }
      break
    case 'select':
      if (!name) {
        addMessage('system', 'Usage: /tmux select <name>')
        return
      }
      {
        const listResult = await window.api.tmux('list')
        if (listResult.ok && listResult.sessions.includes(name)) {
          activeSession = name
          updateSessionLabel()
          addMessage('system', `Targeting tmux session "${name}".`)
          termAttach()
        } else {
          addMessage('system', `Session "${name}" does not exist.`)
        }
      }
      break
    default:
      addMessage('system', 'Usage: /tmux new|list|kill|select')
  }
}

function setBusy(busy) {
  sendBtn.disabled = busy
  sendBtn.textContent = busy ? '...' : 'Send'
  input.disabled = busy
}

sendBtn.addEventListener('click', handleSend)
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleSend()
  if (e.key === 'Tab') {
    e.preventDefault()
    cycleTag()
  }
})

updateSessionLabel()
updateModeBtn()
updateTagBtn()
loadConversation()
loadConfig()

// --- Embedded terminal (tmux pane viewer/controller) ---
const terminal = document.getElementById('terminal')
const termOutput = document.getElementById('term-output')
const termSession = document.getElementById('term-session')
const termToggle = document.getElementById('term-toggle')
const termClear = document.getElementById('term-clear')
const termClose = document.getElementById('term-close')

let termVisible = localStorage.getItem('agenticterminal_terminal') !== '0'
let termTimer = null
let lastPane = ''

const TERM_SPECIAL_KEYS = {
  Enter: 'Enter',
  Backspace: 'BSpace',
  Tab: 'Tab',
  Escape: 'Escape',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
  Delete: 'DC',
}

function setTermVisible(visible) {
  termVisible = visible
  localStorage.setItem('agenticterminal_terminal', visible ? '1' : '0')
  terminal.classList.toggle('hidden', !visible)
  termToggle.classList.toggle('active', visible)
  if (visible) termAttach()
  else stopTermPoll()
}

async function termAttach() {
  termSession.textContent = activeSession ? `Session: ${activeSession}` : 'No session'
  lastPane = ''
  if (!termVisible || !activeSession || !window.api) return
  const cols = Math.max(20, Math.floor(termOutput.clientWidth / 7.4))
  const rows = Math.max(5, Math.floor(termOutput.clientHeight / 18))
  await window.api.tmux('resize', activeSession, cols, rows)
  startTermPoll()
  termOutput.focus()
}

function startTermPoll() {
  if (termTimer) return
  termTimer = setInterval(termPoll, 50)
  termPoll()
}

function stopTermPoll() {
  if (termTimer) {
    clearInterval(termTimer)
    termTimer = null
  }
}

async function termPoll() {
  if (!termVisible || !activeSession || !window.api) return
  const result = await window.api.tmux('capture', activeSession)
  if (!result.ok) {
    termSession.textContent = 'disconnected'
    return
  }
  const pane = result.output.replace(/\n+$/, '')
  if (pane !== lastPane) {
    lastPane = pane
    termOutput.textContent = pane
    termOutput.scrollTop = termOutput.scrollHeight
  }
}

termToggle.addEventListener('click', () => setTermVisible(!termVisible))
termClose.addEventListener('click', () => setTermVisible(false))
termClear.addEventListener('click', () => {
  if (activeSession) window.api.tmux('clear', activeSession)
})

termOutput.addEventListener('keydown', (e) => {
  if (!activeSession) return
  e.preventDefault()
  if (e.ctrlKey || e.metaKey) {
    if (e.key.length === 1) {
      const key = `C-${e.key.toLowerCase()}`
      // C-l clears the screen AND the scrollback so the panel empties.
      if (key === 'C-l') {
        window.api.tmux('clear', activeSession)
      } else {
        window.api.tmux('sendkey', activeSession, key)
      }
    }
    return
  }
  if (e.altKey) return
  const special = TERM_SPECIAL_KEYS[e.key]
  if (special) {
    window.api.tmux('sendkey', activeSession, special)
    return
  }
  if (e.key.length === 1) {
    window.api.tmux('type', activeSession, e.key)
  }
})

termOutput.addEventListener('paste', (e) => {
  if (!activeSession) return
  e.preventDefault()
  const text = (e.clipboardData || window.clipboardData).getData('text')
  if (text) window.api.tmux('type', activeSession, text)
})

// Global Ctrl+L clears the terminal screen, from anywhere in the app.
// (The terminal's own keydown handler already clears when it is focused,
// so skip when the event originates there to avoid sending it twice.)
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'l' && activeSession && e.target !== termOutput) {
    e.preventDefault()
    window.api.tmux('clear', activeSession)
  }
})

let termResizeTimer = null
window.addEventListener('resize', () => {
  if (termResizeTimer) return
  termResizeTimer = setTimeout(() => {
    termResizeTimer = null
    if (termVisible && activeSession) termAttach()
  }, 200)
})

setTermVisible(termVisible)
