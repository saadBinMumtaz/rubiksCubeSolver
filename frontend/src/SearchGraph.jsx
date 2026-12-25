import { useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

// Standard Rubik's cube sticker colors (only color exception in UI)
const STICKER_HEX = {
  W: "#f8fafc",
  R: "#ef4444",
  G: "#22c55e",
  Y: "#eab308",
  O: "#f97316",
  B: "#2563eb",
};

const MAX_SIBLINGS_COLLAPSED = 2;
const NODE_W = 112;
const NODE_H = 70;
const H_GAP = 128;
const V_GAP = 96;

// Extract the Front face (index 2 in U, R, F, D, L, B) from a flat 6*N*N stateKey
function extractFrontFace(stateKey, size) {
  if (!stateKey || stateKey.length < 6 * size * size) {
    return null;
  }
  const area = size * size;
  const fStart = 2 * area;
  const cells = [];
  for (let i = 0; i < area; i++) {
    cells.push(stateKey[fStart + i]);
  }
  return cells;
}

// Mini 2D cube face rendered inside each React Flow node
function MiniCubeFace({ cells, size }) {
  const count = size * size;
  const letters = cells && cells.length === count ? cells : Array(count).fill("G");
  const cellPx = size <= 3 ? 7 : 5;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${size}, ${cellPx}px)`,
        gap: "1px",
        padding: "2px",
        backgroundColor: "#2b2d42",
        borderRadius: "3px",
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {letters.map((letter, idx) => (
        <span
          key={idx}
          style={{
            width: `${cellPx}px`,
            height: `${cellPx}px`,
            backgroundColor: STICKER_HEX[letter] || "#edf2f4",
            display: "block",
          }}
        />
      ))}
    </div>
  );
}

// Custom React Flow node card: Move + Depth + Mini Cube Face
function CubeFlowNode({ data }) {
  let bg = "#ffffff";
  let border = "#8d99ae";
  let text = "#2b2d42";

  if (data.isCurrent) {
    bg = "#ef233c";
    border = "#2b2d42";
    text = "#ffffff";
  } else if (data.onSolutionPath) {
    bg = "#ffffff";
    border = "#ef233c";
    text = "#2b2d42";
  } else if (data.side === "backward" || data.isBacktracked) {
    bg = "#8d99ae";
    border = "#2b2d42";
    text = "#ffffff";
  } else if (data.side === "forward" || data.isRoot) {
    bg = "#2b2d42";
    border = "#2b2d42";
    text = "#ffffff";
  }

  return (
    <div
      style={{
        width: `${NODE_W}px`,
        minHeight: `${NODE_H - 12}px`,
        padding: "6px 8px",
        backgroundColor: bg,
        border: `2px solid ${border}`,
        borderRadius: "6px",
        color: text,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "6px",
        fontFamily: "var(--font-mono)",
        cursor: "pointer",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: border, width: 6, height: 6 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
        <span style={{ fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap" }}>
          {data.move}
        </span>
        <span style={{ fontSize: "0.66rem", opacity: 0.9 }}>
          {data.depthLabel}
        </span>
      </div>
      <MiniCubeFace cells={data.frontCells} size={data.size} />
      <Handle type="source" position={Position.Bottom} style={{ background: border, width: 6, height: 6 }} />
    </div>
  );
}

// Clickable pill representing collapsed sibling branches
function CollapsedBranchNode({ data }) {
  return (
    <div
      style={{
        padding: "6px 10px",
        backgroundColor: "#edf2f4",
        border: "1px dashed #2b2d42",
        borderRadius: "6px",
        color: "#2b2d42",
        fontFamily: "var(--font-mono)",
        fontSize: "0.72rem",
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: "#8d99ae", width: 5, height: 5 }} />
      {data.label}
    </div>
  );
}

// Section banner node for Full Solve (Phase 1 vs Phase 2)
function PhaseHeaderNode({ data }) {
  return (
    <div
      style={{
        padding: "6px 12px",
        backgroundColor: "#2b2d42",
        border: "1px solid #2b2d42",
        borderRadius: "6px",
        color: "#ffffff",
        fontFamily: "var(--font-mono)",
        fontSize: "0.76rem",
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {data.label}
    </div>
  );
}

const NODE_TYPES = {
  cubeNode: CubeFlowNode,
  collapsedNode: CollapsedBranchNode,
  phaseHeader: PhaseHeaderNode,
};

// Build tree layout for BFS / Two-Way BFS events up to stepCount
function buildBfsFlow(events, stepCount, size, expandedParents, replayMode, solutionStep, solutionMoves) {
  const end = Math.max(0, Math.min(stepCount, events.length));
  const nodesByKey = {};
  const childrenByParent = {};
  let goalKey = null;
  let activeKey = null;

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if ((ev.type === "enqueue" || ev.type === "solved") && ev.stateKey) {
      if (!nodesByKey[ev.stateKey]) {
        nodesByKey[ev.stateKey] = {
          id: ev.stateKey,
          parentId: ev.parentKey || null,
          move: ev.move || (ev.side === "backward" ? "GOAL" : "START"),
          depth: ev.depth || 0,
          side: ev.side || "forward",
          stateKey: ev.stateKey,
          stepIdx: i,
        };
        const pKey = ev.parentKey || "__ROOT__";
        if (!childrenByParent[pKey]) childrenByParent[pKey] = [];
        childrenByParent[pKey].push(ev.stateKey);
      }
      if (ev.type === "solved") goalKey = ev.stateKey;
      activeKey = ev.stateKey;
    } else if (ev.type === "dequeue" && ev.stateKey) {
      activeKey = ev.stateKey;
    }
  }

  // Trace winning solution path from goal back to root
  const solutionKeys = new Set();
  const solutionOrdered = [];
  let walk = goalKey;
  while (walk && nodesByKey[walk]) {
    solutionKeys.add(walk);
    solutionOrdered.push(walk);
    walk = nodesByKey[walk].parentId;
  }
  solutionOrdered.reverse();

  // In Solution Playback mode, highlight the node matching current solutionStep
  if (replayMode === "solution" && solutionOrdered.length > 0) {
    const idx = Math.max(0, Math.min(solutionStep, solutionOrdered.length - 1));
    activeKey = solutionOrdered[idx];
  }

  // BFS traversal over kept nodes with sibling collapsing
  const roots = childrenByParent["__ROOT__"] || [];
  const levels = {};
  const flowNodes = [];
  const flowEdges = [];
  const kept = new Set();

  function addNodeToLevel(depth, item) {
    if (!levels[depth]) levels[depth] = [];
    levels[depth].push(item);
  }

  const queue = [];
  for (let i = 0; i < roots.length; i++) {
    const rId = roots[i];
    kept.add(rId);
    queue.push(rId);
    addNodeToLevel(0, { type: "cube", node: nodesByKey[rId] });
  }

  while (queue.length > 0) {
    const parentId = queue.shift();
    const parent = nodesByKey[parentId];
    const kids = childrenByParent[parentId] || [];
    if (kids.length === 0) continue;

    const isExpanded = Boolean(expandedParents[parentId]);
    // Prioritize solution-path & active children first
    const priority = kids.filter((k) => solutionKeys.has(k) || k === activeKey);
    const others = kids.filter((k) => !solutionKeys.has(k) && k !== activeKey);
    const ordered = [...priority, ...others];

    const maxShow = isExpanded ? ordered.length : Math.max(priority.length, MAX_SIBLINGS_COLLAPSED);
    const visibleKids = ordered.slice(0, maxShow);
    const hiddenCount = ordered.length - visibleKids.length;

    for (let i = 0; i < visibleKids.length; i++) {
      const kId = visibleKids[i];
      kept.add(kId);
      queue.push(kId);
      addNodeToLevel(parent.depth + 1, { type: "cube", node: nodesByKey[kId] });
    }

    if (hiddenCount > 0) {
      addNodeToLevel(parent.depth + 1, {
        type: "collapsed",
        id: `collapse-${parentId}`,
        parentId,
        label: `+${hiddenCount} more`,
      });
    }
  }

  // Position nodes cleanly by depth level
  const depthNums = Object.keys(levels).map(Number).sort((a, b) => a - b);
  for (let di = 0; di < depthNums.length; di++) {
    const d = depthNums[di];
    const row = levels[d];
    const totalW = (row.length - 1) * H_GAP;
    for (let i = 0; i < row.length; i++) {
      const entry = row[i];
      const x = i * H_GAP - totalW / 2;
      const y = d * V_GAP;

      if (entry.type === "collapsed") {
        flowNodes.push({
          id: entry.id,
          type: "collapsedNode",
          position: { x, y: y + 14 },
          data: { label: entry.label, parentId: entry.parentId },
        });
        flowEdges.push({
          id: `e-${entry.parentId}-${entry.id}`,
          source: entry.parentId,
          target: entry.id,
          style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
        });
      } else {
        const n = entry.node;
        const onPath = solutionKeys.has(n.id);
        flowNodes.push({
          id: n.id,
          type: "cubeNode",
          position: { x, y },
          data: {
            move: n.id === goalKey ? `${n.move} (GOAL)` : n.move,
            depthLabel: `d=${n.depth}`,
            frontCells: extractFrontFace(n.stateKey, size),
            size,
            side: n.side,
            isRoot: n.depth === 0,
            isCurrent: n.id === activeKey,
            onSolutionPath: onPath,
            stepIdx: n.stepIdx,
          },
        });
        if (n.parentId && kept.has(n.parentId)) {
          const edgeOnPath = onPath && solutionKeys.has(n.parentId);
          flowEdges.push({
            id: `e-${n.parentId}-${n.id}`,
            source: n.parentId,
            target: n.id,
            style: {
              stroke: edgeOnPath ? "#ef233c" : n.side === "backward" ? "#8d99ae" : "#2b2d42",
              strokeWidth: edgeOnPath ? 2.6 : 1.5,
            },
          });
        }
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges };
}

// Build tree layout for DFS, Full Solve (Phase 1 + Phase 2), and Reverse Stack
function buildPathTreeFlow(events, stepCount, size, method, solutionMoves, replayMode, solutionStep, activeCubeFront) {
  const end = Math.max(0, Math.min(stepCount, events.length));
  const flowNodes = [];
  const flowEdges = [];

  if (method === "full_solve") {
    // Separate labelled Phase 1 and Phase 2 sections
    const p1Events = [];
    const p2Events = [];
    for (let i = 0; i < end; i++) {
      const ev = events[i];
      if (ev.phase === 2) p2Events.push({ ev, idx: i });
      else p1Events.push({ ev, idx: i });
    }

    // Determine Phase 1 and Phase 2 solution split from events or final moves
    const activeEvent = end > 0 ? events[end - 1] : null;
    const activeStack = activeEvent && Array.isArray(activeEvent.stack) ? activeEvent.stack : [];
    const displayMoves =
      replayMode === "solution" && solutionMoves.length > 0 ? solutionMoves : activeStack;

    // Find how many Phase 1 moves led into Phase 2
    let p1Count = 0;
    for (let i = 0; i < events.length; i++) {
      if (events[i].phase === 2 && Array.isArray(events[i].stack)) {
        p1Count = Math.max(0, events[i].stack.length - 1);
        break;
      }
    }
    if (p1Count === 0 && displayMoves.length > 0) {
      p1Count = Math.min(displayMoves.length, Math.ceil(displayMoves.length / 2));
    }

    const p1Moves = displayMoves.slice(0, p1Count);
    const p2Moves = displayMoves.slice(p1Count);

    // Phase 1 section header
    flowNodes.push({
      id: "phase-1-hdr",
      type: "phaseHeader",
      position: { x: -240, y: 0 },
      data: { label: `Phase 1: Reduce to G1 (${p1Moves.length} moves)` },
    });

    // Root START node
    const startId = "fs-start";
    const activeIdx =
      replayMode === "solution" ? solutionStep : displayMoves.length;
    flowNodes.push({
      id: startId,
      type: "cubeNode",
      position: { x: -240, y: 54 },
      data: {
        move: "START",
        depthLabel: "P1 d=0",
        frontCells: activeIdx === 0 ? activeCubeFront : null,
        size,
        isRoot: true,
        isCurrent: activeIdx === 0,
        onSolutionPath: true,
      },
    });

    let prevId = startId;
    for (let i = 0; i < p1Moves.length; i++) {
      const id = `fs-p1-${i}`;
      const col = i % 4;
      const row = Math.floor(i / 4);
      const stepNumber = i + 1;
      const isCurr = stepNumber === activeIdx;
      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x: -240 + col * H_GAP, y: 146 + row * V_GAP },
        data: {
          move: p1Moves[i],
          depthLabel: `P1 d=${stepNumber}`,
          frontCells: isCurr ? activeCubeFront : null,
          size,
          side: "forward",
          isCurrent: isCurr,
          onSolutionPath: true,
        },
      });
      flowEdges.push({
        id: `e-${prevId}-${id}`,
        source: prevId,
        target: id,
        style: { stroke: "#ef233c", strokeWidth: 2.2 },
      });
      prevId = id;
    }

    // Collapsed Phase 1 backtracked branches count
    const p1Backtracks = p1Events.filter((x) => x.ev.type === "backtrack").length;
    if (p1Backtracks > 0) {
      const btId = "fs-p1-bt";
      flowNodes.push({
        id: btId,
        type: "collapsedNode",
        position: { x: -240 + 4 * H_GAP, y: 146 },
        data: { label: `${p1Backtracks} P1 backtracks` },
      });
      flowEdges.push({
        id: `e-${startId}-${btId}`,
        source: startId,
        target: btId,
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
    }

    // Phase 2 section header
    const p2StartY = 146 + Math.max(1, Math.ceil(p1Moves.length / 4)) * V_GAP + 24;
    flowNodes.push({
      id: "phase-2-hdr",
      type: "phaseHeader",
      position: { x: -240, y: p2StartY },
      data: { label: `Phase 2: Solve inside G1 (${p2Moves.length} moves)` },
    });

    for (let i = 0; i < p2Moves.length; i++) {
      const id = `fs-p2-${i}`;
      const col = i % 4;
      const row = Math.floor(i / 4);
      const stepNumber = p1Moves.length + i + 1;
      const isGoal = stepNumber === displayMoves.length && solutionMoves.length > 0;
      const isCurr = stepNumber === activeIdx;
      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x: -240 + col * H_GAP, y: p2StartY + 52 + row * V_GAP },
        data: {
          move: isGoal ? `${p2Moves[i]} (GOAL)` : p2Moves[i],
          depthLabel: `P2 d=${stepNumber}`,
          frontCells: isCurr ? activeCubeFront : null,
          size,
          side: "forward",
          isCurrent: isCurr,
          onSolutionPath: true,
        },
      });
      flowEdges.push({
        id: `e-${prevId}-${id}`,
        source: prevId,
        target: id,
        style: { stroke: "#ef233c", strokeWidth: 2.2 },
      });
      prevId = id;
    }

    const p2Backtracks = p2Events.filter((x) => x.ev.type === "backtrack").length;
    if (p2Backtracks > 0) {
      const bt2Id = "fs-p2-bt";
      flowNodes.push({
        id: bt2Id,
        type: "collapsedNode",
        position: { x: -240 + 4 * H_GAP, y: p2StartY + 52 },
        data: { label: `${p2Backtracks} P2 backtracks` },
      });
      flowEdges.push({
        id: `e-${prevId}-${bt2Id}`,
        source: prevId,
        target: bt2Id,
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
    }

    return { nodes: flowNodes, edges: flowEdges };
  }

  // Standard DFS or Reverse linear/branching path tree
  const activeEvent = end > 0 ? events[end - 1] : null;
  const currentStack = activeEvent && Array.isArray(activeEvent.stack) ? activeEvent.stack : [];
  const movesToShow =
    replayMode === "solution" && solutionMoves.length > 0
      ? solutionMoves
      : method === "reverse"
        ? solutionMoves.length > 0
          ? solutionMoves
          : currentStack
        : currentStack;

  const activeIdx =
    replayMode === "solution"
      ? solutionStep
      : method === "reverse"
        ? events.slice(0, end).filter((e) => e.type === "pop").length
        : currentStack.length;

  flowNodes.push({
    id: "pt-root",
    type: "cubeNode",
    position: { x: 0, y: 0 },
    data: {
      move: "START",
      depthLabel: "d=0",
      frontCells: activeIdx === 0 ? activeCubeFront : null,
      size,
      isRoot: true,
      isCurrent: activeIdx === 0,
      onSolutionPath: true,
    },
  });

  let prevId = "pt-root";
  const isSolvedNow = replayMode === "solution" || (activeEvent && activeEvent.type === "solved");
  for (let i = 0; i < movesToShow.length; i++) {
    const id = `pt-${i}`;
    const stepNum = i + 1;
    const isGoal = isSolvedNow && stepNum === movesToShow.length && solutionMoves.length > 0;
    const isCurr = stepNum === activeIdx;
    flowNodes.push({
      id,
      type: "cubeNode",
      position: { x: (i % 5) * H_GAP, y: 92 + Math.floor(i / 5) * V_GAP },
      data: {
        move: isGoal ? `${movesToShow[i]} (GOAL)` : movesToShow[i],
        depthLabel: `d=${stepNum}`,
        frontCells: isCurr ? activeCubeFront : null,
        size,
        side: "forward",
        isCurrent: isCurr,
        onSolutionPath: true,
      },
    });
    flowEdges.push({
      id: `e-${prevId}-${id}`,
      source: prevId,
      target: id,
      style: { stroke: "#ef233c", strokeWidth: 2.4 },
    });
    prevId = id;
  }

  // Show collapsed backtrack count for DFS
  if (method === "dfs") {
    const backtracks = events.slice(0, end).filter((e) => e.type === "backtrack").length;
    if (backtracks > 0) {
      flowNodes.push({
        id: "dfs-bt",
        type: "collapsedNode",
        position: { x: H_GAP * 1.5, y: 0 },
        data: { label: `${backtracks} backtracked branches` },
      });
      flowEdges.push({
        id: "e-pt-root-bt",
        source: "pt-root",
        target: "dfs-bt",
        style: { stroke: "#8d99ae", strokeWidth: 1.4, strokeDasharray: "4 3" },
      });
    }
  }

  return { nodes: flowNodes, edges: flowEdges };
}

function SearchGraph({
  events = [],
  stepCount = 0,
  method = "",
  size = 3,
  solutionMoves = [],
  replayMode = "search",
  solutionStep = 0,
  activeCubeState = null,
  onSelectStep = null,
}) {
  const [expandedParents, setExpandedParents] = useState({});

  const activeFrontCells = useMemo(() => {
    if (!activeCubeState || !activeCubeState.F) return null;
    const cells = [];
    for (let r = 0; r < activeCubeState.F.length; r++) {
      for (let c = 0; c < activeCubeState.F[r].length; c++) {
        cells.push(activeCubeState.F[r][c]);
      }
    }
    return cells;
  }, [activeCubeState]);

  const { nodes, edges } = useMemo(() => {
    if (!events || events.length === 0) {
      return { nodes: [], edges: [] };
    }
    if (method === "bfs" || method === "two_way_bfs") {
      return buildBfsFlow(
        events,
        stepCount,
        size,
        expandedParents,
        replayMode,
        solutionStep,
        solutionMoves
      );
    }
    return buildPathTreeFlow(
      events,
      stepCount,
      size,
      method,
      solutionMoves,
      replayMode,
      solutionStep,
      activeFrontCells
    );
  }, [events, stepCount, size, method, expandedParents, replayMode, solutionStep, solutionMoves, activeFrontCells]);

  function handleNodeClick(_evt, node) {
    if (node.type === "collapsedNode" && node.data && node.data.parentId) {
      setExpandedParents((prev) => ({
        ...prev,
        [node.data.parentId]: !prev[node.data.parentId],
      }));
      return;
    }
    if (onSelectStep && node.data && typeof node.data.stepIdx === "number") {
      onSelectStep(node.data.stepIdx + 1);
    }
  }

  if (!events || events.length === 0) {
    return (
      <div className="graph-empty">
        Run a solver to explore the interactive search graph (pan, zoom, fit-to-view, expand collapsed branches).
      </div>
    );
  }

  return (
    <div className="graph-canvas-wrap" aria-label="Interactive search graph">
      <ReactFlow
        key={`${method}-${events.length}`}
        style={{ backgroundColor: "#edf2f4" }}
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={handleNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background bgColor="#edf2f4" color="#8d99ae" gap={20} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export default SearchGraph;
