// ============================================
// StaffTwoFactor  (/staff/2fa)
// The user set up 2FA before. The password was right (the backend keeps a 5-minute "password was
// right" cookie). Now: the 6-digit code from the authenticator app -> POST /internal/staff/2fa/verify.
// Messages come from the backend: "Wrong code", "This code was already used. Wait for the next code.",
// "Too many wrong tries. Please try again later." When the 5-minute step ended, go back to the login.
// ============================================

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isLoginStepEnded, verifyTwoFactor } from '@/lib/staffApi';
import { saveStaffSession } from '@/lib/staffSession';
import { AuthCard } from '@/staff/StaffLayout';

type FieldEvent = Event & { currentTarget: HTMLElementTagNameMap['s-text-field'] };

const StaffTwoFactor = () => {
    const navigate = useNavigate();
    const [code, setCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (code.length !== 6) return;

        setIsSubmitting(true);
        setError(null);
        try {
            const answer = await verifyTwoFactor(code);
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

    return (
        <AuthCard heading="Enter your code">
            <form onSubmit={handleSubmit}>
                <s-stack gap="base">
                    <s-paragraph>Type the 6-digit code from your authenticator app.</s-paragraph>

                    <s-text-field
                        label="6-digit code"
                        name="code"
                        autocomplete="one-time-code"
                        maxLength={6}
                        value={code}
                        onInput={(event: FieldEvent) => setCode((event.currentTarget.value ?? '').replace(/\D/g, '').slice(0, 6))}
                        disabled={isSubmitting}
                    ></s-text-field>

                    {error && (
                        <s-banner tone="critical" heading="Could not log in">
                            {error}
                        </s-banner>
                    )}

                    <s-stack direction="inline" gap="small-200">
                        <s-button type="submit" variant="primary" loading={isSubmitting} disabled={code.length !== 6}>
                            Continue
                        </s-button>
                        <s-button variant="tertiary" onClick={() => navigate('/staff/login')} disabled={isSubmitting}>
                            Back to login
                        </s-button>
                    </s-stack>
                </s-stack>
            </form>
        </AuthCard>
    );
};

export default StaffTwoFactor;