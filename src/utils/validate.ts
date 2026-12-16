// One way to check request data with zod. Use it for every body, query and parameter.
import type { Response } from 'express';
import type { z } from 'zod';

// Returns the checked data, or sends 400 and returns null.
//   error  : `summary` if given, otherwise the first problem
//   fields : every problem, with its field name
export function check<T extends z.ZodType>(
    schema: T,
    value: unknown,
    res: Response,
    summary?: string,
): z.infer<T> | null {
    const result = schema.safeParse(value);
    if (result.success) return result.data;

    res.status(400).json({
        error: summary ?? result.error.issues[0]?.message ?? 'Invalid request',
        fields: result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    });
    return null;
}