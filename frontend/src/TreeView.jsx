// Shorten a long cube state key so it fits cleanly in a card
function shortKey(key) {
  if (!key) {
    return "-";
  }
  return key.length > 12 ? `${key.slice(0, 12)}...` : key;
}

// Rebuild tree nodes and parent-child links from recorded BFS events
function buildTreeSnapshot(events, limit) {
  const nodesByKey = {};
  const orderedNodes = [];
  let goalKey = null;
  const end = limit === undefined ? events.length : Math.min(limit, events.length);

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if ((ev.type === "enqueue" || ev.type === "solved") && ev.stateKey) {
      if (!nodesByKey[ev.stateKey]) {
        const node = {
          stateKey: ev.stateKey,
          parentKey: ev.parentKey,
          move: ev.move || "START",
          depth: ev.depth || 0,
        };
        nodesByKey[ev.stateKey] = node;
        orderedNodes.push(node);
      }
      if (ev.type === "solved") {
        goalKey = ev.stateKey;
      }
    }
  }

  return { orderedNodes, nodesByKey, goalKey };
}

// Walk backward from the goal node to collect the winning path keys and moves
function getSolutionPath(nodesByKey, goalKey) {
  const pathKeys = new Set();
  const pathMoves = [];
  let currentKey = goalKey;

  while (currentKey && nodesByKey[currentKey]) {
    const node = nodesByKey[currentKey];
    pathKeys.add(currentKey);
    pathMoves.push(node.move);
    currentKey = node.parentKey;
  }

  pathMoves.reverse();
  return { pathKeys, pathMoves };
}

// Visualizes the BFS search tree (root -> child states by depth)
function TreeView({ events = [], eventCount, method }) {
  if (method && method !== "bfs") {
    return <p>Run BFS to inspect the search tree.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see the search tree.</p>;
  }

  const { orderedNodes, nodesByKey, goalKey } = buildTreeSnapshot(events, eventCount);
  const { pathKeys, pathMoves } = getSolutionPath(nodesByKey, goalKey);
  const visibleNodes = orderedNodes.slice(0, 30);

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span>Nodes: {orderedNodes.length}</span>
        <span>{goalKey ? `Path length: ${pathMoves.length - 1}` : "Root -> Leaves"}</span>
      </div>

      {goalKey && (
        <div className="dsa-banner path">
          <span>SOLUTION PATH</span>
          <span>{pathMoves.join(" -> ")}</span>
        </div>
      )}

      <div className="dsa-list" aria-label="BFS search tree">
        {visibleNodes.map((node) => {
          const onPath = pathKeys.has(node.stateKey);
          return (
            <div
              key={node.stateKey}
              className={onPath ? "dsa-item path" : "dsa-item"}
              style={{ marginLeft: `${Math.min(node.depth, 5) * 14}px` }}
            >
              <span>
                {onPath ? "* " : ""}d={node.depth} · {node.move}
              </span>
              <span className="dsa-key">{shortKey(node.stateKey)}</span>
            </div>
          );
        })}
        {orderedNodes.length > visibleNodes.length && (
          <p className="dsa-more">+{orderedNodes.length - visibleNodes.length} more nodes...</p>
        )}
      </div>
    </div>
  );
}

export default TreeView;
