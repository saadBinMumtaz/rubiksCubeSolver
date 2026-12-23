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

function Compare({ result = null }) {
  return <SolverStats result={result} />;
}

export default Compare;
