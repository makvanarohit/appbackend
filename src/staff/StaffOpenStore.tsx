// ============================================
// StaffOpenStore  (/staff/open)
// A staff member types a shop domain and clicks Open ("Open as merchant", README section 7).
//   POST /internal/support/sessions { shopDomain } -> { shopDomain, token, expiresAt, canEdit }
// The answer is saved in sessionStorage ("support-session") and the app goes to "/" in the SAME tab
// with a full page load. NonEmbeddedApp then sees the support session and shows SupportApp.
// The token is never put in an address, in localStorage or in a log.
// ============================================

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFormFields } from '@/hooks/useFormFields';
import { goTo } from '@/lib/navigation';
import { openStore } from '@/lib/staffApi';
import { saveSupportSession } from '@/lib/supportSession';
import { shopSchema } from '@/schemas/staff';

const StaffOpenStore = () => {
    const form = useForm<{ shop: string }>({ resolver: zodResolver(shopSchema), defaultValues: { shop: '' } });
    const field = useFormFields(form);
    const [error, setError] = useState<string | null>(null);
    const { isSubmitting } = form.formState;

    const submit = form.handleSubmit(async ({ shop }) => {
        setError(null);
        try {
            const answer = await openStore(shop);
            saveSupportSession({
                token: answer.token,
                shopDomain: answer.shopDomain,
                expiresAt: answer.expiresAt,
                canEdit: answer.canEdit,
            });
            // A full page load, so the app starts in the support session.
            goTo('/');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not open this shop');
        }
    });

    return (
        <s-section heading="Open a shop">
            <form onSubmit={(event) => void submit(event)}>
                <s-stack gap="base">
                    <s-paragraph>
                        Type the shop domain, for example my-store.myshopify.com. The shop opens in this tab, as the
                        merchant sees it.
                    </s-paragraph>
                    <s-text-field label="Shop domain" name="shopDomain" placeholder="my-store.myshopify.com"
                        disabled={isSubmitting} {...field('shop')}></s-text-field>
                    {error && (
                        <s-banner tone="critical" heading="Could not open this shop">
                            {error}
                        </s-banner>
                    )}
                    <s-stack direction="inline">
                        <s-button type="submit" variant="primary" loading={isSubmitting}>
                            Open
                        </s-button>
                    </s-stack>
                </s-stack>
            </form>
        </s-section>
    );
};

export default StaffOpenStore;