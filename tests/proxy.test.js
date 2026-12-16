// Run: npm test   (needs no database: only the signature check)
const test = require('node:test');
const assert = require('node:assert');
const { proxySignature } = require('../dist/middleware/verify-app-proxy');

const sign = (query, secret) => proxySignature(new URLSearchParams(query), secret);

test('signature ignores order and the signature itself', () => {
    const a = sign('shop=a.myshopify.com&timestamp=1&path_prefix=%2Fapps%2Fx', 's');
    const b = sign('timestamp=1&path_prefix=%2Fapps%2Fx&shop=a.myshopify.com&signature=zzz', 's');
    assert.strictEqual(a, b);
    assert.match(a, /^[0-9a-f]{64}$/);
});
test('a changed value or a different secret gives another signature', () => {
    const a = sign('shop=a.myshopify.com&timestamp=1', 's');
    assert.notStrictEqual(a, sign('shop=b.myshopify.com&timestamp=1', 's'));
    assert.notStrictEqual(a, sign('shop=a.myshopify.com&timestamp=1', 'other'));
});
test('several values of one name are joined with a comma, and parts have no separator', () => {
    const { createHmac } = require('node:crypto');
    const expected = createHmac('sha256', 's').update('extra=1,2shop=a.myshopify.com').digest('hex');
    assert.strictEqual(sign('shop=a.myshopify.com&extra=1&extra=2', 's'), expected);
});