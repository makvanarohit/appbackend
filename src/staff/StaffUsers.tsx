// ============================================
// StaffUsers  (/staff/users, admin only)
// The staff list and the actions on it (README sections 6 and 8):
//   GET   /internal/staff/users       the list
//   POST  /internal/staff/users       create { username, password, role }
//   PATCH /internal/staff/users/:id   exactly ONE of { status } | { password } | { resetTwoFactor: true }
// The backend refuses a "support" user with 403, so the menu link and this page are hidden for them,
// but that is only for a clean screen. The messages (password too short, username taken, "You cannot
// disable your own account", ...) come from the backend and are shown as they are.
// ============================================

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createStaffUser, listStaffUsers, updateStaffUser } from '@/lib/staffApi';
import type { StaffChange } from '@/lib/staffApi';
import { getStaffSession } from '@/lib/staffSession';
import type { StaffRole, StaffUser } from '@/types/store';

type FieldEvent = Event & { currentTarget: HTMLElementTagNameMap['s-text-field'] };
type PasswordEvent = Event & { currentTarget: HTMLElementTagNameMap['s-password-field'] };
type SelectEvent = Event & { currentTarget: HTMLElementTagNameMap['s-select'] };

const errorText = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong');

const StaffUsers = () => {
    const me = getStaffSession();

    const [users, setUsers] = useState<StaffUser[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [message, setMessage] = useState<{ tone: 'critical' | 'success'; text: string } | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    // Create form
    const [newUsername, setNewUsername] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newRole, setNewRole] = useState<StaffRole>('support');
    const [isCreating, setIsCreating] = useState(false);

    // "New password" form for one user
    const [passwordFor, setPasswordFor] = useState<StaffUser | null>(null);
    const [passwordValue, setPasswordValue] = useState('');

    const reload = useCallback(async () => {
        try {
            const answer = await listStaffUsers();
            setUsers(answer.users);
            setLoadError(null);
        } catch (err) {
            setLoadError(errorText(err));
        }
    }, []);

    useEffect(() => {
        let ignore = false;
        listStaffUsers()
            .then((answer) => {
                if (!ignore) setUsers(answer.users);
            })
            .catch((err: unknown) => {
                if (!ignore) setLoadError(errorText(err));
            });
        return () => {
            ignore = true;
        };
    }, []);

    const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setIsCreating(true);
        setMessage(null);
        try {
            const { user } = await createStaffUser({ username: newUsername.trim(), password: newPassword, role: newRole });
            setNewUsername('');
            setNewPassword('');
            // Reload first, so the message never shows before the new row is in the list.
            await reload();
            setMessage({
                tone: 'success',
                text: `${user.username} was created. Give them the first password through a safe channel. They set up 2FA at the first login.`,
            });
        } catch (err) {
            setMessage({ tone: 'critical', text: errorText(err) });
        } finally {
            setIsCreating(false);
        }
    };

    // Runs one change on one user, then shows the result and reloads the list.
    const change = async (user: StaffUser, body: StaffChange, done: string) => {
        setBusyId(user.staffId);
        setMessage(null);
        try {
            await updateStaffUser(user.staffId, body);
            // Reload first, so the message never shows before the list is up to date.
            await reload();
            setMessage({ tone: 'success', text: done });
            return true;
        } catch (err) {
            setMessage({ tone: 'critical', text: errorText(err) });
            return false;
        } finally {
            setBusyId(null);
        }
    };

    const isMe = (user: StaffUser) => user.username === me?.username;
    // Changing your OWN password or 2FA ends all your logins, including this one.
    const selfWarning = (user: StaffUser) => (isMe(user) ? '\n\nThis is your own account: you will be logged out.' : '');

    const handleDisable = (user: StaffUser) => {
        if (!window.confirm(`Disable ${user.username}? Their open sessions stop on the next click.`)) return;
        void change(user, { status: 'disabled' }, `${user.username} was disabled.`);
    };

    const handleEnable = (user: StaffUser) => {
        void change(user, { status: 'active' }, `${user.username} was enabled.`);
    };

    const handleResetTwoFactor = (user: StaffUser) => {
        if (!window.confirm(`Reset the 2FA of ${user.username}? They must set it up again at the next login.${selfWarning(user)}`)) return;
        void change(user, { resetTwoFactor: true }, `The 2FA of ${user.username} was reset.`);
    };

    const handleSavePassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!passwordFor) return;
        const ok = await change(passwordFor, { password: passwordValue }, `A new password was set for ${passwordFor.username}.`);
        if (ok) {
            setPasswordFor(null);
            setPasswordValue('');
        }
    };

    if (loadError) {
        return (
            <s-section heading="Staff">
                <s-banner tone="critical" heading="Could not load the staff list">
                    {loadError}
                </s-banner>
            </s-section>
        );
    }

    if (!users) {
        return (
            <s-section heading="Staff">
                <s-text color="subdued">Loading…</s-text>
            </s-section>
        );
    }

    return (
        <s-stack gap="base">
            {message && (
                <s-banner tone={message.tone} heading={message.tone === 'success' ? 'Done' : 'Could not do that'}>
                    {message.text}
                </s-banner>
            )}

            <s-section heading="Staff">
                <s-table>
                    <s-table-header-row>
                        <s-table-header>Username</s-table-header>
                        <s-table-header>Role</s-table-header>
                        <s-table-header>Status</s-table-header>
                        <s-table-header>2FA</s-table-header>
                        <s-table-header>Locked</s-table-header>
                        <s-table-header>Created</s-table-header>
                        <s-table-header>Actions</s-table-header>
                    </s-table-header-row>
                    <s-table-body>
                        {users.map((user) => (
                            <s-table-row key={user.staffId}>
                                <s-table-cell>{user.username}</s-table-cell>
                                <s-table-cell>{user.role}</s-table-cell>
                                <s-table-cell>
                                    <s-badge tone={user.status === 'active' ? 'success' : 'critical'}>{user.status}</s-badge>
                                </s-table-cell>
                                <s-table-cell>{user.totpEnabled ? 'on' : 'not set up'}</s-table-cell>
                                <s-table-cell>{user.isLocked ? 'locked' : '-'}</s-table-cell>
                                <s-table-cell>{user.createdAt.slice(0, 10)}</s-table-cell>
                                <s-table-cell>
                                    <s-stack direction="inline" gap="small-200">
                                        {user.status === 'active' ? (
                                            <s-button
                                                variant="tertiary"
                                                tone="critical"
                                                disabled={busyId === user.staffId || isMe(user)}
                                                onClick={() => handleDisable(user)}
                                            >
                                                Disable
                                            </s-button>
                                        ) : (
                                            <s-button variant="tertiary" disabled={busyId === user.staffId} onClick={() => handleEnable(user)}>
                                                Enable
                                            </s-button>
                                        )}
                                        <s-button
                                            variant="tertiary"
                                            disabled={busyId === user.staffId}
                                            onClick={() => {
                                                setPasswordFor(user);
                                                setPasswordValue('');
                                                setMessage(null);
                                            }}
                                        >
                                            New password
                                        </s-button>
                                        <s-button
                                            variant="tertiary"
                                            disabled={busyId === user.staffId}
                                            onClick={() => handleResetTwoFactor(user)}
                                        >
                                            Reset 2FA
                                        </s-button>
                                    </s-stack>
                                </s-table-cell>
                            </s-table-row>
                        ))}
                    </s-table-body>
                </s-table>
            </s-section>

            {passwordFor && (
                <s-section heading={`New password for ${passwordFor.username}`}>
                    <form onSubmit={handleSavePassword}>
                        <s-stack gap="base">
                            {isMe(passwordFor) && <s-text color="subdued">This is your own account: you will be logged out.</s-text>}
                            <s-password-field
                                label="New password"
                                name="newPassword"
                                autocomplete="new-password"
                                value={passwordValue}
                                onInput={(event: PasswordEvent) => setPasswordValue(event.currentTarget.value ?? '')}
                            ></s-password-field>
                            <s-stack direction="inline" gap="small-200">
                                <s-button type="submit" variant="primary" disabled={!passwordValue || busyId !== null}>
                                    Save password
                                </s-button>
                                <s-button variant="tertiary" onClick={() => setPasswordFor(null)}>
                                    Cancel
                                </s-button>
                            </s-stack>
                        </s-stack>
                    </form>
                </s-section>
            )}

            <s-section heading="Add a staff member">
                <form onSubmit={handleCreate}>
                    <s-stack gap="base">
                        <s-text-field
                            label="Username"
                            name="newUsername"
                            details="3 to 50 characters: lowercase letters, numbers, dot, dash or underscore"
                            value={newUsername}
                            onInput={(event: FieldEvent) => setNewUsername(event.currentTarget.value ?? '')}
                            disabled={isCreating}
                        ></s-text-field>
                        <s-password-field
                            label="First password"
                            name="firstPassword"
                            autocomplete="new-password"
                            details="At least 12 characters. Send it through a safe channel."
                            value={newPassword}
                            onInput={(event: PasswordEvent) => setNewPassword(event.currentTarget.value ?? '')}
                            disabled={isCreating}
                        ></s-password-field>
                        <s-select
                            label="Role"
                            name="role"
                            value={newRole}
                            onChange={(event: SelectEvent) => setNewRole(event.currentTarget.value === 'admin' ? 'admin' : 'support')}
                            disabled={isCreating}
                        >
                            <s-option value="support">support (can only read)</s-option>
                            <s-option value="admin">admin (can also change data and manage staff)</s-option>
                        </s-select>
                        <s-stack direction="inline">
                            <s-button
                                type="submit"
                                variant="primary"
                                loading={isCreating}
                                disabled={!newUsername.trim() || !newPassword}
                            >
                                Add
                            </s-button>
                        </s-stack>
                    </s-stack>
                </form>
            </s-section>
        </s-stack>
    );
};

export default StaffUsers;