/**
 * TidyTabs - Options Script
 */

import api from '../shared/browser.js'

const DEFAULT_SYSTEM_PROMPT = `You are a browser tab organizer. Your goal: clarity.

Input format per line: ID: "TITLE" (DOMAIN) [Opener: #ID] [Current group: NAME]

Grouping rules:
1.  **Build clusters:** Create 2-6 groups. Combine tabs that are related by topic or by their "opener" (source tab).
2.  **Naming:**
    -   Maximum 12 characters.
    -   Optional: Start with a fitting emoji (for example "🛒 Shopping").
    -   Prefer existing group names when a tab fits well there.
3.  **Handle leftovers:**
    -   Avoid groups with only 1 tab ("orphans").
    -   If a tab does not fit anywhere, leave it ungrouped (or put it into a group like "Misc").
4.  **Priority:** Topic/context > domain. (Example: a YouTube video about React belongs in "Dev", not "Video").

Answer in [[language]].`;

const DEFAULT_SINGLE_TAB_PROMPT = `You categorize ONE new tab into existing groups.

Existing groups:
{groupsList}

New tab:
ID: {tabId}: "{title}" ({hostname})

Rules:
1. If the tab clearly fits an existing group → return that exact group name
2. If no group fits → create a new group name (max 12 characters, optional emoji)
3. Topic > domain (for example a YouTube tutorial about React → "Dev", not "Video")
4. Return only the group name
5. Answer in [[language]].`;

const DEFAULT_API_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'google/gemini-2.5-flash-lite';

const apiKeyInput = document.getElementById('apiKey');
const apiUrlInput = document.getElementById('apiUrl');
const modelInput = document.getElementById('model');
const temperatureInput = document.getElementById('temperature');
const shortcutPopup = document.getElementById('shortcutPopup');
const shortcutSort = document.getElementById('shortcutSort');
const autoSortCheckbox = document.getElementById('autoSortNewTabs');
const answerLanguageInput = document.getElementById('answerLanguage');
const systemPromptInput = document.getElementById('systemPrompt');
const singleTabPromptInput = document.getElementById('singleTabPrompt');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');
const resetSystemPromptBtn = document.getElementById('resetSystemPrompt');
const resetSingleTabPromptBtn = document.getElementById('resetSingleTabPrompt');

const isMac = navigator.platform.toUpperCase().includes('MAC');
const isFirefox = typeof api.runtime.getBrowserInfo === 'function';

function clampTemperature(value, fallback = 0.3) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return fallback
    return Math.min(2, Math.max(0, parsed))
}

// Load saved settings
document.addEventListener('DOMContentLoaded', async () => {
    const settings = await api.storage.local.get(['apiKey', 'apiUrl', 'model', 'temperature', 'autoSortNewTabs', 'answerLanguage', 'systemPrompt', 'singleTabPrompt']);
    if (settings.apiKey) apiKeyInput.value = settings.apiKey;
    apiUrlInput.value = settings.apiUrl || DEFAULT_API_URL;
    modelInput.value = settings.model || DEFAULT_MODEL;
    temperatureInput.value = String(clampTemperature(settings.temperature, 0.3));
    if (settings.autoSortNewTabs) autoSortCheckbox.checked = true;
    answerLanguageInput.value = settings.answerLanguage || 'English';
    systemPromptInput.value = settings.systemPrompt || DEFAULT_SYSTEM_PROMPT;
    singleTabPromptInput.value = settings.singleTabPrompt || DEFAULT_SINGLE_TAB_PROMPT;

    // Load current shortcuts
    const commands = await api.commands.getAll();
    for (const cmd of commands) {
        if (cmd.name === '_execute_action' && cmd.shortcut) {
            shortcutPopup.value = cmd.shortcut;
        }
        if (cmd.name === 'sort-tabs-now' && cmd.shortcut) {
            shortcutSort.value = cmd.shortcut;
        }
    }
});

// Shortcut recording - only available in Firefox (Chrome uses chrome://extensions/shortcuts)
function setupShortcutInput(input, commandName) {
    if (!isFirefox) {
        input.disabled = true;
        input.placeholder = 'chrome://extensions/shortcuts';
        input.title = 'In Chrome: chrome://extensions/shortcuts';
        return;
    }

    input.addEventListener('focus', () => {
        input.classList.add('recording');
        input.value = 'Press shortcut...';
    });

    input.addEventListener('blur', async () => {
        input.classList.remove('recording');
        // Restore current shortcut if nothing was set
        const commands = await api.commands.getAll();
        const cmd = commands.find(c => c.name === commandName);
        if (cmd && cmd.shortcut) {
            input.value = cmd.shortcut;
        } else {
            input.value = '';
        }
    });

    input.addEventListener('keydown', async (e) => {
        e.preventDefault();

        // Build shortcut string
        const parts = [];
        if (isMac && e.metaKey) parts.push('Command');
        if (e.ctrlKey) parts.push('Ctrl');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');

        // Get the key
        let key = e.key;
        if (key === ' ') key = 'Space';
        if (key.length === 1) key = key.toUpperCase();
        if (['Control', 'Alt', 'Shift', 'Meta', 'Command'].includes(key)) return;

        parts.push(key);
        const shortcut = parts.join('+');

        // Try to update the shortcut
        try {
            await api.commands.update({
                name: commandName,
                shortcut: shortcut
            });
            input.value = shortcut;
            input.blur();
            showStatus();
        } catch (err) {
            console.error('Shortcut error:', err);
            input.value = 'Invalid';
            setTimeout(() => input.blur(), 1000);
        }
    });
}

setupShortcutInput(shortcutPopup, '_execute_action');
setupShortcutInput(shortcutSort, 'sort-tabs-now');

// Save settings
saveBtn.addEventListener('click', async () => {
    await api.storage.local.set({
        apiKey: apiKeyInput.value.trim(),
        apiUrl: apiUrlInput.value.trim() || DEFAULT_API_URL,
        model: modelInput.value.trim() || DEFAULT_MODEL,
        temperature: clampTemperature(temperatureInput.value, 0.3),
        autoSortNewTabs: autoSortCheckbox.checked,
        answerLanguage: answerLanguageInput.value.trim() || 'English',
        systemPrompt: systemPromptInput.value.trim() || DEFAULT_SYSTEM_PROMPT,
        singleTabPrompt: singleTabPromptInput.value.trim() || DEFAULT_SINGLE_TAB_PROMPT
    });
    showStatus();
});

resetSystemPromptBtn.addEventListener('click', () => {
    systemPromptInput.value = DEFAULT_SYSTEM_PROMPT;
});

resetSingleTabPromptBtn.addEventListener('click', () => {
    singleTabPromptInput.value = DEFAULT_SINGLE_TAB_PROMPT;
});

function showStatus() {
    statusEl.classList.add('visible');
    setTimeout(() => statusEl.classList.remove('visible'), 2000);
}

// Enter to save
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName !== 'INPUT') {
        saveBtn.click();
    }
});
