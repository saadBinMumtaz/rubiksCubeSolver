import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  applyMoveInPlace,
  applyMovesToCube,
  cloneCube,
  extractFrontFaceFromCube,
} from "./cubeSim.js";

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

function getLayoutMetrics(isCompact) {
  if (isCompact) {
    return {
      nodeW: 94,
      nodeH: 48,
      hGap: 106,
      vGap: 66,
      cellPx: 5,
      maxBtPerParent: 2,
      zoom: 0.9,
    };
  }
  return {
    nodeW: 118,
    nodeH: 60,
    hGap: 134,
    vGap: 80,
    cellPx: 7,
    maxBtPerParent: 3,
    zoom: 0.96,
  };
}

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

// Mini 2D cube face rendered inside each React Flow node.
// Never defaults to green: renders an empty placeholder when state is missing.
function MiniCubeFace({ cells, size, cellPx }) {
  const count = size * size;
  const px = size <= 3 ? cellPx : Math.max(4, cellPx - 2);
  const hasRealState = Array.isArray(cells) && cells.length === count;

  if (!hasRealState) {
    const boxSize = size * px + (size - 1) + 4;
    return (
      <div
        data-face-placeholder="true"
        style={{
          width: `${boxSize}px`,
          height: `${boxSize}px`,
          backgroundColor: "#edf2f4",
          border: "1px dashed #8d99ae",
          borderRadius: "3px",
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      data-face-key={cells.join("")}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${size}, ${px}px)`,
        gap: "1px",
        padding: "2px",
        backgroundColor: "#2b2d42",
        borderRadius: "3px",
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {cells.map((letter, idx) => (
        <span
          key={idx}
          style={{
            width: `${px}px`,
            height: `${px}px`,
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
  const isCompact = Boolean(data.isCompact);
  const nodeW = isCompact ? 94 : 118;
  const nodeH = isCompact ? 48 : 60;
  const cellPx = isCompact ? 5 : 7;

  let bg = "#ffffff";
  let border = "#8d99ae";
  let borderStyle = "solid";
  let text = "#2b2d42";
  let opacity = 1;

  if (data.isCurrent) {
    bg = "#ef233c";
    border = "#2b2d42";
    text = "#ffffff";
  } else if (data.isBacktracked) {
    bg = "#edf2f4";
    border = "#8d99ae";
    borderStyle = "dashed";
    text = "#2b2d42";
    opacity = 0.86;
  } else if (data.onActivePath || data.onSolutionPath) {
    bg = "#ffffff";
    border = "#ef233c";
    text = "#2b2d42";
  } else if (data.side === "backward") {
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
      data-current-node={data.isCurrent ? "true" : undefined}
      data-active-path={data.onActivePath ? "true" : undefined}
      data-backtracked={data.isBacktracked ? "true" : undefined}
      data-node-move={data.move}
      data-node-path={Array.isArray(data.path) ? data.path.join(" ") : undefined}
      style={{
        width: `${nodeW}px`,
        minHeight: `${nodeH}px`,
        padding: isCompact ? "4px 6px" : "6px 8px",
        backgroundColor: bg,
        border: `2px ${borderStyle} ${border}`,
        borderRadius: "6px",
        color: text,
        opacity,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: isCompact ? "4px" : "6px",
        fontFamily: "var(--font-mono)",
        cursor: "pointer",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: border, width: 5, height: 5 }} />
      <Handle
        id="left-in"
        type="target"
        position={Position.Left}
        style={{ background: border, width: 5, height: 5, opacity: 0.7 }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: "1px", minWidth: 0 }}>
        <span style={{ fontSize: isCompact ? "0.7rem" : "0.78rem", fontWeight: 700, whiteSpace: "nowrap" }}>
          {data.move}
        </span>
        <span style={{ fontSize: isCompact ? "0.6rem" : "0.66rem", opacity: 0.9, whiteSpace: "nowrap" }}>
          {data.depthLabel}
        </span>
      </div>
      <MiniCubeFace cells={data.frontCells} size={data.size} cellPx={cellPx} />
      <Handle type="source" position={Position.Bottom} style={{ background: border, width: 5, height: 5 }} />
      <Handle
        id="right-out"
        type="source"
        position={Position.Right}
        style={{ background: border, width: 5, height: 5, opacity: 0.7 }}
      />
    </div>
  );
}

// Clickable pill representing collapsed sibling branches
function CollapsedBranchNode({ data }) {
  return (
    <div
      style={{
        padding: data.isCompact ? "4px 7px" : "6px 10px",
        backgroundColor: "#edf2f4",
        border: "1px dashed #2b2d42",
        borderRadius: "6px",
        color: "#2b2d42",
        fontFamily: "var(--font-mono)",
        fontSize: data.isCompact ? "0.65rem" : "0.72rem",
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: "#8d99ae", width: 5, height: 5 }} />
      <Handle
        id="left-in"
        type="target"
        position={Position.Left}
        style={{ background: "#8d99ae", width: 5, height: 5 }}
      />
      {data.label}
    </div>
  );
}

// Section banner node for Full Solve (Phase 1 vs Phase 2)
function PhaseHeaderNode({ data }) {
  return (
    <div
      style={{
        padding: data.isCompact ? "4px 8px" : "6px 12px",
        backgroundColor: data.isActivePhase ? "#ef233c" : "#2b2d42",
        border: "1px solid #2b2d42",
        borderRadius: "6px",
        color: "#ffffff",
        fontFamily: "var(--font-mono)",
        fontSize: data.isCompact ? "0.68rem" : "0.76rem",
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
function buildBfsFlow(events, stepCount, size, expandedParents, replayMode, solutionStep, isCompact) {
  const m = getLayoutMetrics(isCompact);
  const end = Math.max(0, Math.min(stepCount, events.length));
  const nodesByKey = {};
  const childrenByParent = {};
  let goalKey = null;
  let activeKey = null;

  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if ((ev.type === "enqueue" || ev.type === "solved" || ev.type === "meet") && ev.stateKey) {
      if (!nodesByKey[ev.stateKey]) {
        nodesByKey[ev.stateKey] = {
          id: ev.stateKey,
          parentId: ev.parentKey || null,
          move: ev.type === "meet" ? `${ev.move || ""} (MEET)`.trim() : ev.move || (ev.side === "backward" ? "GOAL" : "START"),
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
    } else if (ev.type === "skip" && ev.parentKey && nodesByKey[ev.parentKey]) {
      activeKey = ev.parentKey;
    }
  }

  // Trace winning solution path from goal back to root (cycle-safe)
  const solutionKeys = new Set();
  const solutionOrdered = [];
  let walk = goalKey;
  while (walk && nodesByKey[walk] && !solutionKeys.has(walk)) {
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

  const roots = childrenByParent["__ROOT__"] || [];
  if (!activeKey && roots.length > 0) {
    activeKey = roots[0];
  }

  // Trace active path from activeKey back to root — ALWAYS visible, expanded, and red (cycle-safe)
  const activePathKeys = new Set();
  let curWalk = activeKey;
  while (curWalk && nodesByKey[curWalk] && !activePathKeys.has(curWalk)) {
    activePathKeys.add(curWalk);
    curWalk = nodesByKey[curWalk].parentId;
  }

  const levels = {};
  const flowNodes = [];
  const flowEdges = [];
  const kept = new Set();
  let activeNodeCenter = null;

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
    const priority = kids.filter((k) => activePathKeys.has(k) || solutionKeys.has(k));
    const others = kids.filter((k) => !activePathKeys.has(k) && !solutionKeys.has(k));
    const ordered = [...priority, ...others];

    const maxShow = isExpanded ? ordered.length : Math.max(priority.length, MAX_SIBLINGS_COLLAPSED);
    const visibleKids = ordered.slice(0, maxShow);
    const hiddenCount = ordered.length - visibleKids.length;

    for (let i = 0; i < visibleKids.length; i++) {
      const kId = visibleKids[i];
      if (kept.has(kId)) continue;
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

  const depthNums = Object.keys(levels).map(Number).sort((a, b) => a - b);
  for (let di = 0; di < depthNums.length; di++) {
    const d = depthNums[di];
    const row = levels[d];
    const totalW = (row.length - 1) * m.hGap;
    for (let i = 0; i < row.length; i++) {
      const entry = row[i];
      const x = i * m.hGap - totalW / 2;
      const y = d * m.vGap;

      if (entry.type === "collapsed") {
        flowNodes.push({
          id: entry.id,
          type: "collapsedNode",
          position: { x, y: y + (isCompact ? 8 : 14) },
          data: { label: entry.label, parentId: entry.parentId, isCompact },
        });
        flowEdges.push({
          id: `e-${entry.parentId}-${entry.id}`,
          source: entry.parentId,
          target: entry.id,
          style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
        });
      } else {
        const n = entry.node;
        const onActive = activePathKeys.has(n.id);
        const onSol = solutionKeys.has(n.id);
        const isCurrent = n.id === activeKey;
        if (isCurrent) {
          activeNodeCenter = { x: x + m.nodeW / 2, y: y + m.nodeH / 2 };
        }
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
            isCurrent,
            onActivePath: onActive,
            onSolutionPath: onSol,
            isCompact,
            stepIdx: n.stepIdx,
          },
        });
        if (n.parentId && kept.has(n.parentId)) {
          const edgeRed =
            (onActive && activePathKeys.has(n.parentId)) ||
            (onSol && solutionKeys.has(n.parentId));
          flowEdges.push({
            id: `e-${n.parentId}-${n.id}`,
            source: n.parentId,
            target: n.id,
            style: {
              stroke: edgeRed ? "#ef233c" : n.side === "backward" ? "#8d99ae" : "#2b2d42",
              strokeWidth: edgeRed ? 2.6 : 1.5,
            },
          });
        }
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges, activeNodeCenter };
}

// Group backtracked events directly by their parent node depth (keeping the real stack path)
function groupBacktracksByParent(events, end, phaseFilter = null) {
  const byParent = {};
  for (let i = 0; i < end; i++) {
    const ev = events[i];
    if (ev.type !== "backtrack") continue;
    if (phaseFilter !== null && (ev.phase || 1) !== phaseFilter) continue;
    const parentStack = Array.isArray(ev.stack) ? ev.stack : [];
    const parentDepth = parentStack.length;
    if (!byParent[parentDepth]) byParent[parentDepth] = [];
    byParent[parentDepth].push({
      id: `bt-${i}`,
      move: ev.move || "?",
      depth: parentDepth + 1,
      parentDepth,
      path: [...parentStack, ev.move],
      stepIdx: i,
    });
  }
  return byParent;
}

// Attach backtracked nodes directly beside their parent (horizontal row at parent.y), zero clipping
function attachBacktracksBesideParents(
  flowNodes,
  flowEdges,
  nodeByDepth,
  byParent,
  startCube,
  size,
  metrics,
  isCompact,
  prefix
) {
  const depths = Object.keys(byParent)
    .map(Number)
    .sort((a, b) => a - b);

  for (let di = 0; di < depths.length; di++) {
    const pDepth = depths[di];
    const parentRef = nodeByDepth[pDepth];
    if (!parentRef) continue;

    const list = byParent[pDepth];
    // Show the most recent backtracks directly beside this parent
    const shown = list.slice(-metrics.maxBtPerParent);
    const hidden = list.length - shown.length;

    let prevSource = parentRef.id;
    shown.forEach((bt, slotIdx) => {
      const bx = parentRef.x + (slotIdx + 1) * metrics.hGap;
      const by = parentRef.y;
      const btNodeId = `${prefix}-${bt.id}`;
      const btCube = applyMovesToCube(startCube, bt.path);
      const btFront = extractFrontFaceFromCube(btCube);

      flowNodes.push({
        id: btNodeId,
        type: "cubeNode",
        position: { x: bx, y: by },
        data: {
          move: bt.move,
          depthLabel: `undone d=${bt.depth}`,
          frontCells: btFront,
          path: bt.path,
          size,
          isBacktracked: true,
          isCompact,
          stepIdx: bt.stepIdx,
        },
      });
      flowEdges.push({
        id: `e-${prevSource}-${btNodeId}`,
        source: prevSource,
        sourceHandle: "right-out",
        target: btNodeId,
        targetHandle: "left-in",
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
      prevSource = btNodeId;
    });

    if (hidden > 0) {
      const moreId = `${prefix}-more-${pDepth}`;
      const mx = parentRef.x + (shown.length + 1) * metrics.hGap;
      flowNodes.push({
        id: moreId,
        type: "collapsedNode",
        position: { x: mx, y: parentRef.y + (isCompact ? 10 : 14) },
        data: { label: `+${hidden} undone`, isCompact },
      });
      flowEdges.push({
        id: `e-${prevSource}-${moreId}`,
        source: prevSource,
        sourceHandle: "right-out",
        target: moreId,
        targetHandle: "left-in",
        style: { stroke: "#8d99ae", strokeWidth: 1.2, strokeDasharray: "4 3" },
      });
    }
  }
}

// Build top-down tree layout for Full Solve (Phase 1 + Phase 2), DFS, and Reverse.
// Every node computes its exact real cube state from startCube + its move path.
function buildPathTreeFlow(
  events,
  stepCount,
  size,
  method,
  solutionMoves,
  replayMode,
  solutionStep,
  startCube,
  isCompact
) {
  const m = getLayoutMetrics(isCompact);
  const end = Math.max(0, Math.min(stepCount, events.length));
  const flowNodes = [];
  const flowEdges = [];
  let activeNodeCenter = null;

  // Incremental cube state along the main path so every node gets its exact real front face
  const runningCube = cloneCube(startCube);

  if (method === "full_solve") {
    const activeEvent = end > 0 ? events[end - 1] : null;
    const isSolvedNow = replayMode === "solution" || activeEvent?.type === "solved";

    let p1Count = 0;
    const p1DoneEv = events.find((e) => e.type === "phase1_done" && Array.isArray(e.stack));
    if (p1DoneEv) {
      p1Count = p1DoneEv.stack.length;
    } else {
      for (let i = 0; i < events.length; i++) {
        if (events[i].phase === 2 && Array.isArray(events[i].stack)) {
          p1Count = Math.max(0, events[i].stack.length - (events[i].type === "push" ? 1 : 0));
          break;
        }
      }
    }

    const activePhase =
      replayMode === "solution"
        ? solutionStep <= p1Count
          ? 1
          : 2
        : activeEvent?.phase || 1;

    const activeStack = activeEvent && Array.isArray(activeEvent.stack) ? activeEvent.stack : [];
    const displayMoves = isSolvedNow && solutionMoves.length > 0 ? solutionMoves : activeStack;

    if (p1Count === 0 && displayMoves.length > 0 && activePhase === 2) {
      p1Count = Math.min(displayMoves.length, Math.ceil(displayMoves.length / 2));
    }

    const p1Moves = activePhase === 1 && !isSolvedNow ? displayMoves : displayMoves.slice(0, p1Count);
    const p2Moves = activePhase === 2 || isSolvedNow ? displayMoves.slice(p1Count) : [];
    const activeIdx = replayMode === "solution" ? solutionStep : displayMoves.length;

    const HEADER_H = isCompact ? 34 : 42;
    let curY = 0;

    // Phase 1 section header
    flowNodes.push({
      id: "phase-1-hdr",
      type: "phaseHeader",
      position: { x: 0, y: curY },
      data: {
        label: `Phase 1: Reduce to G1 (${p1Moves.length} ${p1Moves.length === 1 ? "move" : "moves"})`,
        isActivePhase: activePhase === 1,
        isCompact,
      },
    });
    curY += HEADER_H;

    // Root START node
    const startId = "fs-start";
    const isStartCurr = activeIdx === 0;
    if (isStartCurr) {
      activeNodeCenter = { x: m.nodeW / 2, y: curY + m.nodeH / 2 };
    }
    flowNodes.push({
      id: startId,
      type: "cubeNode",
      position: { x: 0, y: curY },
      data: {
        move: "START",
        depthLabel: "P1 d=0",
        frontCells: extractFrontFaceFromCube(runningCube),
        path: [],
        size,
        isRoot: true,
        isCurrent: isStartCurr,
        onActivePath: true,
        onSolutionPath: isSolvedNow,
        isCompact,
      },
    });

    const nodeByDepth = { 0: { id: startId, x: 0, y: curY } };
    let prevId = startId;
    const pathSoFar = [];
    curY += m.vGap;

    for (let i = 0; i < p1Moves.length; i++) {
      const move = p1Moves[i];
      pathSoFar.push(move);
      if (runningCube) applyMoveInPlace(runningCube, move);

      const id = `fs-p1-${i}`;
      const stepNumber = i + 1;
      const isCurr = stepNumber === activeIdx;
      const onActive = stepNumber <= activeIdx;

      if (isCurr) {
        activeNodeCenter = { x: m.nodeW / 2, y: curY + m.nodeH / 2 };
      }
      nodeByDepth[stepNumber] = { id, x: 0, y: curY };

      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x: 0, y: curY },
        data: {
          move,
          depthLabel: `P1 d=${stepNumber}`,
          frontCells: extractFrontFaceFromCube(runningCube),
          path: pathSoFar.slice(),
          size,
          side: "forward",
          isCurrent: isCurr,
          onActivePath: onActive,
          onSolutionPath: isSolvedNow,
          isCompact,
        },
      });
      flowEdges.push({
        id: `e-${prevId}-${id}`,
        source: prevId,
        target: id,
        style: {
          stroke: onActive || isSolvedNow ? "#ef233c" : "#2b2d42",
          strokeWidth: onActive || isSolvedNow ? 2.6 : 1.5,
        },
      });
      prevId = id;
      curY += m.vGap;
    }

    // Attach Phase 1 backtracked nodes directly beside their parent
    const p1BtByParent = groupBacktracksByParent(events, end, 1);
    attachBacktracksBesideParents(
      flowNodes,
      flowEdges,
      nodeByDepth,
      p1BtByParent,
      startCube,
      size,
      m,
      isCompact,
      "fs-p1"
    );

    // Phase 2 section header
    curY += 8;
    flowNodes.push({
      id: "phase-2-hdr",
      type: "phaseHeader",
      position: { x: 0, y: curY },
      data: {
        label:
          p2Moves.length > 0
            ? `Phase 2: Solve inside G1 (${p2Moves.length} ${p2Moves.length === 1 ? "move" : "moves"})`
            : "Phase 2: Solve inside G1 (pending G1)",
        isActivePhase: activePhase === 2,
        isCompact,
      },
    });
    curY += HEADER_H;

    for (let i = 0; i < p2Moves.length; i++) {
      const move = p2Moves[i];
      pathSoFar.push(move);
      if (runningCube) applyMoveInPlace(runningCube, move);

      const id = `fs-p2-${i}`;
      const stepNumber = p1Moves.length + i + 1;
      const isGoal = isSolvedNow && stepNumber === displayMoves.length && solutionMoves.length > 0;
      const isCurr = stepNumber === activeIdx;
      const onActive = stepNumber <= activeIdx;

      if (isCurr) {
        activeNodeCenter = { x: m.nodeW / 2, y: curY + m.nodeH / 2 };
      }
      nodeByDepth[stepNumber] = { id, x: 0, y: curY };

      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x: 0, y: curY },
        data: {
          move: isGoal ? `${move} (GOAL)` : move,
          depthLabel: `P2 d=${stepNumber}`,
          frontCells: extractFrontFaceFromCube(runningCube),
          path: pathSoFar.slice(),
          size,
          side: "forward",
          isCurrent: isCurr,
          onActivePath: onActive,
          onSolutionPath: isSolvedNow,
          isCompact,
        },
      });
      flowEdges.push({
        id: `e-${prevId}-${id}`,
        source: prevId,
        target: id,
        style: {
          stroke: onActive || isSolvedNow ? "#ef233c" : "#2b2d42",
          strokeWidth: onActive || isSolvedNow ? 2.6 : 1.5,
        },
      });
      prevId = id;
      curY += m.vGap;
    }

    // Attach Phase 2 backtracked nodes directly beside their parent
    const p2BtByParent = groupBacktracksByParent(events, end, 2);
    attachBacktracksBesideParents(
      flowNodes,
      flowEdges,
      nodeByDepth,
      p2BtByParent,
      startCube,
      size,
      m,
      isCompact,
      "fs-p2"
    );

    return { nodes: flowNodes, edges: flowEdges, activeNodeCenter, activePhase };
  }

  // Standard DFS or Reverse top-down path tree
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

  const isRootCurr = activeIdx === 0;
  if (isRootCurr) {
    activeNodeCenter = { x: m.nodeW / 2, y: m.nodeH / 2 };
  }

  flowNodes.push({
    id: "pt-root",
    type: "cubeNode",
    position: { x: 0, y: 0 },
    data: {
      move: "START",
      depthLabel: "d=0",
      frontCells: extractFrontFaceFromCube(runningCube),
      path: [],
      size,
      isRoot: true,
      isCurrent: isRootCurr,
      onActivePath: true,
      onSolutionPath: true,
      isCompact,
    },
  });

  const nodeByDepth = { 0: { id: "pt-root", x: 0, y: 0 } };
  let prevId = "pt-root";
  const pathSoFar = [];
  const isSolvedNow = replayMode === "solution" || (activeEvent && activeEvent.type === "solved");

  for (let i = 0; i < movesToShow.length; i++) {
    const move = movesToShow[i];
    pathSoFar.push(move);
    if (runningCube) applyMoveInPlace(runningCube, move);

    const id = `pt-${i}`;
    const stepNum = i + 1;
    const y = stepNum * m.vGap;
    const isGoal = isSolvedNow && stepNum === movesToShow.length && solutionMoves.length > 0;
    const isCurr = stepNum === activeIdx;
    const onActive = stepNum <= activeIdx;

    if (isCurr) {
      activeNodeCenter = { x: m.nodeW / 2, y: y + m.nodeH / 2 };
    }
    nodeByDepth[stepNum] = { id, x: 0, y };

    flowNodes.push({
      id,
      type: "cubeNode",
      position: { x: 0, y },
      data: {
        move: isGoal ? `${move} (GOAL)` : move,
        depthLabel: `d=${stepNum}`,
        frontCells: extractFrontFaceFromCube(runningCube),
        path: pathSoFar.slice(),
        size,
        side: "forward",
        isCurrent: isCurr,
        onActivePath: onActive,
        onSolutionPath: isSolvedNow,
        isCompact,
      },
    });
    flowEdges.push({
      id: `e-${prevId}-${id}`,
      source: prevId,
      target: id,
      style: {
        stroke: onActive || isSolvedNow ? "#ef233c" : "#2b2d42",
        strokeWidth: onActive || isSolvedNow ? 2.6 : 1.5,
      },
    });
    prevId = id;
  }

  if (method === "dfs") {
    const dfsBtByParent = groupBacktracksByParent(events, end, null);
    attachBacktracksBesideParents(
      flowNodes,
      flowEdges,
      nodeByDepth,
      dfsBtByParent,
      startCube,
      size,
      m,
      isCompact,
      "dfs"
    );
  }

  return { nodes: flowNodes, edges: flowEdges, activeNodeCenter };
}

function SearchGraphCanvas({
  events,
  stepCount,
  method,
  size,
  solutionMoves,
  replayMode,
  solutionStep,
  startCube,
  solveKey,
  isVisible,
  expandedParents,
  onNodeClick,
}) {
  const containerRef = useRef(null);
  const userMovedRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const programmaticTimerRef = useRef(null);
  const wasHiddenRef = useRef(false);
  const focusCameraRef = useRef(null);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [containerWidth, setContainerWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );
  const reactFlow = useReactFlow();

  const isCompact = containerWidth < 520;

  const { nodes, edges, activeNodeCenter, activePhase } = useMemo(() => {
    if (!events || events.length === 0) {
      return { nodes: [], edges: [], activeNodeCenter: null, activePhase: null };
    }
    if (method === "bfs" || method === "two_way_bfs") {
      return buildBfsFlow(
        events,
        stepCount,
        size,
        expandedParents,
        replayMode,
        solutionStep,
        isCompact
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
      startCube,
      isCompact
    );
  }, [
    events,
    stepCount,
    size,
    method,
    expandedParents,
    replayMode,
    solutionStep,
    solutionMoves,
    startCube,
    isCompact,
  ]);

  const focusCamera = useCallback(
    (instant = false) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) {
        wasHiddenRef.current = true;
        return;
      }

      programmaticMoveRef.current = true;
      if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 100);

      if (activeNodeCenter) {
        const m = getLayoutMetrics(rect.width < 520);
        // Shift camera slightly right on path trees so parent + current + backtracked siblings are framed together
        const isPathTree = method !== "bfs" && method !== "two_way_bfs";
        const offsetX = isPathTree ? (rect.width < 520 ? 52 : 90) : 0;
        reactFlow.setCenter(activeNodeCenter.x + offsetX, activeNodeCenter.y, {
          zoom: m.zoom,
          duration: 0,
        });
      } else {
        reactFlow.fitView({ padding: 0.2, duration: 0 });
      }
    },
    [activeNodeCenter, method, reactFlow]
  );

  focusCameraRef.current = focusCamera;

  // Reset user pan/zoom lock whenever a new solve is loaded
  useEffect(() => {
    userMovedRef.current = false;
    setCameraPaused(false);
  }, [solveKey]);

  // Follow the active node whenever it moves (unless user manually panned/zoomed)
  useEffect(() => {
    if (userMovedRef.current) return;
    focusCamera(true);
  }, [focusCamera, solveKey, stepCount, solutionStep, replayMode]);

  // Re-fit / re-center immediately when mobile Graph tab becomes visible
  useEffect(() => {
    if (!isVisible) {
      wasHiddenRef.current = true;
      return;
    }
    const raf = requestAnimationFrame(() => {
      if (!userMovedRef.current) focusCamera(true);
    });
    const timer = setTimeout(() => {
      if (!userMovedRef.current) focusCamera(true);
    }, 60);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [isVisible, focusCamera]);

  // ResizeObserver: update compact mode and re-center when container becomes visible or resizes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    let lastW = 0;
    let lastH = 0;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width < 20 || height < 20) {
        wasHiddenRef.current = true;
        return;
      }
      setContainerWidth(Math.round(width));
      const changed = Math.abs(width - lastW) > 4 || Math.abs(height - lastH) > 4;
      if (wasHiddenRef.current || changed) {
        wasHiddenRef.current = false;
        lastW = width;
        lastH = height;
        if (!userMovedRef.current) {
          requestAnimationFrame(() => {
            if (focusCameraRef.current) focusCameraRef.current(true);
          });
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function handleMoveStart(event) {
    if (!event || programmaticMoveRef.current) return;
    if (event.type && !["mousedown", "pointerdown", "touchstart", "wheel"].includes(event.type)) {
      return;
    }
    userMovedRef.current = true;
    setCameraPaused(true);
  }

  function handleResumeFollow() {
    userMovedRef.current = false;
    setCameraPaused(false);
    focusCamera(false);
  }

  return (
    <div
      ref={containerRef}
      className="graph-canvas-wrap"
      aria-label="Interactive search graph"
      data-active-phase={activePhase || undefined}
      style={{ position: "relative" }}
    >
      {cameraPaused && (
        <button
          type="button"
          className="graph-follow-btn"
          onClick={handleResumeFollow}
        >
          Follow Current Node
        </button>
      )}
      <ReactFlow
        style={{ backgroundColor: "#edf2f4" }}
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={onNodeClick}
        onMoveStart={handleMoveStart}
        minZoom={0.25}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background bgColor="#edf2f4" color="#8d99ae" gap={20} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

function SearchGraph({
  events = [],
  stepCount = 0,
  method = "",
  size = 3,
  solutionMoves = [],
  replayMode = "search",
  solutionStep = 0,
  startCube = null,
  isVisible = true,
  onSelectStep = null,
}) {
  const [expandedParents, setExpandedParents] = useState({});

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
        Scramble the cube and click Solve to inspect the search graph. Use Space to play/pause and Left/Right arrows to step.
      </div>
    );
  }

  const solveKey = `${method}-${events.length}-${solutionMoves.join(",")}`;

  return (
    <ReactFlowProvider>
      <SearchGraphCanvas
        events={events}
        stepCount={stepCount}
        method={method}
        size={size}
        solutionMoves={solutionMoves}
        replayMode={replayMode}
        solutionStep={solutionStep}
        startCube={startCube}
        solveKey={solveKey}
        isVisible={isVisible}
        expandedParents={expandedParents}
        onNodeClick={handleNodeClick}
      />
    </ReactFlowProvider>
  );
}

export default SearchGraph;
