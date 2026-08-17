class RunModalComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <div class="modal-overlay">
        <div class="modal">
          <h2>Run this code?</h2>
          <p class="modal-hint">This will execute the code below on your machine using python3.</p>
          <textarea id="run-code" class="run-code" spellcheck="false"></textarea>
          <div class="modal-actions">
            <button id="run-cancel" class="secondary">Cancel</button>
            <button id="run-confirm">Run</button>
          </div>
        </div>
      </div>
    `
  }
}

customElements.define('run-modal', RunModalComponent)
