// Short texts for the overview pages.
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// [1,2,3,4,5,6] -> "Mon-Sat", [1,3] -> "Mon, Wed"
export function daysText(days: number[]): string {
    const sorted = [...new Set(days)].sort((a, b) => a - b);
    if (sorted.length === 0) return 'no days';
    if (sorted.length === 7) return 'every day';
    const run = sorted.length > 2 && sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
    return run ? `${SHORT[sorted[0]]}-${SHORT[sorted[sorted.length - 1]]}` : sorted.map((d) => SHORT[d]).join(', ');
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;