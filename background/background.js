/**
 * TidyTabs - Background Script
 */

import api from '../shared/browser.js'
import { callLLM, classifySingleTab } from '../shared/api.js'
import { isInternalUrl } from '../shared/tab-utils.js'

const sessionStore = api.storage.session || api.storage.local
const pendingTabsCache = new Map();
let pendingTabsLoaded = false;
const RATE_LIMIT_MS = 1000;

async function getPendingTabs() {
    if (!pendingTabsLoaded) {
        const { pendingTabs = {} } = await sessionStore.get('pendingTabs');
        for (const [id, ts] of Object.entries(pendingTabs)) {
            pendingTabsCache.set(Number(id), ts);
        }
        pendingTabsLoaded = true;
    }
    return pendingTabsCache;
}

async function savePendingTabs(map) {
    const data = {};
    for (const [id, ts] of map.entries()) {
        data[String(id)] = ts;
    }
    await sessionStore.set({ pendingTabs: data });
}

async function addPendingTab(tabId) {
    const map = await getPendingTabs();
    map.set(tabId, Date.now());
    await savePendingTabs(map);
}

async function removePendingTab(tabId) {
    const map = await getPendingTabs();
    map.delete(tabId);
    await savePendingTabs(map);
}

async function getLastApiCall() {
    const { lastApiCall = 0 } = await sessionStore.get('lastApiCall');
    return lastApiCall;
}

async function setLastApiCall(value) {
    await sessionStore.set({ lastApiCall: value });
}

api.commands.onCommand.addListener(async (command) => {
    if (command === 'sort-tabs-now') {
        await sortTabsQuick();
    }
});

api.tabs.onCreated.addListener(async (tab) => {
    if (!tab.windowId) return;

    const settings = await api.storage.local.get(['autoSortNewTabs']);
    if (!settings.autoSortNewTabs) return;

    if (tab.url && !isInternalUrl(tab.url)) {
        await sortSingleTab(tab.id);
    } else {
        await addPendingTab(tab.id);
    }
});

api.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    const pendingTabs = await getPendingTabs();
    if (!pendingTabs.has(tabId)) return;

    if (changeInfo.status === 'complete' && tab.url) {
        if (!isInternalUrl(tab.url)) {
            await sortSingleTab(tabId);
        }
        await removePendingTab(tabId);
    }
});

api.tabs.onRemoved.addListener(async (tabId) => {
    await removePendingTab(tabId);
});

async function sortTabsQuick() {
    try {
        const settings = await api.storage.local.get(['apiKey', 'apiUrl', 'model', 'temperature', 'answerLanguage', 'systemPrompt', 'singleTabPrompt']);

        if (!settings.apiKey) {
            api.notifications.create('missing-api-key', {
                type: 'basic',
                iconUrl: api.runtime.getURL('icons/icon-48.png'),
                title: 'TidyTabs',
                message: 'API key missing'
            });
            api.runtime.openOptionsPage();
            return;
        }

        const tabs = await api.tabs.query({ currentWindow: true });
        const sortableTabs = tabs.filter(tab => {
            if (tab.pinned) return false;
            if (isInternalUrl(tab.url)) return false;
            return true;
        });

        if (sortableTabs.length < 2) return;

        // Map tab IDs to their new index in the sortable list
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

            return {
                index,
                id: tab.id,
                title: tab.title || 'Untitled',
                url: hostname,
                openerIndex,
                groupName
            };
        });

        const groups = await callLLM(settings, tabData);

        // Ungroup first
        const allTabIds = sortableTabs.map(t => t.id);
        try { await api.tabs.ungroup(allTabIds); } catch (e) { }

        // Create groups
        for (const group of groups) {
            if (group.tabs.length === 0) continue;
            const tabIds = group.tabs.map(t => t.id).filter(Boolean);
            if (tabIds.length === 0) continue;

            try {
                const groupId = await api.tabs.group({ tabIds });
                try { await api.tabGroups.update(groupId, { title: group.name }); } catch (e) { }
            } catch (e) { }
        }

    } catch (error) {
        console.error('Sort error:', error);
    }
}

async function sortSingleTab(tabId) {
    try {
        const now = Date.now();
        const lastApiCall = await getLastApiCall();
        if (now - lastApiCall < RATE_LIMIT_MS) {
            setTimeout(() => sortSingleTab(tabId), RATE_LIMIT_MS - (now - lastApiCall));
            return;
        }

        const settings = await api.storage.local.get(['apiKey', 'apiUrl', 'model', 'temperature', 'answerLanguage', 'systemPrompt', 'singleTabPrompt']);
        if (!settings.apiKey) return;

        const tab = await api.tabs.get(tabId);
        if (isInternalUrl(tab.url)) return;

        const allGroups = await api.tabGroups.query({ windowId: tab.windowId });

        const existingGroups = allGroups.map(g => g.title || '').filter(Boolean);

        let hostname = 'unknown';
        try { hostname = new URL(tab.url).hostname; } catch (e) { }

        await setLastApiCall(Date.now());
        const result = await classifySingleTab(settings, tabId, tab.title, hostname, existingGroups);

        if (result.groupName) {
            const existingGroup = allGroups.find(g => g.title === result.groupName);

            if (existingGroup) {
                try { await api.tabs.group({ tabIds: [tabId], groupId: existingGroup.id }); } catch (e) { }
            } else {
                const groupId = await api.tabs.group({ tabIds: [tabId] });
                try { await api.tabGroups.update(groupId, { title: result.groupName }); } catch (e) { }
            }
        }

    } catch (error) {
        console.error('Single tab sort error:', error);
    }
}
