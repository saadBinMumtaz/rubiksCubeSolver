// Pure controlled DFS / Full Solve stack view (no internal timer; driven by App's single stepIndex)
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

const pillStyle = {
  padding: "1px 6px",
  borderRadius: "4px",
  fontSize: "0.68rem",
  fontWeight: 700,
  color: "#ffffff",
  backgroundColor: "#ef233c",
};

const phaseBadgeStyle = {
  padding: "2px 7px",
  borderRadius: "4px",
  fontSize: "0.7rem",
  fontWeight: 700,
  color: "#ffffff",
  backgroundColor: "#2b2d42",
};

function DfsView({
  events = [],
  stepIndex = 0,
  method = "dfs",
  truncated = false,
  activePhase = null,
  overrideStack = null,
}) {
  if (!events || events.length === 0) {
    return <p>Run DFS or Full Solve to inspect the search stack and backtracking.</p>;
  }

  const safeIndex = Math.max(0, Math.min(stepIndex, events.length - 1));
  const currentEvent = events[safeIndex];
  const stackItems = Array.isArray(overrideStack)
    ? overrideStack
    : currentEvent && Array.isArray(currentEvent.stack)
      ? currentEvent.stack
      : [];
  const depth = Array.isArray(overrideStack)
    ? overrideStack.length
    : currentEvent && typeof currentEvent.depth === "number"
      ? currentEvent.depth
      : stackItems.length;

  let backtrackCount = 0;
  for (let i = 0; i <= safeIndex; i++) {
    if (events[i] && events[i].type === "backtrack") {
      backtrackCount += 1;
    }
  }

  const topToBottom = [...stackItems].reverse();
  const resolvedPhase =
    method === "full_solve"
      ? activePhase || (currentEvent && currentEvent.phase) || 1
      : null;
  const phaseLabel =
    resolvedPhase === 2
      ? "Phase 2 (G1)"
      : resolvedPhase === 1
        ? "Phase 1 (to G1)"
        : null;

  return (
    <div style={containerStyle}>
      <div style={metaRowStyle}>
        <span>
          DFS Stack | Step {safeIndex + 1}/{events.length} | Depth: {depth} | Backtracks: {backtrackCount}
        </span>
        <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
          {phaseLabel && (
            <span style={phaseBadgeStyle} data-active-phase={resolvedPhase}>
              {phaseLabel}
            </span>
          )}
          {truncated && <span style={pillStyle}>Replay shortened</span>}
        </span>
      </div>

      <div style={stackBoxStyle} aria-label="DFS search stack" data-stack-len={stackItems.length}>
        {topToBottom.length === 0 ? (
          <p style={{ textAlign: "center" }}>Search stack is empty</p>
        ) : (
          topToBottom.map((move, idx) => {
            const isTop = idx === 0;
            const level = stackItems.length - idx;
            return (
              <div key={`${level}-${move}`} style={isTop ? topItemStyle : itemStyle}>
                <span>{move}</span>
                {isTop ? (
                  <span style={pillStyle}>TOP d={level}</span>
                ) : (
                  <span style={{ fontSize: "0.72rem", color: "#2b2d42" }}>d={level}</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default DfsView;
