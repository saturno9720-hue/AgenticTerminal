class TerminalPanelComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <section class="terminal">
        <div class="term-bar">
          <span class="term-title">Terminal</span>
          <span id="term-session" class="term-session">No session</span>
          <button id="term-clear" class="term-btn">Clear</button>
          <button id="term-close" class="term-btn">Hide</button>
        </div>
        <pre id="term-output" class="term-output" tabindex="0"></pre>
      </section>
    `
  }
}

customElements.define('terminal-panel', TerminalPanelComponent)
