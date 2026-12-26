// Shorten a long cube state key so it fits cleanly in a card
function shortKey(key) {
  if (!key) {
    return "-";
  }
  return key.length > 16 ? `${key.slice(0, 16)}...` : key;
}

const SIDE_STYLE = {
  forward: { borderLeft: "4px solid #2b2d42", backgroundColor: "#ffffff" },
  backward: { borderLeft: "4px solid #8d99ae", backgroundColor: "#edf2f4" },
};

const SHORTENED_BADGE_STYLE = {
  padding: "2px 7px",
  borderRadius: "4px",
  fontSize: "0.72rem",
  fontWeight: 700,
  color: "#ffffff",
  backgroundColor: "#ef233c",
};

// Rebuild the visited hash table entries and skipped-duplicate count from BFS events
function buildVisitedSnapshot(events, limit) {
  const seen = new Set();
  const entries = [];
  let skippedCount = 0;
  const end = limit === undefined ? events.length : Math.min(limit, events.length);

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if ((ev.type === "enqueue" || ev.type === "solved" || ev.type === "meet") && ev.stateKey) {
      if (!seen.has(ev.stateKey)) {
        seen.add(ev.stateKey);
        entries.push({
          stateKey: ev.stateKey,
          move: ev.move || (ev.side === "backward" ? "GOAL" : "START"),
          depth: ev.depth,
          side: ev.side || null,
        });
      }
    } else if (ev.type === "skip") {
      skippedCount += 1;
    }
  }

  const lastEvent = end > 0 ? events[end - 1] : null;
  const hasSides = events.some((ev) => ev.side === "forward" || ev.side === "backward");
  return { entries, skippedCount, lastEvent, hasSides };
}

// Visualizes the hash table visited set used by BFS / Two-Way BFS
function VisitedView({ events = [], eventCount, method, truncated = false }) {
  if (method && method !== "bfs" && method !== "two_way_bfs") {
    return <p>Run BFS to inspect the visited hash table.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see visited states.</p>;
  }

  const { entries, skippedCount, lastEvent, hasSides } = buildVisitedSnapshot(events, eventCount);
  const recentEntries = entries.slice(-25).reverse();
  const trueVisitedSize =
    lastEvent && typeof lastEvent.visitedSize === "number" ? lastEvent.visitedSize : entries.length;
  const isSample = recentEntries.length < trueVisitedSize;

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span data-true-visited-size={trueVisitedSize}>
          Stored: {trueVisitedSize.toLocaleString()}
        </span>
        {truncated ? (
          <span style={SHORTENED_BADGE_STYLE}>Replay shortened</span>
        ) : (
          <span>Skipped duplicates: {skippedCount}</span>
        )}
      </div>

      {isSample && (
        <div className="player-summary" style={{ fontSize: "0.72rem" }}>
          <span>
            Sample: showing {recentEntries.length} of {trueVisitedSize.toLocaleString()}
          </span>
        </div>
      )}

      {hasSides && (
        <div className="player-summary" style={{ fontSize: "0.74rem" }}>
          <span style={{ color: "#2b2d42", fontWeight: 700 }}>Indigo: Forward</span>
          <span style={{ color: "#2b2d42", fontWeight: 600 }}>Lavender border: Backward</span>
        </div>
      )}

      {lastEvent && (
        <div className="dsa-banner" style={lastEvent.side ? SIDE_STYLE[lastEvent.side] : undefined}>
          <span>
            {lastEvent.type === "skip" ? "SKIPPED (already seen)" : `LAST: ${lastEvent.type.toUpperCase()}`}
            {lastEvent.side ? ` (${lastEvent.side === "forward" ? "FWD" : "BWD"})` : ""}
          </span>
          <span>{shortKey(lastEvent.stateKey)}</span>
        </div>
      )}

      <div className="dsa-list" aria-label="BFS visited states">
        {recentEntries.map((item, idx) => (
          <div
            key={item.stateKey}
            className={idx === 0 ? "dsa-item highlight" : "dsa-item"}
            style={item.side ? SIDE_STYLE[item.side] : undefined}
          >
            <span>
              {item.side ? `[${item.side === "forward" ? "FWD" : "BWD"}] ` : ""}
              {item.move} (d={item.depth})
            </span>
            <span className="dsa-key">{shortKey(item.stateKey)}</span>
          </div>
        ))}
        {entries.length > recentEntries.length && (
          <p className="dsa-more">+{entries.length - recentEntries.length} earlier states stored...</p>
        )}
      </div>
    </div>
  );
}

export default VisitedView;
