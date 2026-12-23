"use client";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card" style={{ maxWidth: 600, margin: "40px auto" }}>
      <h2>Something went wrong</h2>
      <p className="small muted">{error.message}</p>
      <button onClick={() => location.reload()}>Reload</button> <button onClick={reset} style={{ background: "#777" }}>Retry</button>
    </div>
  );
}
