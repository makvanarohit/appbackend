// ============================================
// StaffTwoFactor  (/staff/2fa)
// The user set up 2FA before. The password was right (the backend keeps a 5-minute "password was
// right" cookie). Now: the 6-digit code from the authenticator app -> POST /internal/staff/2fa/verify.
// Messages come from the backend: "Wrong code", "This code was already used. Wait for the next code.",
// "Too many wrong tries. Please try again later." When the 5-minute step ended, go back to the login.
// ============================================

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { useFormFields } from '@/hooks/useFormFields';
import { isLoginStepEnded, verifyTwoFactor } from '@/lib/staffApi';
import { saveStaffSession } from '@/lib/staffSession';
import { codeSchema, digitsOnly } from '@/schemas/staff';
import { AuthCard } from '@/staff/StaffLayout';

const StaffTwoFactor = () => {
    const navigate = useNavigate();
    const form = useForm<{ code: string }>({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
    const field = useFormFields(form);
    const [error, setError] = useState<string | null>(null);
    const { isSubmitting } = form.formState;

    const submit = form.handleSubmit(async ({ code }) => {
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
            form.reset({ code: '' });
        }
    });

    return (
        <AuthCard heading="Enter your code">
            <form onSubmit={(event) => void submit(event)}>
                <s-stack gap="base">
                    <s-paragraph>Type the 6-digit code from your authenticator app.</s-paragraph>
                    <s-text-field label="6-digit code" name="code" autocomplete="one-time-code" maxLength={6}
                        disabled={isSubmitting} {...field('code', digitsOnly)}></s-text-field>
                    {error && (
                        <s-banner tone="critical" heading="Could not log in">
                            {error}
                        </s-banner>
                    )}
                    <s-stack direction="inline" gap="small-200">
                        <s-button type="submit" variant="primary" loading={isSubmitting}>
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