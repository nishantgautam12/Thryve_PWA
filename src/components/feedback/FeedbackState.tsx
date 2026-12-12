import { AlertCircleIcon, RefreshIcon, ThryveLogoMark } from "../icons/Icons";

export function FeedbackState({
  title,
  message,
  retry,
}: {
  title: string;
  message: string;
  retry?: () => void;
}) {
  return (
    <main className="feedback-page">
      <div className="feedback-card">
        <div className="feedback-mark" aria-hidden="true">
          <ThryveLogoMark size={22} />
          <span className="feedback-brand">Thryve</span>
        </div>
        <div className="feedback-icon" aria-hidden="true">
          <AlertCircleIcon size={24} />
        </div>
        <h1>{title}</h1>
        <p>{message}</p>
        {retry ? (
          <button className="primary-button full-width" type="button" onClick={retry}>
            <RefreshIcon size={16} />
            <span>Try Again</span>
          </button>
        ) : null}
      </div>
    </main>
  );
}
