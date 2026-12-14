// ============================================
// StaffSetupTwoFactor  (/staff/setup-2fa)
// The first login of a staff member. Shows the QR picture and the key, and asks for the first code.
//   POST /internal/staff/2fa/setup    -> { qrCodeDataUrl, secret }
//   POST /internal/staff/2fa/confirm  -> logged in
//
// IMPORTANT: every call to .../2fa/setup makes a NEW secret and kills the old one. React StrictMode
// runs effects twice in development, so the call is kept in a ref and made ONCE per screen. Without
// that, the QR picture on the screen could belong to the first call while the backend keeps the
// second secret, and the code would always be "Wrong code".
// ============================================

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { confirmTwoFactor, isLoginStepEnded, setupTwoFactor } from '@/lib/staffApi';
import type { TwoFactorSetup } from '@/lib/staffApi';
import { saveStaffSession } from '@/lib/staffSession';
import { AuthCard } from '@/staff/StaffLayout';

type FieldEvent = Event & { currentTarget: HTMLElementTagNameMap['s-text-field'] };

const StaffSetupTwoFactor = () => {
    const navigate = useNavigate();
    const setupCall = useRef<Promise<TwoFactorSetup> | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [code, setCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showKey, setShowKey] = useState(false);
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

    useEffect(() => {
        let ignore = false;

        // One call per screen (and per "Try again"), even when React runs this effect twice.
        setupCall.current ??= setupTwoFactor();
        setupCall.current
            .then((loaded) => {
                if (!ignore) setSetup(loaded);
            })
            .catch((err: unknown) => {
                if (ignore) return;
                if (isLoginStepEnded(err)) {
                    navigate('/staff/login');
                    return;
                }
                setLoadError(err instanceof Error ? err.message : 'Could not start the setup');
            });

        return () => {
            ignore = true;
        };
    }, [attempt, navigate]);

    const retry = () => {
        setupCall.current = null;
        setLoadError(null);
        setAttempt((n) => n + 1);
    };

    const copyKey = async (secret: string) => {
        try {
            await navigator.clipboard.writeText(secret);
            setCopyState('copied');
        } catch {
            setCopyState('failed');
        }
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (code.length !== 6) return;

        setIsSubmitting(true);
        setError(null);
        try {
            const answer = await confirmTwoFactor(code);
            saveStaffSession({ username: answer.username, role: answer.role, expiresAt: answer.expiresAt });
            navigate('/staff/open');
        } catch (err) {
            if (isLoginStepEnded(err)) {
                navigate('/staff/login');
                return;
            }
            setError(err instanceof Error ? err.message : 'Could not check the code');
            setCode('');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loadError) {
        return (
            <AuthCard heading="Set up two-step login">
                <s-banner tone="critical" heading="Could not start the setup">
                    {loadError}
                </s-banner>
                <s-stack direction="inline" gap="small-200">
                    <s-button variant="primary" icon="refresh" onClick={retry}>
                        Try again
                    </s-button>
                    <s-button variant="tertiary" icon="arrow-left" onClick={() => navigate('/staff/login')}>
                        Back to login
                    </s-button>
                </s-stack>
            </AuthCard>
        );
    }

    if (!setup) {
        return (
            <AuthCard heading="Set up two-step login">
                <s-stack alignItems="center" gap="small-200" padding="large">
                    <s-spinner accessibilityLabel="Loading the QR code" size="large" />
                    <s-text color="subdued">Making your QR code…</s-text>
                </s-stack>
            </AuthCard>
        );
    }

    // Groups of 4 letters are easier to type. Copy still uses the key without spaces.
    const groupedKey = setup.secret.match(/.{1,4}/g)?.join(' ') ?? setup.secret;

    return (
        <AuthCard heading="Set up two-step login">
            <s-paragraph color="subdued">You only do this once. It keeps your staff account safe.</s-paragraph>
            <s-divider />

            <form onSubmit={handleSubmit}>
                <s-stack gap="large">
                    {/* Step 1 */}
                    <s-stack gap="small-200">
                        <s-heading>1. Scan the QR code</s-heading>
                        <s-paragraph>
                            Open an authenticator app (Google Authenticator, Authy or 1Password) and scan this code.
                        </s-paragraph>

                        <s-stack alignItems="center" gap="small-200">
                            <s-box border="base" borderRadius="base" padding="small-200" inlineSize="150px">
                                <s-image src={setup.qrCodeDataUrl} alt="QR code for your authenticator app" inlineSize="fill" />
                            </s-box>
                            <s-button variant="tertiary" icon="key" onClick={() => setShowKey((shown) => !shown)}>
                                {showKey ? 'Hide setup key' : "Can't scan? Show setup key"}
                            </s-button>
                        </s-stack>

                        {showKey && (
                            <s-box background="subdued" borderRadius="base" padding="base">
                                <s-stack gap="small-200">
                                    <s-text color="subdued">Choose &quot;Enter a setup key&quot; in your app, then type:</s-text>
                                    <s-text type="strong">{groupedKey}</s-text>
                                    <s-stack direction="inline">
                                        <s-button
                                            icon={copyState === 'copied' ? 'check' : 'clipboard'}
                                            onClick={() => void copyKey(setup.secret)}
                                        >
                                            {copyState === 'copied' ? 'Copied' : 'Copy key'}
                                        </s-button>
                                    </s-stack>
                                    {copyState === 'failed' && (
                                        <s-text tone="critical">Could not copy. Please type the key.</s-text>
                                    )}
                                </s-stack>
                            </s-box>
                        )}
                    </s-stack>

                    {/* Step 2 */}
                    <s-stack gap="small-200">
                        <s-heading>2. Enter the 6-digit code</s-heading>
                        <s-text-field
                            label="Code from your app"
                            icon="lock"
                            name="code"
                            autocomplete="one-time-code"
                            maxLength={6}
                            value={code}
                            error={error ?? undefined}
                            onInput={(event: FieldEvent) =>
                                setCode((event.currentTarget.value ?? '').replace(/\D/g, '').slice(0, 6))
                            }
                            disabled={isSubmitting}
                        ></s-text-field>
                    </s-stack>

                    <s-stack gap="small-200">
                        <s-button
                            type="submit"
                            variant="primary"
                            inlineSize="fill"
                            loading={isSubmitting}
                            disabled={code.length !== 6}
                        >
                            Confirm and log in
                        </s-button>
                        <s-button
                            variant="tertiary"
                            inlineSize="fill"
                            icon="arrow-left"
                            onClick={() => navigate('/staff/login')}
                        >
                            Back to login
                        </s-button>
                    </s-stack>
                </s-stack>
            </form>
        </AuthCard>
    );
};

export default StaffSetupTwoFactor;