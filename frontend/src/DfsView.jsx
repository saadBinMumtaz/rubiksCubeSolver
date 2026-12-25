import { useEffect, useState } from "react";

// Visualizes the DFS recursion stack and backtracking steps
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
  backgroundColor: "rgba(59, 130, 246, 0.2)",
  boxShadow: "0 0 0 1px rgba(59, 130, 246, 0.35)",
  transition: "all 200ms ease",
};

const emptyCardStyle = {
  padding: "16px 12px",
  textAlign: "center",
  backgroundColor: "var(--bg-stage)",
  border: "1px dashed var(--border-color)",
  borderRadius: "8px",
  color: "var(--text-muted)",
  fontSize: "0.86rem",
};

const progressTrackStyle = {
  width: "100%",
  height: "5px",
  backgroundColor: "var(--bg-stage)",
  borderRadius: "999px",
  overflow: "hidden",
};

const topPillStyle = {
  padding: "2px 6px",
  borderRadius: "999px",
  fontSize: "0.7rem",
  fontWeight: 700,
  color: "var(--text-main)",
  backgroundColor: "var(--accent-blue)",
};

const baseBannerStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: "8px",
  padding: "8px 10px",
  borderRadius: "8px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.82rem",
  fontWeight: 600,
  border: "1px solid var(--border-color)",
  backgroundColor: "var(--bg-stage)",
};

const bannerStylesByType = {
  push: {
    ...baseBannerStyle,
    borderColor: "var(--accent-blue)",
    backgroundColor: "rgba(59, 130, 246, 0.14)",
  },
  backtrack: {
    ...baseBannerStyle,
    borderColor: "var(--cube-orange)",
    backgroundColor: "rgba(249, 115, 22, 0.16)",
  },
  solved: {
    ...baseBannerStyle,
    borderColor: "var(--cube-green)",
    backgroundColor: "rgba(34, 197, 94, 0.16)",
  },
  limit: {
    ...baseBannerStyle,
    borderColor: "var(--cube-red)",
    backgroundColor: "rgba(239, 68, 68, 0.16)",
  },
};

const badgeStyle = {
  padding: "2px 7px",
  borderRadius: "6px",
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  color: "var(--text-main)",
};

const controlsRowStyle = {
  display: "flex",
  gap: "6px",
  flexWrap: "wrap",
};

const smallBtnStyle = {
  minHeight: "36px",
  padding: "6px 12px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "6px",
  cursor: "pointer",
};

const logBoxStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  padding: "8px 10px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.76rem",
};

function formatEventSummary(ev) {
  if (!ev) return "";
  if (ev.type === "backtrack") {
    return `BACKTRACK ${ev.move} -> undo with ${ev.inverse}`;
  }
  if (ev.type === "push") {
    return `TRY ${ev.move} (depth ${ev.depth})`;
  }
  if (ev.type === "solved") {
    return `SOLVED at depth ${ev.depth}`;
  }
  if (ev.type === "limit") {
    return `LIMIT (${ev.reason || "stopped"})`;
  }
  return ev.type;
}

const shortenedBadgeStyle = {
  padding: "2px 7px",
  borderRadius: "999px",
  fontSize: "0.72rem",
  fontWeight: 600,
  color: "#fbbf24",
  border: "1px solid rgba(251, 191, 36, 0.55)",
  backgroundColor: "rgba(251, 191, 36, 0.12)",
};

function DfsView({ events = [], stepIndex = null, stepDelayMs = 450, truncated = false }) {
  const [localIndex, setLocalIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Reset playback when a new DFS run arrives
  useEffect(() => {
    setLocalIndex(0);
    setIsPlaying(events && events.length > 1 && stepIndex === null);
  }, [events, stepIndex]);

  // Step through DFS push and backtrack events while playing
  useEffect(() => {
    if (!isPlaying || stepIndex !== null || !events || events.length === 0) {
      return;
    }

    if (localIndex >= events.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timerId = setTimeout(() => {
      setLocalIndex((prev) => Math.min(prev + 1, events.length - 1));
    }, stepDelayMs);

    return () => clearTimeout(timerId);
  }, [isPlaying, localIndex, events, stepIndex, stepDelayMs]);

  if (!events || events.length === 0) {
    return (
      <div style={containerStyle}>
        <div style={emptyCardStyle}>
          Run the DFS solver to watch its search stack and backtracking steps.
        </div>
      </div>
    );
  }

  const rawIndex = stepIndex === null ? localIndex : stepIndex;
  const safeIndex = Math.max(0, Math.min(rawIndex, events.length - 1));
  const currentEvent = events[safeIndex];
  const stackItems = currentEvent && Array.isArray(currentEvent.stack) ? currentEvent.stack : [];
  const depth =
    currentEvent && typeof currentEvent.depth === "number" ? currentEvent.depth : stackItems.length;

  // Count how many backtracks have happened up to the current step
  let backtrackCount = 0;
  for (let i = 0; i <= safeIndex; i++) {
    if (events[i] && events[i].type === "backtrack") {
      backtrackCount += 1;
    }
  }

  // Show the deepest move (top of DFS stack) first
  const topToBottom = [...stackItems].reverse();
  const recentTrail = events.slice(Math.max(0, safeIndex - 3), safeIndex + 1);
  const progressPct = ((safeIndex + 1) / events.length) * 100;
  const progressColor =
    currentEvent && currentEvent.type === "backtrack"
      ? "var(--cube-orange)"
      : currentEvent && currentEvent.type === "solved"
        ? "var(--cube-green)"
        : "var(--accent-blue)";
  const bannerStyle =
    (currentEvent && bannerStylesByType[currentEvent.type]) || baseBannerStyle;

  function handleTogglePlay() {
    if (localIndex >= events.length - 1) {
      setLocalIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  }

  return (
    <div style={containerStyle}>
      <div style={metaRowStyle}>
        <span>
          Step {safeIndex + 1} / {events.length}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {truncated && <span style={shortenedBadgeStyle}>Replay shortened</span>}
          <span>
            Depth: {depth} | Backtracks: {backtrackCount}
          </span>
        </span>
      </div>

      <div style={progressTrackStyle} aria-hidden="true">
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            backgroundColor: progressColor,
            transition: "width 200ms ease",
          }}
        />
      </div>

      {/* Highlight push vs backtrack vs solved vs limit */}
      {currentEvent && (
        <div key={`dfs-${safeIndex}`} style={bannerStyle} aria-live="polite">
          {currentEvent.type === "backtrack" ? (
            <>
              <span>
                BACKTRACK <span style={badgeStyle}>{currentEvent.move}</span>
              </span>
              <span>&rarr;</span>
              <span>
                UNDO <span style={badgeStyle}>{currentEvent.inverse}</span>
              </span>
            </>
          ) : (
            <span>{formatEventSummary(currentEvent)}</span>
          )}
        </div>
      )}

      {stepIndex === null && (
        <div style={controlsRowStyle}>
          <button type="button" style={smallBtnStyle} onClick={handleTogglePlay}>
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            style={{
              ...smallBtnStyle,
              opacity: safeIndex <= 0 ? 0.45 : 1,
              cursor: safeIndex <= 0 ? "not-allowed" : "pointer",
            }}
            disabled={safeIndex <= 0}
            onClick={() => {
              setIsPlaying(false);
              setLocalIndex((prev) => Math.max(prev - 1, 0));
            }}
          >
            Prev
          </button>
          <button
            type="button"
            style={{
              ...smallBtnStyle,
              opacity: safeIndex >= events.length - 1 ? 0.45 : 1,
              cursor: safeIndex >= events.length - 1 ? "not-allowed" : "pointer",
            }}
            disabled={safeIndex >= events.length - 1}
            onClick={() => {
              setIsPlaying(false);
              setLocalIndex((prev) => Math.min(prev + 1, events.length - 1));
            }}
          >
            Next
          </button>
          <button
            type="button"
            style={smallBtnStyle}
            onClick={() => {
              setIsPlaying(false);
              setLocalIndex(0);
            }}
          >
            Reset
          </button>
        </div>
      )}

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
                {isTop ? (
                  <span style={topPillStyle}>TOP d={level}</span>
                ) : (
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    d={level}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Short trail of recent push and backtrack steps */}
      <div style={logBoxStyle} aria-label="Recent DFS steps">
        {recentTrail.map((ev) => (
          <div
            key={ev.step}
            style={{
              color:
                ev.type === "backtrack"
                  ? "var(--cube-orange)"
                  : ev.type === "solved"
                    ? "var(--cube-green)"
                    : "var(--text-muted)",
            }}
          >
            #{ev.step}: {formatEventSummary(ev)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default DfsView;
