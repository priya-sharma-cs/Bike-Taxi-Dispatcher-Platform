export function Spinner({ size = 16 }) {
  return <span className="spinner" style={{ width: size, height: size }} aria-hidden="true" />;
}

export function LoadingBlock({ label = 'Loading...' }) {
  return (
    <div className="loading-block">
      <Spinner size={18} />
      <span>{label}</span>
    </div>
  );
}
