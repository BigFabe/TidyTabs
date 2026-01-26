/**
 * AI Tab Sorter - Options Script
 */

const apiKeyInput = document.getElementById('apiKey');
const apiUrlInput = document.getElementById('apiUrl');
const modelInput = document.getElementById('model');
const shortcutPopup = document.getElementById('shortcutPopup');
const shortcutSort = document.getElementById('shortcutSort');
const autoSortCheckbox = document.getElementById('autoSortNewTabs');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');

// Load saved settings
document.addEventListener('DOMContentLoaded', async () => {
    // Load API settings
    const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model', 'autoSortNewTabs']);
    if (settings.apiKey) apiKeyInput.value = settings.apiKey;
    if (settings.apiUrl) apiUrlInput.value = settings.apiUrl;
    if (settings.model) modelInput.value = settings.model;
    if (settings.autoSortNewTabs) autoSortCheckbox.checked = true;

    // Load current shortcuts
    const commands = await browser.commands.getAll();
    for (const cmd of commands) {
        if (cmd.name === '_execute_browser_action' && cmd.shortcut) {
            shortcutPopup.value = cmd.shortcut;
        }
        if (cmd.name === 'sort-tabs-now' && cmd.shortcut) {
            shortcutSort.value = cmd.shortcut;
        }
    }
});

// Shortcut recording
function setupShortcutInput(input, commandName) {
    input.addEventListener('focus', () => {
        input.classList.add('recording');
        input.value = 'Drücke Tastenkombination...';
    });

    input.addEventListener('blur', async () => {
        input.classList.remove('recording');
        // Restore current shortcut if nothing was set
        const commands = await browser.commands.getAll();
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
        if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');

        // Get the key
        let key = e.key;
        if (key === ' ') key = 'Space';
        if (key.length === 1) key = key.toUpperCase();
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return;

        parts.push(key);
        const shortcut = parts.join('+');

        // Try to update the shortcut
        try {
            await browser.commands.update({
                name: commandName,
                shortcut: shortcut
            });
            input.value = shortcut;
            input.blur();
            showStatus();
        } catch (err) {
            console.error('Shortcut error:', err);
            input.value = 'Ungültig';
            setTimeout(() => input.blur(), 1000);
        }
    });
}

setupShortcutInput(shortcutPopup, '_execute_browser_action');
setupShortcutInput(shortcutSort, 'sort-tabs-now');

// Save settings
saveBtn.addEventListener('click', async () => {
    await browser.storage.local.set({
        apiKey: apiKeyInput.value.trim(),
        apiUrl: apiUrlInput.value.trim() || 'https://api.openai.com/v1',
        model: modelInput.value.trim() || 'gpt-4o-mini',
        autoSortNewTabs: autoSortCheckbox.checked
    });
    showStatus();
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
