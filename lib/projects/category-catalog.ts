/** Staged domain model. Persistence and UI activation require the reviewed migration. */
export type ProjectCategory = {
    id: string;
    name: string;
    archived: boolean;
    order: number;
    /** The department this category belongs to; empty means every department. */
    department?: string;
    /** A sub-category names its key (top-level) category. Sub-categories show only inside project popups, never in the menu. */
    parent?: string;
    /** One of CATEGORY_ICONS, shown beside the category in the menu and on the Projects page. */
    icon?: string;
};
/** Icons a category can use. Stored as these names; the page maps them to drawings. */
export const CATEGORY_ICONS = ['folder', 'target', 'megaphone', 'store', 'ticket', 'map', 'mountain', 'leaf', 'users', 'handshake', 'heart', 'graduation', 'building', 'landmark', 'camera', 'calendar', 'globe', 'gift', 'utensils', 'briefcase', 'sparkles', 'flag'] as const;
export type CategoryIcon = typeof CATEGORY_ICONS[number];
const validIcon = (icon: unknown) => typeof icon === 'string' && (CATEGORY_ICONS as readonly string[]).includes(icon);
export type CategoryCatalog = {
    revision: number;
    categories: ProjectCategory[];
    receipts: Array<{
        requestId: string;
        fingerprint: string;
        actor: string;
    }>;
};
export const INITIAL_PROJECT_CATEGORIES: readonly ProjectCategory[] = [
    ['marketing', 'Marketing Project'], ['community-development', 'Community Development Project'], ['government-funded', 'Government / Funded Project'], ['corporate-csr', 'Corporate / CSR Project'], ['exhibition-event', 'Exhibition & Event Project'], ['internal-development', 'Internal Development Project'], ['research-education', 'Research & Educational Project'], ['other', 'Other Project']
].map(([id, name], order) => ({
    id, name, archived: false, order
}));
export const initialCategoryCatalog = (): CategoryCatalog => ({
    revision: 0, categories: INITIAL_PROJECT_CATEGORIES.map(c => ({
        ...c
    })), receipts: []
});
type CategoryChange = {
    requestId: string;
    expectedRevision: number;
} & ({
    action: 'add';
    id: string;
    name: string;
    department?: string;
    parent?: string;
    icon?: string;
} | {
    action: 'icon';
    id: string;
    icon: string;
} | {
    action: 'rename';
    id: string;
    name: string;
} | {
    action: 'archive';
    id: string;
    archived: boolean;
} | {
    action: 'reorder';
    ids: string[];
});
/** Authority must come from the authenticated server role, never request JSON. */
export function changeCategoryCatalog(current: CategoryCatalog, change: CategoryChange, authority: {
    email: string;
    role: string;
}) {
    // Anyone who can edit a project may type a new category for a department; only the Owner or an Admin renames, archives or reorders.
    if (!(['Owner', 'Admin'].includes(authority.role) || authority.role === 'Editor' && change.action === 'add') || !/^\S+@\S+\.\S+$/.test(authority.email))
        throw Error('Category administration requires an Owner or Admin.');
    if (!['add', 'icon', 'rename', 'archive', 'reorder'].includes(change.action))
        throw Error('Unknown category action.');
    if (!/^[A-Za-z0-9._:-]{8,100}$/.test(change.requestId))
        throw Error('A permanent request ID is required.');
    const actor = authority.email.trim().toLowerCase(), fingerprint = JSON.stringify(change), receipt = current.receipts.find(r => r.requestId === change.requestId);
    if (receipt) {
        if (receipt.actor !== actor || receipt.fingerprint !== fingerprint)
            throw Error('Retry the original category change unchanged.');
        return current;
    }
    if (change.expectedRevision !== current.revision)
        throw Error('Categories changed. Refresh before saving.');
    const next = structuredClone(current), category = 'id' in change ? next.categories.find(c => c.id === change.id) : undefined;
    if (change.action === 'add' || change.action === 'rename') {
        const name = change.name.trim();
        // Names are unique among key categories, and among the sub-categories of one key category.
        const scope = change.action === 'add' ? change.parent || '' : category?.parent || '';
        if (!name || name.length > 100 || next.categories.some(c => c.id !== change.id && (c.parent || '') === scope && c.name.toLowerCase() === name.toLowerCase()))
            throw Error('Use a unique category name of 1–100 characters.');
        if (change.action === 'add') {
            if (!/^[a-z][a-z0-9-]{1,60}$/.test(change.id) || category)
                throw Error('Choose a new stable category ID.');
            const parent = change.parent ? next.categories.find(c => c.id === change.parent) : undefined;
            if (change.parent && (!parent || parent.parent || parent.archived))
                throw Error('Choose an active key category for the sub-category.');
            const department = parent ? parent.department : change.department;
            if (change.icon !== undefined && !validIcon(change.icon))
                throw Error('Choose one of the category icons.');
            next.categories.push({
                id: change.id, name, archived: false, order: next.categories.length, ...(department ? { department: String(department).slice(0, 40) } : {}), ...(parent ? { parent: parent.id } : {}), ...(change.icon ? { icon: change.icon } : {})
            });
        }
        else {
            if (!category)
                throw Error('Category unavailable.');
            category.name = name;
        }
    }
    else if (change.action === 'icon') {
        if (!category)
            throw Error('Category unavailable.');
        if (!validIcon(change.icon))
            throw Error('Choose one of the category icons.');
        category.icon = change.icon;
    }
    else if (change.action === 'archive') {
        if (!category || typeof change.archived !== 'boolean')
            throw Error('Category unavailable.');
        category.archived = change.archived;
    }
    else if (change.action === 'reorder') {
        if (change.ids.length !== next.categories.length || new Set(change.ids).size !== next.categories.length || change.ids.some(id => !next.categories.some(c => c.id === id)))
            throw Error('Reorder every category exactly once.');
        next.categories = change.ids.map((id, order) => ({
            ...next.categories.find(c => c.id === id)!, order
        }));
    }
    next.revision++;
    next.receipts.push({
        requestId: change.requestId, fingerprint, actor
    });
    return next;
}
/** Existing names/IDs are untouched. Ambiguous legacy Project/Campaign rows need classification. */
export function resolveProjectCategory(type: string, categoryId: string | undefined, catalog: CategoryCatalog) {
    if (categoryId) {
        const found = catalog.categories.find(c => c.id === categoryId);
        return found ? {
            category: found, state: 'classified' as const
        } : {
            category: null, state: 'unavailable' as const
        };
    }
    const legacy = type.trim().toLowerCase();
    const id = legacy === 'marketing project' ? 'marketing' : ['exhibition', 'trade fair', 'conference booth', 'community fair', 'roadshow', 'pop-up booth'].includes(legacy) ? 'exhibition-event' : null;
    return {
        category: id ? catalog.categories.find(c => c.id === id) || null : null, state: id ? 'legacy-default' as const : ['join tour', 'long-term partnership'].includes(legacy) ? 'related-program' as const : 'needs-classification' as const
    };
}
export const PROJECT_SECTIONS = ['overview', 'team', 'tasks', 'timeline', 'budget', 'kpis', 'communities', 'marketing', 'documents', 'history'] as const;
export type ProjectSection = typeof PROJECT_SECTIONS[number];
export function projectSections(enabled: readonly string[]) {
    if (enabled.some(s => !(PROJECT_SECTIONS as readonly string[]).includes(s)))
        throw Error('Unknown project section.');
    const selected = new Set([...enabled, 'overview', 'history']);
    return PROJECT_SECTIONS.filter(s => selected.has(s));
}

/**
 * The catalog as an account limited to selected projects gets it: enough to pick a category for its own project and nothing more.
 * Current category names (plus any the project already uses, so it still reads correctly); no archived ones, no record of who changed the list.
 */
export function pickerCatalog(catalog: CategoryCatalog, inUse: Array<string | undefined> = []): CategoryCatalog {
    return {
        revision: catalog.revision,
        categories: catalog.categories.filter((c) => !c.archived || inUse.includes(c.id)).map(({ id, name, archived, order, department, parent, icon }) => ({ id, name, archived, order, ...(department ? { department } : {}), ...(parent ? { parent } : {}), ...(icon ? { icon } : {}) })),
        receipts: [],
    };
}
