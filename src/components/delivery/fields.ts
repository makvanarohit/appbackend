export type FieldEvent = { currentTarget: unknown };
export const valueOf = (e: FieldEvent) => (e.currentTarget as { value: string }).value;
export const checkedOf = (e: FieldEvent) => (e.currentTarget as { checked: boolean }).checked;

// The first error message inside a form error (it can be nested for lists).
export function messageIn(node: unknown): string | undefined {
    if (!node || typeof node !== 'object') return undefined;
    if ('message' in node && typeof node.message === 'string') return node.message;
    for (const [key, child] of Object.entries(node)) {
        if (key === 'ref') continue;
        const found = messageIn(child);
        if (found) return found;
    }
    return undefined;
}