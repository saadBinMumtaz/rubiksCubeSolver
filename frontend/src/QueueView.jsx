// Shorten a long cube state key so it fits cleanly in a card
function shortKey(key) {
  if (!key) {
    return "-";
  }
  return key.length > 14 ? `${key.slice(0, 14)}...` : key;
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

// Rebuild the FIFO queue contents up to `limit` recorded BFS events
function buildQueueSnapshot(events, limit) {
  const queue = [];
  const end = limit === undefined ? events.length : Math.min(limit, events.length);

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if (ev.type === "enqueue") {
      queue.push({
        stateKey: ev.stateKey,
        move: ev.move || (ev.side === "backward" ? "GOAL" : "START"),
        depth: ev.depth,
        side: ev.side || null,
      });
    } else if (ev.type === "dequeue" && queue.length > 0) {
      const idx = ev.side ? queue.findIndex((item) => item.side === ev.side) : 0;
      queue.splice(idx >= 0 ? idx : 0, 1);
    }
  }

  const lastEvent = end > 0 ? events[end - 1] : null;
  const hasSides = events.some((ev) => ev.side === "forward" || ev.side === "backward");
  return { queue, lastEvent, hasSides };
}

// Visualizes the FIFO queue used by BFS / Two-Way BFS
function QueueView({ events = [], eventCount, method, truncated = false }) {
  if (method && method !== "bfs" && method !== "two_way_bfs") {
    return <p>Run BFS to inspect the FIFO queue.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see the queue in action.</p>;
  }

  const { queue, lastEvent, hasSides } = buildQueueSnapshot(events, eventCount);
  const visibleItems = queue.slice(0, 25);
  const trueQueueSize =
    lastEvent && typeof lastEvent.queueSize === "number" ? lastEvent.queueSize : queue.length;
  const isSample = visibleItems.length < trueQueueSize;

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span data-true-queue-size={trueQueueSize}>
          In queue: {trueQueueSize.toLocaleString()}
        </span>
        {truncated ? (
          <span style={SHORTENED_BADGE_STYLE}>Replay shortened</span>
        ) : (
          <span>FIFO (Front -&gt; Back)</span>
        )}
      </div>

      {isSample && (
        <div className="player-summary" style={{ fontSize: "0.72rem" }}>
          <span>
            Sample: showing {visibleItems.length} of {trueQueueSize.toLocaleString()}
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
            #{lastEvent.step} {lastEvent.type.toUpperCase()}
            {lastEvent.side ? ` (${lastEvent.side === "forward" ? "FWD" : "BWD"})` : ""}
          </span>
          <span>
            {lastEvent.move ? `move ${lastEvent.move}` : lastEvent.side === "backward" ? "goal" : "root"} (d={lastEvent.depth})
          </span>
        </div>
      )}

      <div className="dsa-list" aria-label="BFS queue items">
        {visibleItems.length === 0 ? (
          <p>Queue is empty.</p>
        ) : (
          visibleItems.map((item, idx) => (
            <div
              key={`${idx}-${item.stateKey}`}
              className={idx === 0 ? "dsa-item highlight" : "dsa-item"}
              style={item.side ? SIDE_STYLE[item.side] : undefined}
            >
              <span>
                {idx === 0 ? "[FRONT] " : `#${idx + 1} `}
                {item.side ? `[${item.side === "forward" ? "FWD" : "BWD"}] ` : ""}
                {item.move} (d={item.depth})
              </span>
              <span className="dsa-key">{shortKey(item.stateKey)}</span>
            </div>
          ))
        )}
        {queue.length > visibleItems.length && (
          <p className="dsa-more">+{queue.length - visibleItems.length} more waiting...</p>
        )}
      </div>
    </div>
  );
}

export default QueueView;
