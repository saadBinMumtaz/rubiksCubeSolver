// Pure controlled LIFO Stack view (no internal timer; driven by App's single stepIndex)
const containerStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

const metaRowStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "6px",
  fontSize: "0.78rem",
  color: "#2b2d42",
  fontFamily: "var(--font-mono)",
};

const stackBoxStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "5px",
  maxHeight: "150px",
  overflowY: "auto",
  padding: "8px",
  backgroundColor: "#edf2f4",
  border: "1px solid #8d99ae",
  borderRadius: "6px",
};

const itemStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "5px 8px",
  borderRadius: "5px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.8rem",
  fontWeight: 600,
  backgroundColor: "#ffffff",
  border: "1px solid #8d99ae",
  color: "#2b2d42",
};

const topItemStyle = {
  ...itemStyle,
  border: "1px solid #ef233c",
  backgroundColor: "#2b2d42",
  color: "#ffffff",
};

const topPillStyle = {
  padding: "1px 6px",
  borderRadius: "4px",
  fontSize: "0.68rem",
  fontWeight: 700,
  color: "#ffffff",
  backgroundColor: "#ef233c",
};

const shortenedBadgeStyle = {
  padding: "2px 7px",
  borderRadius: "4px",
  fontSize: "0.7rem",
  fontWeight: 700,
  color: "#ffffff",
  backgroundColor: "#ef233c",
};

function StackView({ events = [], stepIndex = 0, truncated = false }) {
  if (!events || events.length === 0) {
    return <p>Run Reverse to inspect the LIFO stack.</p>;
  }

  const safeIndex = Math.max(0, Math.min(stepIndex, events.length - 1));
  const currentEvent = events[safeIndex];
  const stackItems = currentEvent && Array.isArray(currentEvent.stack) ? currentEvent.stack : [];
  const topToBottom = [...stackItems].reverse();

  return (
    <div style={containerStyle}>
      <div style={metaRowStyle}>
        <span>
          LIFO Stack | Step {safeIndex + 1}/{events.length} | Size: {stackItems.length}
        </span>
        {truncated && <span style={shortenedBadgeStyle}>Replay shortened</span>}
      </div>

      <div style={stackBoxStyle} aria-label="Reverse solver stack">
        {topToBottom.length === 0 ? (
          <p style={{ textAlign: "center" }}>Stack is empty</p>
        ) : (
          topToBottom.map((move, idx) => {
            const isTop = idx === 0;
            const slotNumber = stackItems.length - idx;
            return (
              <div key={`${slotNumber}-${move}`} style={isTop ? topItemStyle : itemStyle}>
                <span>{move}</span>
                {isTop ? (
                  <span style={topPillStyle}>TOP</span>
                ) : (
                  <span style={{ fontSize: "0.72rem", color: "#2b2d42" }}>#{slotNumber}</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default StackView;
