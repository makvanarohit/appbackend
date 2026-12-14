// ============================================
// StaffCard
// The centered white card that the login screens share.
// ============================================

import type { ReactNode } from 'react';

interface StaffCardProps {
    heading: string;
    description?: string;
    children: ReactNode;
}

const StaffCard = ({ heading, description, children }: StaffCardProps) => {
    return (
        <s-stack alignItems="center" justifyContent="center" minBlockSize="100%" padding="large-500">
            <s-box background="base" border="base" borderRadius="large" padding="base" inlineSize="500px">
                <s-stack gap="base">
                    <s-stack gap="small-200">
                        <s-heading>{heading}</s-heading>
                        {description && <s-paragraph>{description}</s-paragraph>}
                    </s-stack>
                    {children}
                </s-stack>
            </s-box>
        </s-stack>
    );
};

export default StaffCard;