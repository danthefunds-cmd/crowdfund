export default function ProgressBar({ percent, size = 'md' }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`progress progress-${size}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      aria-label="Amount raised toward goal"
    >
      <div className="progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}
