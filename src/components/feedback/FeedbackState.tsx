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
        <div className="feedback-icon" aria-hidden="true">!</div>
        <h1>{title}</h1>
        <p>{message}</p>
        {retry ? <button className="primary-button" type="button" onClick={retry}>Try Again</button> : null}
      </div>
    </main>
  );
}
