# AI Tab Sorter (TidyTabs) - Agent Guidelines

This is a Firefox/Zen Browser extension that uses AI to automatically categorize and sort browser tabs.

## Build/Lint/Test Commands

**No automated build, linting, or testing is set up for this project.**

Development workflow:
```bash
# Load extension in Firefox
# Open about:debugging -> "Dieser Firefox" -> "Temporäres Add-on laden" -> select manifest.json

# Or use web-ext (Mozilla's official extension development tool)
npm install -g web-ext
web-ext run
```

## Project Structure

```
manifest.json         # Extension manifest (v2 for Firefox compatibility)
shared/api.js         # LLM API integration (OpenAI/compatible)
background/background.js  # Background script for keyboard shortcuts
popup/               # Extension popup UI
options/             # Settings page
icons/              # Extension icons
```

## Code Style Guidelines

### JavaScript/JavaScript

**Indentation**: 2 spaces
**Quotes**: Single quotes for strings
**Semicolons**: Generally omitted (except where required)

```javascript
// File header comment
/**
 * AI Tab Sorter - Component Name
 */

// Constants: UPPER_SNAKE_CASE
const SYSTEM_PROMPT = '...';
const RESPONSE_SCHEMA = {...};

// Functions: camelCase
async function sortTabs() {
    try {
        // code
    } catch (error) {
        console.error('Error:', error);
    }
}

// Variables: camelCase
const tabIdMap = new Map();
const sortableTabs = tabs.filter(...);
```

### Browser Extension APIs

Use `browser.*` namespace (not `chrome.*`) for Firefox compatibility:
```javascript
const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model']);
await browser.tabs.query({ currentWindow: true });
await browser.tabs.ungroup(tabIds);
```

### Error Handling

- Always use try/catch for async operations
- Log errors with `console.error('Context:', error)`
- Use empty catches for expected failures with comment: `try { ... } catch (e) { }`
- Show user-friendly error messages in UI via status elements

### Tab Grouping Logic

1. **Filter tabs**: Exclude pinned tabs, about: URLs, moz-extension: URLs
2. **Use tab IDs** (not indices) for stability during sorting
3. **Map relationships**: Use Map() for tab ID to index mappings
4. **Ungroup first**: Always ungroup all tabs before creating new groups
5. **Silent failures**: Wrap individual group operations in try/catch to avoid partial failures

### API Integration (shared/api.js)

- Default to OpenAI API: `https://api.openai.com/v1`
- Default model: `gpt-4o-mini`
- Use JSON Schema for structured output
- Clean URLs to hostname to save tokens
- Include openerTabId context for better clustering
- Respect existing group names

### UI/UX Conventions

- German language for UI strings
- Dark theme (#1c1c1c background, #e0e0e0 text)
- System fonts: `system-ui, -apple-system, sans-serif`
- Base font-size: 13px
- Compact UI with minimal padding
- Buttons use .secondary class for secondary actions
- Status messages: .loading, .success, .error classes
- Hidden elements: .hidden class (display: none)

### HTML Structure

- Semantic structure with container divs
- Use IDs for element selection
- Load scripts at bottom of body
- Link CSS in head
- German language: `<html lang="de">`

### CSS Conventions

- Global reset: `* { margin: 0; padding: 0; box-sizing: border-box; }`
- Dark colors: Backgrounds (#1c1c1c, #252525, #2a2a2a), Text (#e0e0e0, #aaa, #999)
- Interactive states: Hover (#444), Active (#555), Disabled (opacity: 0.5)
- Transitions: 0.15s for background
- Compact spacing: 8px gaps, 4px padding
- Border radius: 4px for buttons/cards

### Naming Conventions

- Files: lowercase with dots (popup.js, background.js)
- Functions: camelCase (sortTabs, ungroupAllTabs)
- Variables: camelCase (tabIdMap, sortableTabs)
- Constants: UPPER_SNAKE_CASE (SYSTEM_PROMPT, RESPONSE_SCHEMA)
- DOM elements: camelCase with ID reference (sortBtn, statusEl, resultEl)
- CSS classes: lowercase with hyphens (.status.loading, .group-name)

### Comments

- File headers: `/** * filename - description */`
- Inline comments: `// Comment` on separate line before code
- Keep comments concise and relevant
- Use English for technical code comments, German for UI-facing strings

### Async Patterns

- Prefer async/await over .then() chains
- Use try/finally for cleanup
- Parallelize independent operations where possible:
```javascript
const [settings, commands] = await Promise.all([
    browser.storage.local.get([...]),
    browser.commands.getAll()
]);
```

### Data Structures

- Use Map() for key-value lookups (tabIdMap, groupMap)
- Use filter() + map() for data transformation
- Use Array.from() or spread for array conversions
- Prefer array methods over for loops when possible

### Storage Keys

- Store in browser.storage.local
- Keys: apiKey, apiUrl, model
- Always trim() values before storing
- Provide defaults: `apiUrl || 'https://api.openai.com/v1'`
