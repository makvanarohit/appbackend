// Checks for staff and support requests. The messages are the ones the frontend shows.
import { z } from 'zod';
import { isValidUsername, normalizeUsername, USERNAME_RULE_MESSAGE } from './staff.model';
import { checkPasswordPolicy } from '../services/password.service';
import { SHOP_HOST_PATTERN } from '../services/shopify-auth.service';

const policy = (password: string, ctx: z.RefinementCtx) => {
    const problem = checkPasswordPolicy(password);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
};

export const loginBody = z.object({
    username: z.string().min(1).max(100),
    password: z.string().min(1).max(256),
});
export const LOGIN_BODY_MESSAGE = 'Username and password are required';

// A missing or wrong code is not a request error: it counts as a wrong try (so it is also locked after 5).
export const codeBody = z.object({ code: z.string().trim() }).catch({ code: '' });

export const createUserBody = z.object({
    username: z
        .string({ error: `${USERNAME_RULE_MESSAGE}.` })
        .transform(normalizeUsername)
        .refine(isValidUsername, `${USERNAME_RULE_MESSAGE}.`),
    password: z.string({ error: 'Password is required' }).superRefine(policy),
    role: z.enum(['support', 'admin'], { error: 'Role must be "support" or "admin"' }),
});

export const userIdParam = z.coerce
    .number({ error: 'Invalid user id' })
    .refine((id) => Number.isSafeInteger(id) && id > 0, 'Invalid user id');

export const updateUserBody = z
    .object({
        status: z.enum(['active', 'disabled'], { error: 'Status must be "active" or "disabled"' }).optional(),
        password: z.string({ error: 'Password must be text' }).superRefine(policy).optional(),
        resetTwoFactor: z.literal(true, { error: 'resetTwoFactor must be true' }).optional(),
    })
    .refine(
        (body) => [body.status, body.password, body.resetTwoFactor].filter((v) => v !== undefined).length === 1,
        'Send exactly one of: status, password, resetTwoFactor',
    );

const BAD_DOMAIN = 'Enter the shop domain, for example my-store.myshopify.com';

// my-store, My-Store.myshopify.com and https://my-store.myshopify.com/admin all mean the same shop.
function cleanShopDomain(raw: string): string {
    let value = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
    if (value !== '' && !value.includes('.')) value = `${value}.myshopify.com`;
    return value;
}

export const openStoreBody = z.object({
    shopDomain: z
        .string({ error: BAD_DOMAIN })
        .max(255, BAD_DOMAIN)
        .transform(cleanShopDomain)
        .refine((domain) => SHOP_HOST_PATTERN.test(domain), BAD_DOMAIN),
});