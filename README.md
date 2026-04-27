# TidyTabs 🧠✨

TidyTabs is a Firefox/Chrome extension that uses AI to automatically categorize and organize your browser tabs — inspired by the Arc Browser tab experience.

## Features

- **🤖 AI-powered organization**: Groups tabs by topic, context, and browsing intent
- **⚡ Fast sorting**: Sort the current window instantly with `⌘⇧G` (Mac) or `Ctrl+Shift+G` (Windows/Linux)
- **🔧 Flexible API support**: Works with OpenAI, local LLMs such as Ollama or LM Studio, and other compatible APIs
- **🎨 Clean dark UI**: Compact interface designed for fast daily use
- **🔒 Private by default**: Your API key is stored locally and not sent anywhere except your configured model API

## Installation

### Temporary install for testing

1. Run `npm run build`
2. Open Firefox and go to `about:debugging`
3. Open **This Firefox** → **Load Temporary Add-on...**
4. Select `dist/firefox/manifest.json`

### Chrome development install

1. Run `npm run build`
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select `dist/chrome`

### Permanent install

1. Publish or sign the Firefox extension via [addons.mozilla.org](https://addons.mozilla.org)
2. For local-only development, you can disable signing with `xpinstall.signatures.required = false` in `about:config`

## Configuration

1. Click the extension icon in your toolbar
2. Open **Settings**
3. Enter your API key and model settings
   - **OpenAI**: Create an API key at [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
   - **Local LLM**: Enter your local server URL, for example `http://localhost:11434/v1` for Ollama

### Supported models

| Model | Provider | Notes |
|------|----------|-------|
| `gpt-4o-mini` | OpenAI | Fast and cost-effective recommended default |
| `gpt-4o` | OpenAI | Higher quality |
| `llama3` | Ollama | Local and free |
| `mistral` | Ollama | Local and fast |

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `⌘⇧S` / `Ctrl+Shift+S` | Open popup |
| `⌘⇧G` / `Ctrl+Shift+G` | Sort tabs immediately |

## Technical details

- **Manifest version**: 3
- **Permissions**: `tabs`, `tabGroups`, `storage`, `notifications`
- **Structured output**: Uses JSON Schema for reliable LLM responses
- **Cross-browser**: Separate Firefox and Chrome manifests with shared application code

## Project structure

```text
tidytabs/
├── package.json          # Build scripts
├── firefox/
│   └── manifest.json     # Firefox MV3 manifest
├── chrome/
│   └── manifest.json     # Chrome MV3 manifest
├── popup/
│   ├── popup.html        # Popup UI
│   ├── popup.css         # Popup styling
│   └── popup.js          # Manual sorting flow
├── background/
│   └── background.js     # Background automation and shortcuts
├── options/
│   ├── options.html      # Settings page
│   └── options.js        # Settings logic
├── icons/
│   ├── icon-48.png
│   └── icon-128.png
├── shared/
│   ├── api.js            # LLM API integration
│   ├── browser.js        # browser/chrome shim
│   └── tab-utils.js      # URL filtering
└── README.md
```

## Development

```bash
# Build both browser bundles
npm run build

# Build Firefox only
npm run build:firefox

# Build Chrome only
npm run build:chrome
```

## License

MIT License
