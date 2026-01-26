/**
 * AI Tab Sorter - Options Script
 */

const DEFAULT_SYSTEM_PROMPT = `Du bist ein Browser-Tab-Manager. Dein Ziel: Übersichtlichkeit.

Eingabeformat pro Zeile: ID: "TITEL" (DOMAIN) [Opener: #ID] [Aktuelle Gruppe: NAME]

Regeln für die Gruppierung:
1.  **Cluster-Bildung:** Erstelle 2-6 Gruppen. Fasse Tabs zusammen, die thematisch oder durch den "Opener" (Ursprungstab) verbunden sind.
2.  **Namensgebung:**
    -   Maximal 12 Zeichen.
    -   Optional: Starte mit passendem Emoji (z.B. "🛒 Shopping").
    -   Bevorzuge existierende Gruppennamen, wenn der Tab dort gut passt.
3.  **Umgang mit Resten:**
    -   Vermeide Gruppen mit nur 1 Tab ("Waisen").
    -   Wenn ein Tab nirgends passt, ordne ihn keiner Gruppe zu (oder einer Gruppe "Sonstiges").
4.  **Priorität:** Thema/Kontext > Domain. (Bsp: Ein YouTube-Video über React gehört zu "Dev", nicht "Video").`;

const DEFAULT_SINGLE_TAB_PROMPT = `Du kategorisierst EINEN neuen Tab in existierende Gruppen.

Existierende Gruppen:
{groupsList}

Neuer Tab:
ID: {tabId}: "{title}" ({hostname})

Regeln:
1. Wenn der Tab gut in eine existierende Gruppe passt → gib diesen exakt zurück
2. Wenn keine Gruppe passt → erstelle neuen Gruppennamen (max 12 Zeichen, optional Emoji)
3. Theme > Domain (z.B. YouTube-Tutorial über React → "Dev", nicht "Video")
4. Gib nur den Gruppennamen zurück`;

const apiKeyInput = document.getElementById('apiKey');
const apiUrlInput = document.getElementById('apiUrl');
const modelInput = document.getElementById('model');
const shortcutPopup = document.getElementById('shortcutPopup');
const shortcutSort = document.getElementById('shortcutSort');
const autoSortCheckbox = document.getElementById('autoSortNewTabs');
const systemPromptInput = document.getElementById('systemPrompt');
const singleTabPromptInput = document.getElementById('singleTabPrompt');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');
const resetSystemPromptBtn = document.getElementById('resetSystemPrompt');
const resetSingleTabPromptBtn = document.getElementById('resetSingleTabPrompt');

// Load saved settings
document.addEventListener('DOMContentLoaded', async () => {
    const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model', 'autoSortNewTabs', 'systemPrompt', 'singleTabPrompt']);
    if (settings.apiKey) apiKeyInput.value = settings.apiKey;
    if (settings.apiUrl) apiUrlInput.value = settings.apiUrl;
    if (settings.model) modelInput.value = settings.model;
    if (settings.autoSortNewTabs) autoSortCheckbox.checked = true;
    systemPromptInput.value = settings.systemPrompt || DEFAULT_SYSTEM_PROMPT;
    singleTabPromptInput.value = settings.singleTabPrompt || DEFAULT_SINGLE_TAB_PROMPT;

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
        autoSortNewTabs: autoSortCheckbox.checked,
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
