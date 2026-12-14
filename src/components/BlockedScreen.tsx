// ============================================
// Blocked Screen
// Shown when the app is opened outside Shopify Admin and nobody is allowed in:
// no support session, or the staff panel is turned off (VITE_ENABLE_STAFF_PANEL=false).
// There is deliberately NO login form here.
// ============================================

const BlockedScreen = () => {
    return (
        <s-page heading="Please open this app from Shopify admin" inlineSize="small">
            <s-section>
                <s-banner heading="This page cannot be opened here" tone="info">
                    Please open this app from Shopify admin.
                </s-banner>
            </s-section>
        </s-page>
    );
};

export default BlockedScreen;