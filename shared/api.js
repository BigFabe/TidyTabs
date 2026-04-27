/**
 * Shared LLM API functions
 */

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

function applyLanguagePlaceholder(prompt, answerLanguage) {
    const language = answerLanguage || 'English'

    if (prompt.includes('[[language]]')) {
        return prompt.replaceAll('[[language]]', language)
    }

    return `${prompt}\n\nAnswer in ${language}.`
}

function clampTemperature(value, fallback) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return fallback
    return Math.min(2, Math.max(0, parsed))
}

const DEFAULT_API_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_MODEL = 'google/gemini-2.5-flash-lite'

const RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
        groups: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    tabIndices: { type: 'array', items: { type: 'integer' } }
                },
                required: ['name', 'tabIndices'],
                additionalProperties: false
            }
        }
    },
    required: ['groups'],
    additionalProperties: false
}

async function callLLM(settings, tabData) {
    const apiUrl = settings.apiUrl || DEFAULT_API_URL
    const model = settings.model || DEFAULT_MODEL
    const temperature = clampTemperature(settings.temperature, 0.3)
    const answerLanguage = settings.answerLanguage || 'English'
    const systemPrompt = applyLanguagePlaceholder(settings.systemPrompt || DEFAULT_SYSTEM_PROMPT, answerLanguage)

    const tabList = tabData.map(t => {
        // 1. Clean URL (hostname only saves tokens and is clearer)
        let domain = t.url
        try {
            domain = new URL(t.url).hostname.replace('www.', '')
        } catch (e) {
            // If it is an internal URL (for example chrome://)
        }

        // 2. IMPORTANT: Use t.id instead of t.index for stability
        let entry = `${t.id}: "${t.title}" (${domain})`

        // 3. Use opener ID (not index)
        if (t.openerTabId !== undefined) {
            entry += ` [Opener: #${t.openerTabId}]`
        }

        if (t.groupName) {
            entry += ` [Current group: ${t.groupName}]`
        }

        return entry
    }).join('\n')

    const response = await fetch(`${apiUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: `Categorize:\n${tabList}` }
            ],
            response_format: {
                type: 'json_schema',
                json_schema: { name: 'tab_groups', strict: true, schema: RESPONSE_SCHEMA }
            },
            temperature
        })
    })

    if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(error.error?.message || `API error ${response.status}`)
    }

    const data = await response.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) {
        throw new Error('No response from model')
    }
    const parsed = JSON.parse(content)

    // Build ID-to-tab mapping because the LLM returns tab IDs (not indices)
    const tabById = new Map(tabData.map(t => [t.id, t]))

    return parsed.groups.map(group => ({
        name: group.name,
        tabs: group.tabIndices.map(id => tabById.get(id)).filter(Boolean)
    }))
}

const SINGLE_TAB_SCHEMA = {
    type: 'object',
    properties: {
        groupName: { type: 'string', description: 'Existing group name or new name' }
    },
    required: ['groupName'],
    additionalProperties: false
}

async function classifySingleTab(settings, tabId, title, hostname, existingGroups) {
    const apiUrl = settings.apiUrl || DEFAULT_API_URL
    const model = settings.model || DEFAULT_MODEL
    const temperature = clampTemperature(settings.temperature, 0.2)
    const answerLanguage = settings.answerLanguage || 'English'

    const groupsList = existingGroups.map(g => `- "${g}"`).join('\n') || '(No groups yet)'

    const formattedPrompt = applyLanguagePlaceholder(settings.singleTabPrompt || DEFAULT_SINGLE_TAB_PROMPT, answerLanguage)
        .replace('{groupsList}', groupsList)
        .replace('{tabId}', tabId)
        .replace('{title}', title)
        .replace('{hostname}', hostname)

    const response = await fetch(`${apiUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                { role: 'system', content: formattedPrompt },
                { role: 'user', content: `Categorize tab ${tabId}` }
            ],
            response_format: {
                type: 'json_schema',
                json_schema: { name: 'single_tab_group', strict: true, schema: SINGLE_TAB_SCHEMA }
            },
            temperature
        })
    })

    if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(error.error?.message || `API error ${response.status}`)
    }

    const data = await response.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) {
        throw new Error('No response from model')
    }

    return JSON.parse(content)
}

export { callLLM, classifySingleTab }
