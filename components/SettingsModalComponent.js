class SettingsModalComponent extends HTMLElement {
  constructor() {
    super()
  }

  connectedCallback() {
    this.innerHTML = `
      <div class="modal-overlay">
        <div class="modal">
          <h2>Settings</h2>
          <label>
            Active profile
            <select id="cfg-profiles"></select>
          </label>
          <div class="profile-actions">
            <button id="cfg-new" class="secondary">New</button>
            <button id="cfg-delete" class="secondary">Delete</button>
          </div>
          <label>
            Name
            <input id="cfg-name" type="text" autocomplete="off" />
          </label>
          <label>
            Client
            <select id="cfg-client">
              <option value="ollama">ollama</option>
              <option value="lmstudio">lmstudio</option>
            </select>
          </label>
          <label>
            URL
            <input id="cfg-url" type="text" autocomplete="off" />
          </label>
          <label>
            Model
            <input id="cfg-model" type="text" autocomplete="off" />
          </label>
          <label>
            API key
            <input id="cfg-api-key" type="password" autocomplete="off" />
          </label>
          <div class="modal-actions">
            <button id="cfg-cancel" class="secondary">Cancel</button>
            <button id="cfg-save">Save</button>
          </div>
        </div>
      </div>
    `
  }
}

customElements.define('settings-modal', SettingsModalComponent)
