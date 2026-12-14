// ============================================
// StaffOpenStore  (/staff/open)
// A staff member types a shop domain and clicks Open ("Open as merchant", README section 7).
//   POST /internal/support/sessions { shopDomain } -> { shopDomain, token, expiresAt, canEdit }
// The answer is saved in sessionStorage ("support-session") and the app goes to "/" in the SAME tab
// with a full page load. NonEmbeddedApp then sees the support session and shows SupportApp.
// The token is never put in an address, in localStorage or in a log.
// ============================================

import { useState } from 'react';
import type { FormEvent } from 'react';
import { goTo } from '@/lib/navigation';
import { openStore } from '@/lib/staffApi';
import { saveSupportSession } from '@/lib/supportSession';

type FieldEvent = Event & { currentTarget: HTMLElementTagNameMap['s-text-field'] };

const StaffOpenStore = () => {
    const [shop, setShop] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const shopDomain = shop.trim();
        if (!shopDomain) return;

        setIsSubmitting(true);
        setError(null);
        try {
            const answer = await openStore(shopDomain);
            saveSupportSession({
                token: answer.token,
                shopDomain: answer.shopDomain,
                expiresAt: answer.expiresAt,
                canEdit: answer.canEdit,
            });
            // A full page load: the app starts again and picks the support mode.
            goTo('/');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not open this shop');
            setIsSubmitting(false);
        }
    };

    return (
        <s-section heading="Open a shop">
            <form onSubmit={handleSubmit}>
                <s-stack gap="base">
                    <s-paragraph>
                        Type the shop domain, for example my-store.myshopify.com. The shop opens in this tab, as the
                        merchant sees it.
                    </s-paragraph>

                    <s-text-field
                        label="Shop domain"
                        name="shopDomain"
                        placeholder="my-store.myshopify.com"
                        value={shop}
                        onInput={(event: FieldEvent) => setShop(event.currentTarget.value ?? '')}
                        disabled={isSubmitting}
                    ></s-text-field>

                    {error && (
                        <s-banner tone="critical" heading="Could not open this shop">
                            {error}
                        </s-banner>
                    )}

                    <s-stack direction="inline">
                        <s-button type="submit" variant="primary" loading={isSubmitting} disabled={!shop.trim()}>
                            Open
                        </s-button>
                    </s-stack>
                </s-stack>
            </form>
        </s-section>
    );
};

export default StaffOpenStore;