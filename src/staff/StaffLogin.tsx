// ============================================
// StaffLogin  (/staff/login)
// Username + password -> POST /internal/staff/login. The answer says what comes next:
//   setup  -> /staff/setup-2fa  (QR picture and the first code)
//   verify -> /staff/2fa        (the 6-digit code)
//   done   -> /staff/open       (only on a local computer where 2FA is turned off)
// A wrong password, an unknown user, a disabled user and a locked account all get the SAME message
// from the backend, on purpose.
// ============================================

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useFormFields } from '@/hooks/useFormFields';
import { login } from '@/lib/staffApi';
import { getStaffSession, saveStaffSession } from '@/lib/staffSession';
import { loginSchema } from '@/schemas/staff';
import type { z } from 'zod';
import { AuthCard } from '@/staff/StaffLayout';

type LoginForm = z.infer<typeof loginSchema>;

const StaffLogin = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const form = useForm<LoginForm>({
        resolver: zodResolver(loginSchema),
        defaultValues: { username: '', password: '' },
    });
    const field = useFormFields(form);
    const [error, setError] = useState<string | null>(null);
    const { isSubmitting } = form.formState;

    // Already logged in.
    if (getStaffSession()) return <Navigate to="/staff/open" replace />;

    const sessionEnded = params.get('reason') === 'expired';

    const submit = form.handleSubmit(async ({ username, password }) => {
        setError(null);
        try {
            const answer = await login(username, password);
            if (answer.next === 'setup') {
                navigate('/staff/setup-2fa');
            } else if (answer.next === 'verify') {
                navigate('/staff/2fa');
            } else if (answer.username && answer.role && answer.expiresAt) {
                saveStaffSession({ username: answer.username, role: answer.role, expiresAt: answer.expiresAt });
                navigate('/staff/open');
            } else {
                setError('The server sent an answer this page does not understand.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not log in');
        }
    });

    return (
        <AuthCard heading="Staff login">
            <form onSubmit={(event) => void submit(event)}>
                <s-stack gap="base">
                    {sessionEnded && !error && (
                        <s-banner tone="warning" heading="Session ended">
                            Your session ended. Please log in again.
                        </s-banner>
                    )}
                    <s-text-field label="Username" name="username" autocomplete="username"
                        disabled={isSubmitting} {...field('username')}></s-text-field>
                    <s-password-field label="Password" name="password" autocomplete="current-password"
                        disabled={isSubmitting} {...field('password')}></s-password-field>
                    {error && (
                        <s-banner tone="critical" heading="Could not log in">
                            {error}
                        </s-banner>
                    )}
                    <s-button type="submit" variant="primary" loading={isSubmitting}>
                        Log in
                    </s-button>
                </s-stack>
            </form>
        </AuthCard>
    );
};

export default StaffLogin;