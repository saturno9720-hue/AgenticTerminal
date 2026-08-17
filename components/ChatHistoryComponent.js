class ChatHistoryComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <main id="history" class="history">
      </main>
    `
  }
}

customElements.define('chat-history', ChatHistoryComponent)
