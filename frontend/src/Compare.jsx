// Displays key stats from a solver run (method, status, moves, states, time)
const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, 1fr)",
  gap: "8px",
};

const statCardStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  padding: "8px 10px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const labelStyle = {
  fontSize: "0.74rem",
  color: "var(--text-muted)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};

const valueStyle = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.92rem",
  fontWeight: 700,
  color: "var(--text-main)",
};

function formatStatus(status) {
  if (status === "solved") return "Solved";
  if (status === "depth_limit") return "Depth Limit";
  if (status === "state_limit") return "State Limit";
  if (status === "time_limit") return "Time Limit";
  if (status === "failed") return "Failed";
  return status || "Idle";
}

function getStatusColor(status) {
  if (status === "solved") return "var(--cube-green)";
  if (status === "depth_limit" || status === "state_limit" || status === "time_limit") {
    return "var(--cube-orange)";
  }
  if (status === "failed") return "var(--cube-red)";
  return "var(--text-main)";
}

function formatSeconds(seconds) {
  if (typeof seconds !== "number") return "-";
  if (seconds < 0.001) return `${(seconds * 1000).toFixed(3)} ms`;
  if (seconds < 1) return `${(seconds * 1000).toFixed(1)} ms`;
  return `${seconds.toFixed(3)} s`;
}

// Normalize comparison data from compareSolvers() into uniform summary rows
function getComparisonRows(comparison) {
  if (!comparison) return [];

  if (Array.isArray(comparison)) {
    return comparison;
  }

  if (Array.isArray(comparison.summary)) {
    return comparison.summary;
  }

  if (comparison.results && typeof comparison.results === "object") {
    return Object.values(comparison.results).map((res) => ({
      method: res.method,
      status: res.status,
      moveCount: Array.isArray(res.moves) ? res.moves.length : 0,
      explored: res.explored,
      seconds: res.seconds,
    }));
  }

  return [];
}

const tableWrapStyle = {
  width: "100%",
  overflowX: "auto",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  fontFamily: "var(--font-mono)",
  fontSize: "0.8rem",
};

const thStyle = {
  textAlign: "left",
  padding: "8px 10px",
  color: "var(--text-muted)",
  borderBottom: "1px solid var(--border-color)",
  fontWeight: 600,
  whiteSpace: "nowrap",
};

const tdStyle = {
  padding: "8px 10px",
  color: "var(--text-main)",
  borderBottom: "1px solid rgba(51, 65, 85, 0.55)",
  whiteSpace: "nowrap",
};

export function CompareTable({ rows = [] }) {
  if (!rows || rows.length === 0) {
    return <p>Run Compare All to view BFS, DFS, and Reverse side by side.</p>;
  }

  return (
    <div style={tableWrapStyle}>
      <table style={tableStyle} aria-label="Solver comparison table">
        <thead>
          <tr>
            <th style={thStyle}>Solver</th>
            <th style={thStyle}>Status</th>
            <th style={thStyle}>Moves</th>
            <th style={thStyle}>Explored</th>
            <th style={thStyle}>Time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.method}>
              <td style={{ ...tdStyle, fontWeight: 700 }}>
                {(row.method || "-").toUpperCase()}
              </td>
              <td style={{ ...tdStyle, color: getStatusColor(row.status), fontWeight: 600 }}>
                {formatStatus(row.status)}
              </td>
              <td style={tdStyle}>
                {typeof row.moveCount === "number" ? row.moveCount : "-"}
              </td>
              <td style={tdStyle}>
                {typeof row.explored === "number" ? row.explored.toLocaleString() : "-"}
              </td>
              <td style={tdStyle}>{formatSeconds(row.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SolverStats({ result = null }) {
  if (!result) {
    return <p>Run any solver to see states explored, time taken, and solution length.</p>;
  }

  const moveCount = Array.isArray(result.moves) ? result.moves.length : 0;
  const eventCount = Array.isArray(result.events) ? result.events.length : 0;
  const explored = typeof result.explored === "number" ? result.explored.toLocaleString() : "-";

  return (
    <div style={gridStyle} aria-label="Solver statistics">
      <div style={statCardStyle}>
        <span style={labelStyle}>Method</span>
        <span style={valueStyle}>{(result.method || "-").toUpperCase()}</span>
      </div>

      <div style={statCardStyle}>
        <span style={labelStyle}>Status</span>
        <span style={{ ...valueStyle, color: getStatusColor(result.status) }}>
          {formatStatus(result.status)}
        </span>
      </div>

      <div style={statCardStyle}>
        <span style={labelStyle}>Solution Moves</span>
        <span style={valueStyle}>{moveCount}</span>
      </div>

      <div style={statCardStyle}>
        <span style={labelStyle}>States Explored</span>
        <span style={valueStyle}>{explored}</span>
      </div>

      <div style={statCardStyle}>
        <span style={labelStyle}>Time Taken</span>
        <span style={valueStyle}>{formatSeconds(result.seconds)}</span>
      </div>

      <div style={statCardStyle}>
        <span style={labelStyle}>Events Recorded</span>
        <span style={valueStyle}>{eventCount}</span>
      </div>
    </div>
  );
}

function Compare({ result = null, comparison = null }) {
  const rows = getComparisonRows(comparison);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {result && <SolverStats result={result} />}
      {rows.length > 0 ? (
        <CompareTable rows={rows} />
      ) : (
        !result && <SolverStats result={null} />
      )}
    </div>
  );
}

export default Compare;
