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

// --- Header elements ---
const settingsBtn = document.getElementById('settings-btn')
const clearBtn = document.getElementById('clear-btn')
const termToggle = document.getElementById('term-toggle')
const sessionLabel = document.getElementById('session-label')
const profileLabel = document.getElementById('profile-label')

// --- Chat history ---
const history = document.getElementById('history')

// --- Input bar elements ---
const input = document.getElementById('input')
const sendBtn = document.getElementById('send')
const modeBtn = document.getElementById('mode-btn')
const tagBtn = document.getElementById('tag-btn')
const autocomplete = document.getElementById('autocomplete')

// --- Settings modal elements ---
const modal = document.getElementById('settings-modal') || document.querySelector('settings-modal')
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

// --- Run modal elements ---
const runModal = document.getElementById('run-modal') || document.querySelector('run-modal')
const runCode = document.getElementById('run-code')
const runConfirm = document.getElementById('run-confirm')
const runCancel = document.getElementById('run-cancel')

// --- Terminal panel elements ---
const terminalHost = document.getElementById('terminal') || document.querySelector('terminal-panel')
const terminal = terminalHost
const termOutput = document.getElementById('term-output')
const termSession = document.getElementById('term-session')
const termClear = document.getElementById('term-clear')
const termClose = document.getElementById('term-close')
const resizeHandle = document.getElementById('resize-handle')

// --- State ---
let activeSession = localStorage.getItem('agenticterminal_session') || ''
let lastCodeType = 'py'
let config = null
let activeProfile = null
let conversation = []
let runMode = localStorage.getItem('agenticterminal_run_mode') || 'ask'
let langTag = localStorage.getItem('agenticterminal_lang_tag') || 'off'
let termVisible = localStorage.getItem('agenticterminal_terminal') !== '0'
let termTimer = null
let lastPane = ''
const CONVERSATION_KEY = 'agenticterminal_conversation'

// --- Session label ---
function updateSessionLabel() {
  if (!sessionLabel) return
  sessionLabel.textContent = activeSession ? `Session: ${activeSession}` : 'No session'
  if (activeSession) {
    localStorage.setItem('agenticterminal_session', activeSession)
  } else {
    localStorage.removeItem('agenticterminal_session')
  }
}

// --- Profile label ---
function updateProfileLabel() {
  if (!profileLabel) return
  profileLabel.textContent = activeProfile ? `Profile: ${activeProfile.name}` : 'No profile'
}

// --- Markdown rendering ---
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

// --- Config ---
async function loadConfig() {
  if (!window.api) return
  config = await window.api.loadConfig()
  activeProfile = null
  populateProfiles()
  selectProfile(config.active)
  updateProfileLabel()
}

function populateProfiles() {
  if (!cfgProfiles) return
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
  if (cfgProfiles) cfgProfiles.value = activeProfile ? activeProfile.name : ''
  fillSettingsForm()
}

function fillSettingsForm() {
  if (!activeProfile) return
  if (cfgName) cfgName.value = activeProfile.name || ''
  if (cfgClient) cfgClient.value = activeProfile.client || 'ollama'
  if (cfgUrl) cfgUrl.value = activeProfile.url || ''
  if (cfgModel) cfgModel.value = activeProfile.model || ''
  if (cfgApiKey) cfgApiKey.value = activeProfile.api_key || ''
}

function openSettings() {
  fillSettingsForm()
  if (modal) modal.classList.remove('hidden')
}

function closeSettings() {
  if (modal) modal.classList.add('hidden')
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

// --- Conversation ---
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

// --- Messages ---
function estimateTokens(text) {
  return Math.max(1, Math.ceil(text.length / 4))
}

function addMessage(sender, text, runnable = true, tag = '') {
  const div = document.createElement('div')
  div.className = `message ${sender}`
  if (sender === 'assistant' && window.marked) {
    div.innerHTML = marked.parse(text)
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
  if (history) {
    history.appendChild(div)
    history.scrollTop = history.scrollHeight
  }
}

// --- Mode toggle ---
function updateModeBtn() {
  if (!modeBtn) return
  modeBtn.textContent = runMode === 'auto' ? 'Run' : 'Ask'
  modeBtn.classList.toggle('run', runMode === 'auto')
  modeBtn.classList.toggle('ask', runMode !== 'auto')
}

// --- Tag toggle ---
function updateTagBtn() {
  if (!tagBtn) return
  tagBtn.textContent = langTag === 'py' ? 'python' : langTag === 'bash' ? 'bash' : 'chat'
  tagBtn.className = `tag-btn ${langTag}`
}

function cycleTag() {
  langTag = langTag === 'py' ? 'bash' : langTag === 'bash' ? 'off' : 'py'
  localStorage.setItem('agenticterminal_lang_tag', langTag)
  updateTagBtn()
}

function currentAgent() {
  return langTag === 'off' ? 'chat' : langTag
}

// --- Run modal ---
function openRunModal(code) {
  if (runCode) runCode.value = code
  if (runModal) runModal.classList.remove('hidden')
}

function closeRunModal() {
  if (runModal) runModal.classList.add('hidden')
}

async function executeCode(code) {
  if (!window.api) return
  if (!activeSession) {
    addMessage('system', 'No tmux session targeted. Use /tmux new <name> or /tmux select <name> first.')
    return
  }
  addMessage('system', `Running in session "${activeSession}"...`)
  const result = await window.api.tmux('run', activeSession, code, lastCodeType === 'bash' ? 1 : 2)
  if (result.ok) {
    const out = result.output.trim()
    conversation.push({
      role: 'assistant',
      content: out
        ? `[Code output from session "${activeSession}"]\n${out}`
        : `[Code executed in session "${activeSession}" with no output]`,
    })
    saveConversation()
    if (out) addMessage('tokens', `Code output — ~${estimateTokens(out)} tokens`)
  } else {
    addMessage('system', `Error running code:\n${result.error}`)
    conversation.push({ role: 'assistant', content: `[Code execution error]\n${result.error}` })
    saveConversation()
  }
}

// --- Send ---
const HELP_TEXT = `Available commands:
/run_bash <prompt>  Ask the model to reply with a single Bash command block.
/tmux new <name>    Create a new tmux session and target it.
/tmux list          List available tmux sessions.
/tmux kill <name>   Kill a tmux session.
/tmux select <name> Target a tmux session for running code.
/help               Show this help.`

const COMMANDS = [
  { cmd: '/help', desc: 'Show available commands' },
  { cmd: '/run_bash ', desc: 'Generate a single Bash command block' },
  { cmd: '/tmux new ', desc: 'Create a new tmux session' },
  { cmd: '/tmux list', desc: 'List tmux sessions' },
  { cmd: '/tmux kill ', desc: 'Kill a tmux session' },
  { cmd: '/tmux select ', desc: 'Target a tmux session' },
]

function updateAutocomplete() {
  if (!autocomplete || !input) return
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
  if (!autocomplete) return
  autocomplete.classList.add('hidden')
  autocomplete.innerHTML = ''
}

async function handleSend() {
  const text = input.value.trim()
  hideAutocomplete()
  if (!text) return

  if (text.startsWith('/help')) {
    addMessage('user', text, true, currentAgent())
    addMessage('system', HELP_TEXT)
    input.value = ''
    return
  }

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

  if (text.startsWith('/tmux')) {
    addMessage('user', text, true, currentAgent())
    input.value = ''
    await handleTmuxCommand(text.slice(5).trim())
    return
  }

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

// --- Tmux commands ---
async function handleTmuxCommand(args) {
  if (!window.api) return
  const [action, name] = args.split(/\s+/)
  switch (action) {
    case 'new':
      if (!name) { addMessage('system', 'Usage: /tmux new <name>'); return }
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
          addMessage('system', result.sessions.length ? `Sessions:\n${result.sessions.join('\n')}` : 'No tmux sessions.')
        } else {
          addMessage('system', `Error listing sessions: ${result.error}`)
        }
      }
      break
    case 'kill':
      if (!name) { addMessage('system', 'Usage: /tmux kill <name>'); return }
      {
        const result = await window.api.tmux('kill', name)
        if (result.ok) {
          if (activeSession === name) { activeSession = ''; updateSessionLabel(); termAttach() }
          addMessage('system', `Killed tmux session "${name}".`)
        } else {
          addMessage('system', `Error killing session: ${result.error}`)
        }
      }
      break
    case 'select':
      if (!name) { addMessage('system', 'Usage: /tmux select <name>'); return }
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
  if (sendBtn) { sendBtn.disabled = busy; sendBtn.textContent = busy ? '...' : 'Send' }
  if (input) input.disabled = busy
}

// --- Terminal ---
const TERM_SPECIAL_KEYS = {
  Enter: 'Enter', Backspace: 'BSpace', Tab: 'Tab', Escape: 'Escape',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  Insert: 'Insert', Delete: 'DC',
}

function setTermVisible(visible) {
  termVisible = visible
  localStorage.setItem('agenticterminal_terminal', visible ? '1' : '0')
  if (terminal) {
    terminal.classList.toggle('hidden', !visible)
    if (visible && !terminal.style.height) {
      terminal.style.height = '220px'
    }
  }
  if (resizeHandle) resizeHandle.classList.toggle('hidden', !visible)
  if (termToggle) termToggle.classList.toggle('active', visible)
  if (visible) termAttach()
  else stopTermPoll()
}

async function termAttach() {
  if (termSession) termSession.textContent = activeSession ? `Session: ${activeSession}` : 'No session'
  lastPane = ''
  if (!termVisible || !activeSession || !window.api || !termOutput) return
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
  if (termTimer) { clearInterval(termTimer); termTimer = null }
}

async function termPoll() {
  if (!termVisible || !activeSession || !window.api) return
  const result = await window.api.tmux('capture', activeSession)
  if (!result.ok) {
    if (termSession) termSession.textContent = 'disconnected'
    return
  }
  const pane = result.output.replace(/\n+$/, '')
  if (pane !== lastPane) {
    lastPane = pane
    if (termOutput) {
      termOutput.textContent = pane
      termOutput.scrollTop = termOutput.scrollHeight
    }
  }
}

// --- Event listeners ---
if (settingsBtn) settingsBtn.addEventListener('click', openSettings)
if (cfgSave) cfgSave.addEventListener('click', saveSettings)
if (cfgCancel) cfgCancel.addEventListener('click', closeSettings)
if (cfgProfiles) cfgProfiles.addEventListener('change', () => selectProfile(cfgProfiles.value))
if (cfgNew) cfgNew.addEventListener('click', () => {
  const client = cfgClient.value || 'ollama'
  const base = client === 'lmstudio' ? 'lmstudio' : 'ollama'
  const name = `${base}-${config.profiles.length + 1}`
  config.profiles.push({ name, client, url: clientDefaultUrl(client), model: '', api_key: '' })
  config.active = name
  populateProfiles()
  selectProfile(name)
  cfgName.focus()
})
if (cfgDelete) cfgDelete.addEventListener('click', () => {
  if (config.profiles.length <= 1) { addMessage('system', 'Cannot delete the last profile.'); return }
  const name = cfgProfiles.value
  config.profiles = config.profiles.filter((p) => p.name !== name)
  if (config.active === name) config.active = config.profiles[0].name
  populateProfiles()
  selectProfile(config.active)
})
if (clearBtn) clearBtn.addEventListener('click', () => {
  if (history) history.innerHTML = ''
  clearConversation()
  addMessage('system', 'Session cleared.')
})
if (modeBtn) {
  modeBtn.addEventListener('click', () => {
    runMode = runMode === 'auto' ? 'ask' : 'auto'
    localStorage.setItem('agenticterminal_run_mode', runMode)
    updateModeBtn()
  })
}
if (tagBtn) tagBtn.addEventListener('click', cycleTag)
if (runConfirm) runConfirm.addEventListener('click', () => { const code = runCode.value; closeRunModal(); executeCode(code) })
if (runCancel) runCancel.addEventListener('click', closeRunModal)
if (termToggle) termToggle.addEventListener('click', () => setTermVisible(!termVisible))
if (termClose) termClose.addEventListener('click', () => setTermVisible(false))
if (termClear) termClear.addEventListener('click', () => { if (activeSession) window.api.tmux('clear', activeSession) })
if (input) {
  input.addEventListener('input', updateAutocomplete)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideAutocomplete()
    if (e.key === 'Enter') handleSend()
    if (e.key === 'Tab') { e.preventDefault(); cycleTag() }
  })
  input.addEventListener('blur', () => setTimeout(hideAutocomplete, 150))
}
if (sendBtn) sendBtn.addEventListener('click', handleSend)

// --- Terminal key/paste handling ---
if (termOutput) {
  termOutput.addEventListener('keydown', (e) => {
    if (!activeSession) return
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) {
      if (e.key.length === 1) {
        const key = `C-${e.key.toLowerCase()}`
        if (key === 'C-l') { window.api.tmux('clear', activeSession) }
        else { window.api.tmux('sendkey', activeSession, key) }
      }
      return
    }
    if (e.altKey) return
    const special = TERM_SPECIAL_KEYS[e.key]
    if (special) { window.api.tmux('sendkey', activeSession, special); return }
    if (e.key.length === 1) window.api.tmux('type', activeSession, e.key)
  })
  termOutput.addEventListener('paste', (e) => {
    if (!activeSession) return
    e.preventDefault()
    const text = (e.clipboardData || window.clipboardData).getData('text')
    if (text) window.api.tmux('type', activeSession, text)
  })
}

// Global Ctrl+L clears the terminal screen
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'l' && activeSession && e.target !== termOutput) {
    e.preventDefault()
    window.api.tmux('clear', activeSession)
  }
})

// Window resize handler
let termResizeTimer = null
window.addEventListener('resize', () => {
  if (termResizeTimer) return
  termResizeTimer = setTimeout(() => {
    termResizeTimer = null
    if (termVisible && activeSession) termAttach()
  }, 200)
})

// --- Resize handle drag logic ---
if (resizeHandle && terminal) {
  let dragging = false
  let startY = 0
  let startHeight = 0

  resizeHandle.addEventListener('mousedown', (e) => {
    e.preventDefault()
    dragging = true
    startY = e.clientY
    startHeight = terminal.getBoundingClientRect().height
    document.body.style.cursor = 'ns-resize'
    document.body.style.userSelect = 'none'
  })

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return
    const delta = startY - e.clientY
    const newHeight = Math.max(80, Math.min(window.innerHeight * 0.7, startHeight + delta))
    terminal.style.height = `${newHeight}px`
    terminal.style.flexShrink = '0'
  })

  document.addEventListener('mouseup', () => {
    if (!dragging) return
    dragging = false
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    requestAnimationFrame(() => {
      if (termVisible && activeSession) termAttach()
    })
  })
}

// --- Init ---
updateSessionLabel()
updateModeBtn()
updateTagBtn()
loadConversation()
loadConfig()
setTermVisible(termVisible)
