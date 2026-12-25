// Shorten a long cube state key so it fits cleanly in a card
function shortKey(key) {
  if (!key) {
    return "-";
  }
  return key.length > 16 ? `${key.slice(0, 16)}...` : key;
}

// Rebuild the visited hash table entries and skipped-duplicate count from BFS events
function buildVisitedSnapshot(events, limit) {
  const seen = new Set();
  const entries = [];
  let skippedCount = 0;
  const end = limit === undefined ? events.length : Math.min(limit, events.length);

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if ((ev.type === "enqueue" || ev.type === "solved") && ev.stateKey) {
      if (!seen.has(ev.stateKey)) {
        seen.add(ev.stateKey);
        entries.push({
          stateKey: ev.stateKey,
          move: ev.move || "START",
          depth: ev.depth,
        });
      }
    } else if (ev.type === "skip") {
      skippedCount += 1;
    }
  }

  const lastEvent = end > 0 ? events[end - 1] : null;
  return { entries, skippedCount, lastEvent };
}

// Visualizes the hash table visited set used by BFS
function VisitedView({ events = [], eventCount, method }) {
  if (method && method !== "bfs" && method !== "two_way_bfs") {
    return <p>Run BFS to inspect the visited hash table.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see visited states.</p>;
  }

  const { entries, skippedCount, lastEvent } = buildVisitedSnapshot(events, eventCount);
  const recentEntries = entries.slice(-25).reverse();

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span>Stored: {entries.length}</span>
        <span>Skipped duplicates: {skippedCount}</span>
      </div>

      {lastEvent && (
        <div className="dsa-banner">
          <span>
            {lastEvent.type === "skip" ? "SKIPPED (already seen)" : `LAST: ${lastEvent.type.toUpperCase()}`}
          </span>
          <span>{shortKey(lastEvent.stateKey)}</span>
        </div>
      )}

      <div className="dsa-list" aria-label="BFS visited states">
        {recentEntries.map((item, idx) => (
          <div
            key={item.stateKey}
            className={idx === 0 ? "dsa-item highlight" : "dsa-item"}
          >
            <span>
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
