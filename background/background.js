/**
 * AI Tab Sorter - Background Script
 */

const pendingTabs = new Map();
let lastApiCall = 0;
const RATE_LIMIT_MS = 1000;

browser.commands.onCommand.addListener(async (command) => {
    if (command === 'sort-tabs-now') {
        await sortTabsQuick();
    }
});

browser.tabs.onCreated.addListener(async (tab) => {
    if (!tab.windowId) return;

    const settings = await browser.storage.local.get(['autoSortNewTabs']);
    if (!settings.autoSortNewTabs) return;

    if (tab.url && !tab.url.startsWith('about:') && !tab.url.startsWith('moz-extension:')) {
        await sortSingleTab(tab.id);
    } else {
        pendingTabs.set(tab.id, Date.now());
    }
});

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (!pendingTabs.has(tabId)) return;

    if (changeInfo.status === 'complete' && tab.url) {
        if (!tab.url.startsWith('about:') && !tab.url.startsWith('moz-extension:')) {
            await sortSingleTab(tabId);
        }
        pendingTabs.delete(tabId);
    }
});

browser.tabs.onRemoved.addListener((tabId) => {
    pendingTabs.delete(tabId);
});

async function sortTabsQuick() {
    try {
        const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model', 'systemPrompt', 'singleTabPrompt']);

        if (!settings.apiKey) {
            browser.notifications.create({
                type: 'basic',
                iconUrl: browser.runtime.getURL('icons/icon-48.png'),
                title: 'AI Tab Sorter',
                message: 'API-Key fehlt'
            });
            browser.runtime.openOptionsPage();
            return;
        }

        const tabs = await browser.tabs.query({ currentWindow: true });
        const sortableTabs = tabs.filter(tab => {
            if (tab.pinned) return false;
            if (!tab.url || tab.url.startsWith('about:') || tab.url.startsWith('moz-extension:')) return false;
            return true;
        });

        if (sortableTabs.length < 2) return;

        // Map tab IDs to their new index in the sortable list
        const tabIdMap = new Map();
        sortableTabs.forEach((tab, index) => {
            tabIdMap.set(tab.id, index);
        });

        // Bestehende Gruppen abfragen
        const groupMap = new Map();
        try {
            const groups = await browser.tabGroups.query({ windowId: browser.windows.WINDOW_ID_CURRENT });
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
        try { await browser.tabs.ungroup(allTabIds); } catch (e) { }

        // Create groups
        for (const group of groups) {
            if (group.tabs.length === 0) continue;
            const tabIds = group.tabs.map(t => t.id).filter(Boolean);
            if (tabIds.length === 0) continue;

            try {
                const groupId = await browser.tabs.group({ tabIds });
                try { await browser.tabGroups.update(groupId, { title: group.name }); } catch (e) { }
            } catch (e) { }
        }

    } catch (error) {
        console.error('Sort error:', error);
    }
}

async function sortSingleTab(tabId) {
    try {
        const now = Date.now();
        if (now - lastApiCall < RATE_LIMIT_MS) {
            setTimeout(() => sortSingleTab(tabId), RATE_LIMIT_MS - (now - lastApiCall));
            return;
        }

        const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model', 'systemPrompt', 'singleTabPrompt']);
        if (!settings.apiKey) return;

        const tab = await browser.tabs.get(tabId);
        if (!tab.url || tab.url.startsWith('about:') || tab.url.startsWith('moz-extension:')) return;

        const [allTabs, allGroups] = await Promise.all([
            browser.tabs.query({ windowId: tab.windowId }),
            browser.tabGroups.query({ windowId: tab.windowId })
        ]);

        const existingGroups = allGroups.map(g => g.title || '').filter(Boolean);

        let hostname = 'unknown';
        try { hostname = new URL(tab.url).hostname; } catch (e) { }

        lastApiCall = Date.now();
        const result = await classifySingleTab(settings, tabId, tab.title, hostname, existingGroups);

        if (result.groupName) {
            const existingGroup = allGroups.find(g => g.title === result.groupName);

            if (existingGroup) {
                try { await browser.tabs.group({ tabIds: [tabId], groupId: existingGroup.id }); } catch (e) { }
            } else {
                const groupId = await browser.tabs.group({ tabIds: [tabId] });
                try { await browser.tabGroups.update(groupId, { title: result.groupName }); } catch (e) { }
            }
        }

    } catch (error) {
        console.error('Single tab sort error:', error);
    }
}

