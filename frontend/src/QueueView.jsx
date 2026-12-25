// Shorten a long cube state key so it fits cleanly in a card
function shortKey(key) {
  if (!key) {
    return "-";
  }
  return key.length > 14 ? `${key.slice(0, 14)}...` : key;
}

// Rebuild the FIFO queue contents up to `limit` recorded BFS events
function buildQueueSnapshot(events, limit) {
  const queue = [];
  const end = limit === undefined ? events.length : Math.min(limit, events.length);

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if (ev.type === "enqueue") {
      queue.push({
        stateKey: ev.stateKey,
        move: ev.move || "START",
        depth: ev.depth,
      });
    } else if (ev.type === "dequeue" && queue.length > 0) {
      queue.shift();
    }
  }

  const lastEvent = end > 0 ? events[end - 1] : null;
  return { queue, lastEvent };
}

// Visualizes the FIFO queue used by BFS
function QueueView({ events = [], eventCount, method }) {
  if (method && method !== "bfs" && method !== "two_way_bfs") {
    return <p>Run BFS to inspect the FIFO queue.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see the queue in action.</p>;
  }

  const { queue, lastEvent } = buildQueueSnapshot(events, eventCount);
  const visibleItems = queue.slice(0, 25);

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span>In queue: {queue.length}</span>
        <span>FIFO (Front -&gt; Back)</span>
      </div>

      {lastEvent && (
        <div className="dsa-banner">
          <span>
            #{lastEvent.step} {lastEvent.type.toUpperCase()}
          </span>
          <span>
            {lastEvent.move ? `move ${lastEvent.move}` : "root"} (d={lastEvent.depth})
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
            >
              <span>
                {idx === 0 ? "[FRONT] " : `#${idx + 1} `}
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
