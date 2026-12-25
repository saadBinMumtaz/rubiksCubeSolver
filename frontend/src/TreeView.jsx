const MAX_PER_LEVEL = 7;
const SVG_WIDTH = 520;
const LEVEL_HEIGHT = 64;
const TOP_PAD = 28;

const SHORTENED_BADGE_STYLE = {
  padding: "2px 7px",
  borderRadius: "999px",
  fontSize: "0.72rem",
  fontWeight: 600,
  color: "#ffffff",
  backgroundColor: "var(--punch-red)",
};

// Rebuild tree nodes and parent-child links from recorded BFS / Two-Way BFS events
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
          move: ev.move || (ev.side === "backward" ? "GOAL" : "START"),
          depth: ev.depth || 0,
          side: ev.side || null,
        };
        nodesByKey[ev.stateKey] = node;
        orderedNodes.push(node);
      }
      if (ev.type === "solved") {
        goalKey = ev.stateKey;
      }
    }
  }

  const hasSides = orderedNodes.some((n) => n.side === "forward" || n.side === "backward");
  return { orderedNodes, nodesByKey, goalKey, hasSides };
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

// Pick up to MAX_PER_LEVEL nodes per depth (always keeping solution-path nodes)
function buildSvgLayout(orderedNodes, pathKeys) {
  const byDepth = {};
  let maxDepth = 0;

  for (let i = 0; i < orderedNodes.length; i++) {
    const node = orderedNodes[i];
    if (!byDepth[node.depth]) byDepth[node.depth] = [];
    byDepth[node.depth].push(node);
    if (node.depth > maxDepth) maxDepth = node.depth;
  }

  const keptKeys = new Set();
  const positions = {};
  const visibleNodes = [];

  for (let d = 0; d <= maxDepth; d++) {
    const rawLevel = byDepth[d] || [];
    // Keep only nodes whose parent is kept (or root at d === 0)
    const connected = rawLevel.filter(
      (n) => d === 0 || (n.parentKey && keptKeys.has(n.parentKey))
    );

    // Prioritize solution-path nodes so the winning branch is always drawn
    const onPath = connected.filter((n) => pathKeys.has(n.stateKey));
    const others = connected.filter((n) => !pathKeys.has(n.stateKey));
    const chosen = [...onPath, ...others].slice(0, MAX_PER_LEVEL);

    const count = chosen.length;
    const y = TOP_PAD + d * LEVEL_HEIGHT;

    for (let idx = 0; idx < count; idx++) {
      const node = chosen[idx];
      const x = count === 1 ? SVG_WIDTH / 2 : ((idx + 1) * SVG_WIDTH) / (count + 1);
      keptKeys.add(node.stateKey);
      positions[node.stateKey] = { x, y };
      visibleNodes.push(node);
    }
  }

  const svgHeight = TOP_PAD * 2 + maxDepth * LEVEL_HEIGHT + 16;
  return { visibleNodes, positions, svgHeight };
}

// Visualizes the BFS search tree as an SVG diagram with parent -> child edges
function TreeView({ events = [], eventCount, method, truncated = false }) {
  const isBfsMethod = !method || method === "bfs" || method === "two_way_bfs";
  if (!isBfsMethod) {
    return <p>Run BFS to inspect the search tree.</p>;
  }

  if (!events || events.length === 0) {
    return <p>Run BFS on a scrambled cube to see the search tree.</p>;
  }

  const { orderedNodes, nodesByKey, goalKey, hasSides } = buildTreeSnapshot(events, eventCount);
  const { pathKeys, pathMoves } = getSolutionPath(nodesByKey, goalKey);
  const { visibleNodes, positions, svgHeight } = buildSvgLayout(orderedNodes, pathKeys);

  return (
    <div className="dsa-view">
      <div className="player-summary">
        <span>Nodes: {orderedNodes.length}</span>
        {truncated ? (
          <span style={SHORTENED_BADGE_STYLE}>Replay shortened</span>
        ) : (
          <span>{goalKey ? `Path length: ${Math.max(0, pathMoves.length - 1)}` : "Root -> Leaves"}</span>
        )}
      </div>

      {goalKey && (
        <div className="dsa-banner path">
          <span>SOLUTION PATH</span>
          <span>{pathMoves.join(" -> ")}</span>
        </div>
      )}

      <div
        style={{
          width: "100%",
          overflowX: "auto",
          backgroundColor: "var(--bg-stage)",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          padding: "6px",
        }}
      >
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
          width="100%"
          style={{ minWidth: "320px", maxHeight: "280px", display: "block" }}
          role="img"
          aria-label="BFS Search Tree diagram"
        >
          {/* Parent -> child edges */}
          {visibleNodes.map((node) => {
            if (!node.parentKey || !positions[node.parentKey]) return null;
            const from = positions[node.parentKey];
            const to = positions[node.stateKey];
            const onPath = pathKeys.has(node.stateKey) && pathKeys.has(node.parentKey);
            let edgeStroke = "#8d99ae";
            if (onPath) {
              edgeStroke = "#ef233c";
            } else if (node.side === "forward") {
              edgeStroke = "#2b2d42";
            } else if (node.side === "backward") {
              edgeStroke = "#8d99ae";
            }
            return (
              <line
                key={`edge-${node.stateKey}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={edgeStroke}
                strokeWidth={onPath ? 2.6 : 1.4}
              />
            );
          })}

          {/* Tree nodes */}
          {visibleNodes.map((node) => {
            const pos = positions[node.stateKey];
            const isRoot = node.depth === 0;
            const isGoal = node.stateKey === goalKey;
            const onPath = pathKeys.has(node.stateKey);

            let fill = "#ffffff";
            let stroke = "#8d99ae";
            let textColor = "#2b2d42";
            if (isRoot && node.side === "backward") {
              fill = "#8d99ae";
              stroke = "#2b2d42";
              textColor = "#ffffff";
            } else if (isRoot) {
              fill = "#2b2d42";
              stroke = "#2b2d42";
              textColor = "#ffffff";
            } else if (isGoal || onPath) {
              fill = "#ef233c";
              stroke = "#ef233c";
              textColor = "#ffffff";
            } else if (node.side === "forward") {
              fill = "#2b2d42";
              stroke = "#2b2d42";
              textColor = "#ffffff";
            } else if (node.side === "backward") {
              fill = "#8d99ae";
              stroke = "#2b2d42";
              textColor = "#ffffff";
            }

            const label = isRoot
              ? node.side === "backward"
                ? "GOAL"
                : "START"
              : isGoal
                ? `${node.move}*`
                : node.move;

            return (
              <g key={`node-${node.stateKey}`} transform={`translate(${pos.x}, ${pos.y})`}>
                <rect
                  x={-26}
                  y={-13}
                  width={52}
                  height={26}
                  rx={13}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={onPath || isRoot ? 2 : 1.2}
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fill={textColor}
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fontWeight={onPath || isRoot ? "700" : "600"}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
        {hasSides
          ? "Indigo: Forward | Lavender: Backward | Red: Solution path (* = Goal)"
          : "Indigo: Start | Red: Solution path (* = Goal)"}{" "}
        | Up to {MAX_PER_LEVEL} nodes per depth
      </p>
    </div>
  );
}

export default TreeView;
