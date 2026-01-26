/**
 * AI Tab Sorter - Background Script
 */

browser.commands.onCommand.addListener(async (command) => {
    if (command === 'sort-tabs-now') {
        await sortTabsQuick();
    }
});

async function sortTabsQuick() {
    try {
        const settings = await browser.storage.local.get(['apiKey', 'apiUrl', 'model']);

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

