// Checks that a storefront request really came from Shopify's App Proxy.
// Shopify adds a "signature" to the query: a hex SHA-256 HMAC of all the other parameters,
// sorted by name, written as name=value (several values joined by commas), joined with NO separator,
// and signed with the app's client secret.
// https://shopify.dev/docs/apps/build/online-store/app-proxies/authenticate-app-proxies
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { SHOP_HOST_PATTERN } from '../services/shopify-auth.service';

const MAX_AGE_SECONDS = 10 * 60;

export interface ProxyRequest extends Request {
    shopDomain?: string;
}

// Exported so the tests can use it.
export function proxySignature(query: URLSearchParams, secret: string): string {
    const grouped = new Map<string, string[]>();
    for (const [key, value] of query) {
        if (key === 'signature') continue;
        grouped.set(key, [...(grouped.get(key) ?? []), value]);
    }
    const payload = [...grouped.keys()]
        .sort()
        .map((key) => `${key}=${(grouped.get(key) as string[]).join(',')}`)
        .join('');
    return createHmac('sha256', secret).update(payload).digest('hex');
}

function sameHex(a: string, b: string): boolean {
    const left = Buffer.from(a, 'utf8');
    const right = Buffer.from(b, 'utf8');
    return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyAppProxy(req: ProxyRequest, res: Response, next: NextFunction): void {
    const query = new URL(req.originalUrl, 'http://localhost').searchParams;
    const signature = query.get('signature');
    const shop = query.get('shop');
    const timestamp = Number(query.get('timestamp'));
    const age = Math.floor(Date.now() / 1000) - timestamp;

    const valid =
        signature !== null &&
        shop !== null &&
        SHOP_HOST_PATTERN.test(shop) &&
        sameHex(signature, proxySignature(query, env.shopifyClientSecret)) &&
        // The timestamp is signed too, so an old copy of a request stops working.
        Number.isFinite(age) && age >= -60 && age <= MAX_AGE_SECONDS;

    if (!valid) {
        res.status(401).json({ error: 'Invalid signature' });
        return;
    }
    // The shop comes from the SIGNED query, so it can be trusted.
    req.shopDomain = shop as string;
    next();
}