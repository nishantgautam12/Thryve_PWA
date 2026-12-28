import { AlertCircleIcon, RefreshIcon, ThryveWordmark } from "../icons/Icons";
import { useReconnect } from "../../lib/useOnline";

export function FeedbackState({
  title,
  message,
  retry,
  action,
}: {
  title: string;
  message: string;
  retry?: () => void;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <main className="feedback-page">
      <ThryveWordmark />
      <div className="feedback-body">
        <span className="feedback-icon" aria-hidden="true">
          <AlertCircleIcon size={24} />
        </span>
        <h1>{title}</h1>
        <p>{message}</p>
        {retry ? (
          <button className="primary-button full-width" type="button" onClick={retry}>
            <RefreshIcon size={16} />
            <span>Try Again</span>
          </button>
        ) : null}
        {action ? (
          <button className="text-button full-width" type="button" onClick={action.onClick}>
            {action.label}
          </button>
        ) : null}
      </div>
    </main>
  );
}

/** For failed loads that are safe to repeat: also retries when the connection returns. */
export function LoadErrorState(props: { title: string; message: string; retry: () => void }) {
  useReconnect(props.retry);
  return <FeedbackState {...props} />;
}
