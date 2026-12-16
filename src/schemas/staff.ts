// Form checks for the staff screens. The backend checks everything again.
import { z } from 'zod';

const password = z.string().min(12, 'At least 12 characters').max(128, 'At most 128 characters');

// Login: only "not empty". We do not tell a person which part is wrong.
export const loginSchema = z.object({
    username: z.string().trim().min(1, 'Enter your username'),
    password: z.string().min(1, 'Enter your password'),
});

export const codeSchema = z.object({
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

export const shopSchema = z.object({
    shop: z
        .string()
        .trim()
        .min(1, 'Enter the shop domain')
        .refine(
            (text) => /^[a-z0-9][a-z0-9-]*(\.myshopify\.com)?$/i.test(text.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')),
            'Use a name like my-store or my-store.myshopify.com',
        ),
});

export const newStaffSchema = z.object({
    username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9][a-z0-9._-]{2,49}$/, '3 to 50 characters: letters, numbers, dot, dash or underscore. Start with a letter or number.'),
    password,
    role: z.enum(['support', 'admin']),
});

export const newPasswordSchema = z.object({ password });

export const digitsOnly = (text: string) => text.replace(/\D/g, '').slice(0, 6);