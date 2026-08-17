class ChatClient {
  constructor(configManager) {
    this.configManager = configManager
  }

  async chat(messages) {
    const profile = this.configManager.getActiveProfile()
    const url = (profile.url || '').trim()
    if (!url) return { error: 'No model URL configured. Open Settings and set a URL.' }
    if (!profile.model) {
      return { error: 'No model configured for the active profile. Open Settings and set a Model.' }
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return { error: 'Cannot send an empty message history to the model.' }
    }

    const isLmStudio = (profile.client || '').toLowerCase() === 'lmstudio'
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
}

module.exports = ChatClient
