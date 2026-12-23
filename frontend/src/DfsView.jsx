// Visualizes the DFS recursion stack as moves are explored
const containerStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
};

const metaRowStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  fontSize: "0.82rem",
  color: "var(--text-muted)",
  fontFamily: "var(--font-mono)",
};

const stackBoxStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  minHeight: "140px",
  maxHeight: "240px",
  overflowY: "auto",
  padding: "10px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const itemStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "6px 10px",
  borderRadius: "6px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.85rem",
  fontWeight: 600,
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  color: "var(--text-main)",
};

const topItemStyle = {
  ...itemStyle,
  borderColor: "var(--accent-blue)",
  backgroundColor: "rgba(59, 130, 246, 0.16)",
};

function DfsView({ events = [], stepIndex = null }) {
  if (!events || events.length === 0) {
    return (
      <div style={containerStyle}>
        <p>Run the DFS solver to see its search stack and depth changes.</p>
      </div>
    );
  }

  const safeIndex =
    stepIndex === null
      ? events.length - 1
      : Math.max(0, Math.min(stepIndex, events.length - 1));
  const currentEvent = events[safeIndex];
  const stackItems = currentEvent && Array.isArray(currentEvent.stack) ? currentEvent.stack : [];
  const depth = currentEvent && typeof currentEvent.depth === "number" ? currentEvent.depth : stackItems.length;

  // Show the deepest move (top of DFS stack) first
  const topToBottom = [...stackItems].reverse();

  return (
    <div style={containerStyle}>
      <div style={metaRowStyle}>
        <span>
          Step {safeIndex + 1} / {events.length}
        </span>
        <span>Depth: {depth}</span>
      </div>

      <div style={stackBoxStyle} aria-label="DFS search stack">
        {topToBottom.length === 0 ? (
          <p style={{ textAlign: "center", margin: "auto 0" }}>DFS stack is empty</p>
        ) : (
          topToBottom.map((move, idx) => {
            const isTop = idx === 0;
            const level = stackItems.length - idx;
            return (
              <div key={`${level}-${move}`} style={isTop ? topItemStyle : itemStyle}>
                <span>{move}</span>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  {isTop ? `TOP (d=${level})` : `d=${level}`}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default DfsView;
