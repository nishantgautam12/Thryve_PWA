import { MirrorMark } from "../brand/Mirror";
import { ThryveWordmark } from "../icons/Icons";
import { useReconnect } from "../../lib/useOnline";

export function FeedbackState({
  title,
  message,
  retry,
  action,
  lit = false,
}: {
  title: string;
  message: string;
  retry?: () => void;
  action?: { label: string; onClick: () => void };
  /** Lights the mark, for messages that aren't about something going wrong. */
  lit?: boolean;
}) {
  return (
    <main className="feedback-page">
      <ThryveWordmark />
      <div className="feedback-body reveal">
        <MirrorMark lit={lit} />
        <h1>{title}</h1>
        <p>{message}</p>
        {retry || action ? (
          <div className="action-stack">
            {retry ? (
              <button className="primary-button full-width" type="button" onClick={retry}>
                Try Again
              </button>
            ) : null}
            {action ? (
              <button
                className={`${retry ? "text-button" : "primary-button"} full-width`}
                type="button"
                onClick={action.onClick}
              >
                {action.label}
              </button>
            ) : null}
          </div>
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
