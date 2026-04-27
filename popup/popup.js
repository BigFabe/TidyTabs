/**
 * TidyTabs - Popup Script
 */

import api from '../shared/browser.js'
import { callLLM } from '../shared/api.js'
import { isInternalUrl } from '../shared/tab-utils.js'

const sortBtn = document.getElementById('sortBtn');
const ungroupBtn = document.getElementById('ungroupBtn');
const statusEl = document.getElementById('status');
const noApiKeyEl = document.getElementById('noApiKey');
const resultEl = document.getElementById('result');
const openSettingsLink = document.getElementById('openSettings');

document.addEventListener('DOMContentLoaded', async () => {
    const settings = await api.storage.local.get(['apiKey']);
    if (!settings.apiKey) {
        noApiKeyEl.classList.remove('hidden');
        sortBtn.disabled = true;
    }
});

sortBtn.addEventListener('click', () => sortTabs());
ungroupBtn.addEventListener('click', () => ungroupAllTabs());
openSettingsLink.addEventListener('click', (e) => {
    e.preventDefault();
    api.runtime.openOptionsPage();
});

async function sortTabs() {
    try {
        sortBtn.disabled = true;
        setStatus('loading', 'Analyzing...');
        resultEl.classList.add('hidden');

        const settings = await api.storage.local.get(['apiKey', 'apiUrl', 'model', 'temperature', 'answerLanguage', 'systemPrompt', 'singleTabPrompt']);
        if (!settings.apiKey) {
            setStatus('error', 'No API key');
            return;
        }

        const tabs = await api.tabs.query({ currentWindow: true });
        const sortableTabs = tabs.filter(tab => {
            if (tab.pinned) return false;
            if (isInternalUrl(tab.url)) return false;
            return true;
        });

        if (sortableTabs.length < 2) {
            setStatus('error', 'At least 2 tabs required');
            return;
        }

        // Map tab IDs to their index
        const tabIdMap = new Map();
        sortableTabs.forEach((tab, index) => {
            tabIdMap.set(tab.id, index);
        });

        // Fetch existing groups
        const groupMap = new Map();
        try {
            const groups = await api.tabGroups.query({ windowId: api.windows.WINDOW_ID_CURRENT });
            for (const g of groups) {
                groupMap.set(g.id, g.title || '');
            }
        } catch (e) { }

        const tabData = sortableTabs.map((tab, index) => {
            let hostname = 'unknown';
            try { hostname = new URL(tab.url).hostname; } catch (e) { }

            let openerIndex = undefined;
            if (tab.openerTabId !== undefined && tabIdMap.has(tab.openerTabId)) {
                openerIndex = tabIdMap.get(tab.openerTabId);
            }

            const groupName = tab.groupId !== undefined && tab.groupId !== -1 ? groupMap.get(tab.groupId) : undefined;
            return { index, id: tab.id, title: tab.title || 'Untitled', url: hostname, openerIndex, groupName };
        });

        setStatus('loading', 'Categorizing with AI...');
        const groups = await callLLM(settings, tabData);

        setStatus('loading', 'Grouping...');
        await applyTabGroups(sortableTabs, groups);

        setStatus('success', `${groups.length} groups`);
        showResult(groups);

    } catch (error) {
        console.error('Sort error:', error);
        setStatus('error', error.message || 'Error');
    } finally {
        sortBtn.disabled = false;
    }
}

async function ungroupAllTabs() {
    try {
        ungroupBtn.disabled = true;
        setStatus('loading', 'Ungrouping...');

        const tabs = await api.tabs.query({ currentWindow: true });
        const tabIds = tabs.filter(t => !t.pinned && !isInternalUrl(t.url)).map(t => t.id);

        if (tabIds.length > 0) await api.tabs.ungroup(tabIds);
        setStatus('success', 'Ungrouped');
        resultEl.classList.add('hidden');

    } catch (error) {
        setStatus('error', error.message || 'Error');
    } finally {
        ungroupBtn.disabled = false;
    }
}

async function applyTabGroups(sortableTabs, groups) {
    const allTabIds = sortableTabs.map(t => t.id);
    try { await api.tabs.ungroup(allTabIds); } catch (e) { }

    for (const group of groups) {
        if (group.tabs.length === 0) continue;
        const tabIds = group.tabs.map(t => t.id).filter(Boolean);
        if (tabIds.length === 0) continue;

        try {
            const groupId = await api.tabs.group({ tabIds });
            try { await api.tabGroups.update(groupId, { title: group.name }); } catch (e) { }
        } catch (err) {
            console.error('Group error:', err);
        }
    }
}

function setStatus(type, message) {
    statusEl.classList.remove('hidden', 'loading', 'success', 'error');
    statusEl.classList.add(type);
    statusEl.textContent = message;
}

function showResult(groups) {
    resultEl.textContent = '';
    for (const g of groups) {
        const div = document.createElement('div');
        div.className = 'group';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'group-name';
        nameSpan.textContent = g.name;
        const countSpan = document.createElement('span');
        countSpan.className = 'group-count';
        countSpan.textContent = `(${g.tabs.length})`;
        div.append(nameSpan, countSpan);
        resultEl.appendChild(div);
    }
    resultEl.classList.remove('hidden');
}
