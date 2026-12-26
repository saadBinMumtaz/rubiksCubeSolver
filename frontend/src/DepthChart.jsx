// Compact per-depth bar chart showing real generated, duplicate, and pruned counts
const wrapStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  minWidth: 0,
};

const headerStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  flexWrap: "wrap",
  gap: "6px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.74rem",
  color: "#2b2d42",
};

const listStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "5px",
  padding: "8px",
  backgroundColor: "#edf2f4",
  border: "1px solid #8d99ae",
  borderRadius: "6px",
};

const rowStyle = {
  display: "grid",
  gridTemplateColumns: "34px 1fr auto",
  alignItems: "center",
  gap: "8px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.72rem",
  color: "#2b2d42",
};

const trackStyle = {
  width: "100%",
  height: "10px",
  backgroundColor: "#ffffff",
  border: "1px solid #8d99ae",
  borderRadius: "3px",
  overflow: "hidden",
};

function DepthChart({ depthStats = [], activeDepth = null, method = "" }) {
  if (!Array.isArray(depthStats) || depthStats.length === 0) {
    return (
      <div style={wrapStyle}>
        <div style={headerStyle}>
          <strong>States by Depth</strong>
        </div>
        <div style={{ ...listStyle, fontSize: "0.76rem", color: "#2b2d42" }}>
          Solve a cube to see how states grow at each search depth.
        </div>
      </div>
    );
  }

  let totalGen = 0;
  let totalDup = 0;
  let totalPruned = 0;
  let maxGen = 1;
  for (let i = 0; i < depthStats.length; i++) {
    const r = depthStats[i];
    totalGen += r.generated || 0;
    totalDup += r.duplicates || 0;
    totalPruned += r.pruned || 0;
    if ((r.generated || 0) > maxGen) maxGen = r.generated;
  }

  const isUndo = method === "reverse";

  return (
    <div style={wrapStyle} aria-label="States explored per depth">
      <div style={headerStyle}>
        <strong>{isUndo ? "Undo Steps (Not a Search)" : "States by Depth"}</strong>
        <span>
          Gen: {totalGen.toLocaleString()}
          {totalDup > 0 ? ` | Dup: ${totalDup.toLocaleString()}` : ""}
          {totalPruned > 0 ? ` | Pruned: ${totalPruned.toLocaleString()}` : ""}
        </span>
      </div>

      <div style={listStyle}>
        {depthStats.map((row) => {
          const gen = row.generated || 0;
          const pct = Math.max(gen > 0 ? 3 : 0, (gen / maxGen) * 100);
          const isCurrent = activeDepth !== null && row.depth === activeDepth;
          const extra =
            row.duplicates > 0
              ? ` (${row.duplicates.toLocaleString()} dup)`
              : row.pruned > 0
                ? ` (${row.pruned.toLocaleString()} pruned)`
                : "";

          return (
            <div key={row.depth} style={rowStyle}>
              <span style={{ fontWeight: isCurrent ? 700 : 600 }}>d={row.depth}</span>
              <div style={trackStyle}>
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    backgroundColor: isCurrent ? "#ef233c" : "#2b2d42",
                  }}
                />
              </div>
              <span style={{ whiteSpace: "nowrap", fontWeight: isCurrent ? 700 : 500 }}>
                {gen.toLocaleString()}
                {extra}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default DepthChart;
