import { useState } from "react";

// Displays key stats, comparison table, and bar chart for solver runs
const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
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

function formatStatus(status, message = "") {
  if (status === "skipped") return message || "Not run";
  if (status === "solved") return "Solved";
  if (status === "depth_limit") return "Depth Limit";
  if (status === "state_limit") return "State Limit";
  if (status === "time_limit") return "Time Limit";
  if (status === "failed") return "Failed";
  return status || "Idle";
}

function getStatusColor(status) {
  if (status === "solved" || status === "skipped") return "#2b2d42";
  if (status === "depth_limit" || status === "state_limit" || status === "time_limit" || status === "failed") {
    return "#ef233c";
  }
  return "#2b2d42";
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
      label: res.label || (res.method === "two_way_bfs" ? "Two-way BFS" : undefined),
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
  color: "#2b2d42",
  borderBottom: "1px solid #8d99ae",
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
                {getRowLabel(row)}
              </td>
              <td style={{ ...tdStyle, color: getStatusColor(row.status), fontWeight: 600 }}>
                {formatStatus(row.status, row.message)}
              </td>
              <td style={tdStyle}>
                {row.status === "skipped" || typeof row.moveCount !== "number" ? "-" : row.moveCount}
              </td>
              <td style={tdStyle}>
                {row.status === "skipped" || typeof row.explored !== "number"
                  ? "-"
                  : row.explored.toLocaleString()}
              </td>
              <td style={tdStyle}>{row.status === "skipped" ? "-" : formatSeconds(row.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function getRowLabel(item) {
  if (!item) return "-";
  if (item.label) return item.label;
  if (item.method === "two_way_bfs") return "Two-way BFS";
  if (item.method === "full_solve") return "Full Solve";
  if (item.method === "reverse") return "Undo scramble (not a search)";
  return (item.method || "-").toUpperCase();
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
        <span style={valueStyle}>{getRowLabel(result)}</span>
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

const METHOD_COLORS = {
  bfs: "#2b2d42",
  two_way_bfs: "#2b2d42",
  full_solve: "#ef233c",
  dfs: "#8d99ae",
  reverse: "#2b2d42",
};

const METRIC_OPTIONS = [
  { key: "explored", label: "States Explored" },
  { key: "seconds", label: "Time" },
  { key: "moveCount", label: "Moves" },
];

const chartBoxStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  padding: "12px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const metricRowStyle = {
  display: "flex",
  gap: "6px",
  flexWrap: "wrap",
};

const metricBtnStyle = {
  minHeight: "34px",
  padding: "6px 10px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.76rem",
  fontWeight: 600,
  color: "var(--text-muted)",
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  borderRadius: "6px",
  cursor: "pointer",
};

const activeMetricBtnStyle = {
  ...metricBtnStyle,
  color: "var(--text-main)",
  backgroundColor: "var(--accent-blue)",
  borderColor: "var(--accent-blue)",
};

const barTrackStyle = {
  width: "100%",
  height: "14px",
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  borderRadius: "999px",
  overflow: "hidden",
};

function formatMetricValue(row, metricKey) {
  if (metricKey === "seconds") return formatSeconds(row.seconds);
  if (metricKey === "explored") {
    return typeof row.explored === "number" ? row.explored.toLocaleString() : "-";
  }
  return typeof row.moveCount === "number" ? String(row.moveCount) : "-";
}

export function CompareBarChart({ rows = [] }) {
  const [metric, setMetric] = useState("explored");

  const activeRows = (rows || []).filter((r) => r.status !== "skipped");
  if (activeRows.length === 0) {
    return null;
  }

  const values = activeRows.map((row) => (typeof row[metric] === "number" ? row[metric] : 0));
  const maxVal = Math.max(...values, 0);

  return (
    <div style={chartBoxStyle} aria-label="Solver comparison bar chart">
      <div style={metricRowStyle} role="group" aria-label="Chart metric">
        {METRIC_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            style={metric === opt.key ? activeMetricBtnStyle : metricBtnStyle}
            onClick={() => setMetric(opt.key)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {activeRows.map((row) => {
          const rawVal = typeof row[metric] === "number" ? row[metric] : 0;
          const percent =
            maxVal > 0 ? Math.max(rawVal > 0 ? 4 : 0, (rawVal / maxVal) * 100) : 0;
          const barColor = METHOD_COLORS[row.method] || "var(--accent-blue)";

          return (
            <div key={row.method} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.78rem",
                }}
              >
                <span style={{ fontWeight: 700, color: "var(--text-main)" }}>
                  {getRowLabel(row)}
                </span>
                <span style={{ color: "var(--text-muted)" }}>
                  {formatMetricValue(row, metric)}
                </span>
              </div>
              <div style={barTrackStyle}>
                <div
                  style={{
                    width: `${percent}%`,
                    height: "100%",
                    backgroundColor: barColor,
                    borderRadius: "999px",
                    transition: "width 240ms ease",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Compare({
  result = null,
  comparison = null,
  canCompare = true,
  disabled = false,
  onRunCompare = null,
}) {
  const rows = getComparisonRows(comparison);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {onRunCompare && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.78rem", color: "#2b2d42" }}>
            {canCompare
              ? "Compare all capable solvers on the current cube state."
              : "4x4 and 5x5 support Undo scramble only, so solver comparison is unavailable."}
          </span>
          <button
            type="button"
            className="speed-btn active"
            disabled={disabled || !canCompare}
            onClick={onRunCompare}
          >
            Run Compare
          </button>
        </div>
      )}
      {rows.length > 0 ? (
        <>
          <CompareTable rows={rows} />
          <CompareBarChart rows={rows} />
        </>
      ) : (
        result && <SolverStats result={result} />
      )}
    </div>
  );
}

export default Compare;
