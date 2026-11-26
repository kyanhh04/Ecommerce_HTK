export function StatePanel({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="state-panel" role="status">
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
  );
}
