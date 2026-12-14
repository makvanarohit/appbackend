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
import type { FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from '@/lib/staffApi';
import { getStaffSession, saveStaffSession } from '@/lib/staffSession';
import { AuthCard } from '@/staff/StaffLayout';

type FieldEvent = Event & { currentTarget: HTMLElementTagNameMap['s-text-field'] };
type PasswordEvent = Event & { currentTarget: HTMLElementTagNameMap['s-password-field'] };

const StaffLogin = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Already logged in: nothing to do here.
    if (getStaffSession()) return <Navigate to="/staff/open" replace />;

    const sessionEnded = params.get('reason') === 'expired';

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!username.trim() || !password) return;

        setIsSubmitting(true);
        setError(null);
        try {
            const answer = await login(username.trim(), password);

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
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AuthCard heading="Staff login">
            <form onSubmit={handleSubmit}>
                <s-stack gap="base">
                    {sessionEnded && !error && (
                        <s-banner tone="warning" heading="Session ended">
                            Your session ended. Please log in again.
                        </s-banner>
                    )}

                    <s-text-field
                        label="Username"
                        name="username"
                        autocomplete="username"
                        value={username}
                        onInput={(event: FieldEvent) => setUsername(event.currentTarget.value ?? '')}
                        disabled={isSubmitting}
                    ></s-text-field>

                    <s-password-field
                        label="Password"
                        name="password"
                        autocomplete="current-password"
                        value={password}
                        onInput={(event: PasswordEvent) => setPassword(event.currentTarget.value ?? '')}
                        disabled={isSubmitting}
                    ></s-password-field>

                    {error && (
                        <s-banner tone="critical" heading="Could not log in">
                            {error}
                        </s-banner>
                    )}

                    <s-button
                        type="submit"
                        variant="primary"
                        loading={isSubmitting}
                        disabled={!username.trim() || !password}
                    >
                        Log in
                    </s-button>
                </s-stack>
            </form>
        </AuthCard>
    );
};

export default StaffLogin;