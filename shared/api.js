/**
 * Shared LLM API functions
 */

const SYSTEM_PROMPT = `Du bist ein Browser-Tab-Manager. Dein Ziel: Übersichtlichkeit.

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

const RESPONSE_SCHEMA = {
    type: "object",
    properties: {
        groups: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    name: { type: "string" },
                    tabIndices: { type: "array", items: { type: "integer" } }
                },
                required: ["name", "tabIndices"],
                additionalProperties: false
            }
        }
    },
    required: ["groups"],
    additionalProperties: false
};

async function callLLM(settings, tabData) {
    const apiUrl = settings.apiUrl || 'https://api.openai.com/v1';
    const model = settings.model || 'gpt-4o-mini';
    const systemPrompt = settings.systemPrompt || SYSTEM_PROMPT;

    const tabList = tabData.map(t => {
        // 1. URL bereinigen (nur Hostname spart Tokens und ist klarer)
        let domain = t.url;
        try {
            domain = new URL(t.url).hostname.replace('www.', '');
        } catch (e) {
            // Falls es eine interne URL ist (z.B. chrome://)
        }

        // 2. WICHTIG: Nutze t.id statt t.index für Stabilität
        let entry = `${t.id}: "${t.title}" (${domain})`;

        // 3. Opener ID nutzen (nicht Index)
        if (t.openerTabId !== undefined) { 
            entry += ` [Opener: #${t.openerTabId}]`;
        }

        if (t.groupName) {
            entry += ` [Gruppe: ${t.groupName}]`;
        }

        return entry;
    }).join('\n');

    const response = await fetch(`${apiUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Kategorisiere:\n${tabList}` }
            ],
            response_format: {
                type: "json_schema",
                json_schema: { name: "tab_groups", strict: true, schema: RESPONSE_SCHEMA }
            },
            temperature: 0.3
        })
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `API Fehler ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error('Keine Antwort vom Modell');
    }
    const parsed = JSON.parse(content);

    // Mapping von ID zu Tab erstellen, da das LLM Tab-IDs zurückgibt (nicht Indizes)
    const tabById = new Map(tabData.map(t => [t.id, t]));

    return parsed.groups.map(group => ({
        name: group.name,
        tabs: group.tabIndices.map(id => tabById.get(id)).filter(Boolean)
    }));
}

const SINGLE_TAB_SCHEMA = {
    type: "object",
    properties: {
        groupName: { type: "string", description: "Existierende Gruppenname oder neuer Name" }
    },
    required: ["groupName"],
    additionalProperties: false
};

async function classifySingleTab(settings, tabId, title, hostname, existingGroups) {
    const apiUrl = settings.apiUrl || 'https://api.openai.com/v1';
    const model = settings.model || 'gpt-4o-mini';

    const groupsList = existingGroups.map(g => `- "${g}"`).join('\n') || '(Keine Gruppen vorhanden)';

    const singleTabPrompt = settings.singleTabPrompt || `Du kategorisierst EINEN neuen Tab in existierende Gruppen.

Existierende Gruppen:
 {groupsList}

 Neuer Tab:
 ID: {tabId}: "{title}" ({hostname})

 Regeln:
1. Wenn der Tab gut in eine existierende Gruppe passt → gib diesen exakt zurück
2. Wenn keine Gruppe passt → erstelle neuen Gruppennamen (max 12 Zeichen, optional Emoji)
3. Theme > Domain (z.B. YouTube-Tutorial über React → "Dev", nicht "Video")
4. Gib nur den Gruppennamen zurück`;

    const formattedPrompt = singleTabPrompt
        .replace('{groupsList}', groupsList)
        .replace('{tabId}', tabId)
        .replace('{title}', title)
        .replace('{hostname}', hostname);

    const response = await fetch(`${apiUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                { role: "system", content: formattedPrompt },
                { role: "user", content: `Kategorisiere Tab ${tabId}` }
            ],
            response_format: {
                type: "json_schema",
                json_schema: { name: "single_tab_group", strict: true, schema: SINGLE_TAB_SCHEMA }
            },
            temperature: 0.2
        })
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `API Fehler ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error('Keine Antwort vom Modell');
    }

    return JSON.parse(content);
}
