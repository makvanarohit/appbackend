// ============================================
// Error Screen
// Shown when the app cannot start: App Bridge fails to
// initialize (missing config, bad host param, ...) or
// GET /api/store fails. "Try again" is shown only when
// the caller gives an onRetry function.
// ============================================

interface ErrorScreenProps {
  message: string;
  onRetry?: () => void;
}

const ErrorScreen = ({ message, onRetry }: ErrorScreenProps) => {
  return (
    <s-page heading="Something went wrong" inlineSize="small">
      <s-section>
        <s-banner heading="Unable to load app" tone="critical">
          {message}
          {onRetry && (
            <s-button slot="secondary-actions" variant="secondary" onClick={onRetry}>
              Try again
            </s-button>
          )}
        </s-banner>
      </s-section>
    </s-page>
  );
};

export default ErrorScreen;