# AI Tab Sorter 🧠✨

Eine Firefox/Zen Browser Erweiterung, die deine Tabs automatisch mit AI kategorisiert und sortiert – wie bei Arc Browser.

## Features

- **🤖 AI-gestützte Sortierung**: Tabs werden intelligent nach Themen gruppiert (z.B. "Arbeit", "Social Media", "Shopping")
- **⚡ Schnelle Sortierung**: Mit `⌘⇧G` (Mac) oder `Ctrl+Shift+G` (Windows/Linux) sofort sortieren
- **🔧 Flexible API**: Funktioniert mit OpenAI, lokalen LLMs (Ollama, LM Studio), oder anderen kompatiblen APIs
- **🎨 Modernes UI**: Dunkles Theme mit eleganten Animationen
- **🔒 Privat**: API-Key wird lokal gespeichert, keine Daten werden an Dritte gesendet

## Installation

### Temporär (zum Testen)

1. Öffne Zen Browser / Firefox
2. Gehe zu `about:debugging`
3. Klicke auf "Dieser Firefox"
4. Klicke auf "Temporäres Add-on laden..."
5. Wähle die `manifest.json` Datei aus diesem Ordner

### Permanent

1. Erstelle eine signierte Extension über [addons.mozilla.org](https://addons.mozilla.org)
2. Oder aktiviere `xpinstall.signatures.required = false` in `about:config` (nur für Entwicklung!)

## Konfiguration

1. Klicke auf das Extension-Icon in der Toolbar
2. Klicke auf das Zahnrad-Icon (oder gehe zu Extension-Einstellungen)
3. Gib deinen API-Key ein:
   - **OpenAI**: [API Key erstellen](https://platform.openai.com/api-keys)
   - **Lokales LLM**: Trage die URL deines lokalen Servers ein (z.B. `http://localhost:11434/v1` für Ollama)

### Unterstützte Modelle

| Modell | Anbieter | Beschreibung |
|--------|----------|--------------|
| `gpt-4o-mini` | OpenAI | Schnell & günstig (empfohlen) |
| `gpt-4o` | OpenAI | Beste Qualität |
| `llama3` | Ollama | Lokal, kostenlos |
| `mistral` | Ollama | Lokal, schnell |

## Tastaturkürzel

| Kürzel | Aktion |
|--------|--------|
| `⌘⇧S` / `Ctrl+Shift+S` | Popup öffnen |
| `⌘⇧G` / `Ctrl+Shift+G` | Tabs sofort sortieren |

## Technische Details

- **Manifest Version**: 2 (für beste Firefox/Zen Kompatibilität)
- **Permissions**: `tabs` (zum Lesen/Sortieren), `storage` (für Einstellungen)
- **Structured Output**: Nutzt JSON Schema für robuste LLM-Antworten

## Projektstruktur

```
ai-sort/
├── manifest.json         # Extension Manifest
├── popup/
│   ├── popup.html        # Hauptpopup UI
│   ├── popup.css         # Styling
│   └── popup.js          # Sortierlogik
├── background/
│   └── background.js     # Keyboard Shortcuts
├── options/
│   ├── options.html      # Einstellungsseite
│   └── options.js        # Settings-Logik
├── icons/
│   ├── icon-48.png
│   └── icon-128.png
└── README.md
```

## Entwicklung

```bash
# Extension in Firefox laden
cd ai-sort
# Dann: about:debugging -> Dieser Firefox -> Temporäres Add-on laden -> manifest.json

# Oder mit web-ext (Mozilla Tool)
npm install -g web-ext
web-ext run
```

## Lizenz

MIT License
