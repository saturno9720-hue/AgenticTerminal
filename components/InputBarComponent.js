class InputBarComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <footer class="input-row">
        <div id="autocomplete" class="autocomplete hidden"></div>
        <button id="tag-btn" class="tag-btn" title="Code language tag">chat</button>
        <button id="mode-btn" class="mode-btn ask" title="Toggle code run mode">Ask</button>
        <input id="input" type="text" placeholder="Type your message here..." autocomplete="off" />
        <button id="send">Send</button>
      </footer>
    `
  }
}

customElements.define('input-bar', InputBarComponent)
