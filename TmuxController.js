class TmuxController {
  constructor() {
    this.execFileAsync = require('util').promisify(require('child_process').execFile)
    this.spawn = require('child_process').spawn
  }

  async tmux(args) {
    return this.execFileAsync('tmux', args, { timeout: 10000 }).catch((err) => {
      throw new Error((err.stderr || err.message || '').trim() || 'tmux error')
    })
  }

  async newSession(name) {
    await this.tmux(['new-session', '-d', '-s', name])
    return { ok: true }
  }

  async listSessions() {
    try {
      const { stdout } = await this.tmux(['list-sessions', '-F', '#{session_name}'])
      return { ok: true, sessions: stdout.split('\n').map((s) => s.trim()).filter(Boolean) }
    } catch {
      return { ok: true, sessions: [] }
    }
  }

  async killSession(name) {
    await this.tmux(['kill-session', '-t', name])
    return { ok: true }
  }

  loadBuffer(input) {
    return new Promise((resolve, reject) => {
      const child = this.spawn('tmux', ['load-buffer', '-'])
      child.stdin.write(input)
      child.stdin.end()
      child.on('error', reject)
      child.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`tmux load-buffer failed (code ${code})`))
      })
    })
  }

  async run(name, code, enters) {
    await this.tmux(['send-keys', '-t', name, '-l', 'clear'])
    await this.tmux(['send-keys', '-t', name, 'Enter'])
    await this.loadBuffer(code)
    await this.tmux(['paste-buffer', '-t', name, '-p'])
    const count = enters || 2
    for (let i = 0; i < count; i++) {
      await this.tmux(['send-keys', '-t', name, 'Enter'])
    }
    await new Promise((r) => setTimeout(r, 1500))
    let output = ''
    try {
      const { stdout } = await this.tmux(['capture-pane', '-t', name, '-p'])
      output = stdout.trim().split('\n').slice(-50).join('\n')
    } catch {}
    return { ok: true, output }
  }

  async capture(name) {
    const { stdout } = await this.tmux(['capture-pane', '-t', name, '-p', '-S', '-'])
    return { ok: true, output: stdout }
  }

  async type(name, text) {
    await this.tmux(['send-keys', '-t', name, '-l', text])
    return { ok: true }
  }

  async sendKey(name, key) {
    await this.tmux(['send-keys', '-t', name, key])
    return { ok: true }
  }

  async resize(name, cols, rows) {
    await this.tmux(['resize-window', '-t', name, '-x', String(cols), '-y', String(rows)])
    return { ok: true }
  }

  async clear(name) {
    await this.tmux(['send-keys', '-t', name, 'C-l'])
    try {
      await this.tmux(['clear-history', '-t', name])
    } catch {}
    return { ok: true }
  }

  async handle(action, ...args) {
    try {
      switch (action) {
        case 'new':
          return await this.newSession(args[0])
        case 'list':
          return await this.listSessions()
        case 'kill':
          return await this.killSession(args[0])
        case 'run':
          return await this.run(args[0], args[1], args[2])
        case 'capture':
          return await this.capture(args[0])
        case 'type':
          return await this.type(args[0], args[1])
        case 'sendkey':
          return await this.sendKey(args[0], args[1])
        case 'resize':
          return await this.resize(args[0], args[1], args[2])
        case 'clear':
          return await this.clear(args[0])
        default:
          return { ok: false, error: `Unknown tmux action: ${action}` }
      }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }
}

module.exports = TmuxController
