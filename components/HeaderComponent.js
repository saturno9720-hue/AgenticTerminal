class HeaderComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <header class="titlebar">
        <span class="dot" style="background: #f38ba8"></span>
        <span class="dot" style="background: #f9e2af"></span>
        <span class="dot" style="background: #a6e3a1"></span>
        <h1>AgenticTerminal</h1>
        <span id="session-label" class="session-label">No session</span>
        <span id="profile-label" class="session-label">No profile</span>
        <button id="term-toggle" class="settings-btn">Terminal</button>
        <button id="clear-btn" class="settings-btn">Clear</button>
        <button id="settings-btn" class="settings-btn">Settings</button>
      </header>
    `
  }
}

customElements.define('header-component', HeaderComponent)
