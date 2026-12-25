import useSafeNavigate from '@/hooks/useSafeNavigate';

// The link above the page title that goes back to Delivery methods.
const BackLink = () => {
    const navigate = useSafeNavigate();
    return (
        <s-link
            slot="breadcrumb-actions"
            href="/delivery"
            onClick={(event: Event) => {
                event.preventDefault();
                navigate('/delivery');
            }}
        >
            Delivery methods
        </s-link>
    );
};

export default BackLink;