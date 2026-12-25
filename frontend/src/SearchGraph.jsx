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
const MAX_RECENT_BACKTRACKS = 5;
const NODE_W = 116;
const NODE_H = 62;
const H_GAP = 132;
const V_GAP = 88;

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
  let opacity = 1;

  if (data.isCurrent) {
    bg = "#ef233c";
    border = "#2b2d42";
    text = "#ffffff";
  } else if (data.isBacktracked) {
    bg = "#8d99ae";
    border = "#8d99ae";
    text = "#ffffff";
    opacity = 0.45;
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
      style={{
        width: `${NODE_W}px`,
        minHeight: `${NODE_H}px`,
        padding: "6px 8px",
        backgroundColor: bg,
        border: `2px solid ${border}`,
        borderRadius: "6px",
        color: text,
        opacity,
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
        backgroundColor: data.isActivePhase ? "#ef233c" : "#2b2d42",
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
function buildBfsFlow(events, stepCount, size, expandedParents, replayMode, solutionStep) {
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
    } else if (ev.type === "skip" && ev.parentKey && nodesByKey[ev.parentKey]) {
      activeKey = ev.parentKey;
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

  // Fallback activeKey to first root if still null
  const roots = childrenByParent["__ROOT__"] || [];
  if (!activeKey && roots.length > 0) {
    activeKey = roots[0];
  }

  // Trace active path from activeKey back to root — ALWAYS visible, expanded, and red
  const activePathKeys = new Set();
  let curWalk = activeKey;
  while (curWalk && nodesByKey[curWalk]) {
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
    // Prioritize active-path and solution-path children so they are NEVER collapsed
    const priority = kids.filter((k) => activePathKeys.has(k) || solutionKeys.has(k));
    const others = kids.filter((k) => !activePathKeys.has(k) && !solutionKeys.has(k));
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
        const onActive = activePathKeys.has(n.id);
        const onSol = solutionKeys.has(n.id);
        const isCurrent = n.id === activeKey;
        if (isCurrent) {
          activeNodeCenter = { x: x + NODE_W / 2, y: y + NODE_H / 2 };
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
              strokeWidth: edgeRed ? 2.8 : 1.5,
            },
          });
        }
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges, activeNodeCenter };
}

// Helper to collect the most recent backtracked moves up to `end`
function collectRecentBacktracks(events, end, phaseFilter = null) {
  const recent = [];
  for (let i = end - 1; i >= 0 && recent.length < MAX_RECENT_BACKTRACKS; i--) {
    const ev = events[i];
    if (ev.type !== "backtrack") continue;
    if (phaseFilter !== null && (ev.phase || 1) !== phaseFilter) continue;
    const parentDepth = Array.isArray(ev.stack) ? ev.stack.length : 0;
    recent.push({
      id: `bt-${i}`,
      move: ev.move || "?",
      depth: parentDepth + 1,
      parentDepth,
      stepIdx: i,
    });
  }
  return recent.reverse();
}

// Build tree layout for DFS, Full Solve (Phase 1 + Phase 2), and Reverse Stack
function buildPathTreeFlow(events, stepCount, size, method, solutionMoves, replayMode, solutionStep, activeCubeFront) {
  const end = Math.max(0, Math.min(stepCount, events.length));
  const flowNodes = [];
  const flowEdges = [];
  let activeNodeCenter = null;

  if (method === "full_solve") {
    const activeEvent = end > 0 ? events[end - 1] : null;
    const activePhase = replayMode === "solution" ? 2 : activeEvent?.phase || 1;
    const isSolvedNow = replayMode === "solution" || activeEvent?.type === "solved";

    // Determine exact Phase 1 move count from the first Phase 2 event in the full event list
    let p1Count = 0;
    for (let i = 0; i < events.length; i++) {
      if (events[i].phase === 2 && Array.isArray(events[i].stack)) {
        p1Count = Math.max(0, events[i].stack.length - (events[i].type === "push" ? 1 : 0));
        break;
      }
    }

    const activeStack = activeEvent && Array.isArray(activeEvent.stack) ? activeEvent.stack : [];
    const displayMoves =
      isSolvedNow && solutionMoves.length > 0 ? solutionMoves : activeStack;

    if (p1Count === 0 && displayMoves.length > 0 && activePhase === 2) {
      p1Count = Math.min(displayMoves.length, Math.ceil(displayMoves.length / 2));
    }

    const p1Moves = activePhase === 1 && !isSolvedNow ? displayMoves : displayMoves.slice(0, p1Count);
    const p2Moves = activePhase === 2 || isSolvedNow ? displayMoves.slice(p1Count) : [];

    const activeIdx =
      replayMode === "solution" ? solutionStep : displayMoves.length;

    const COLS = 3;
    const BASE_X = 0;

    // Phase 1 section header
    flowNodes.push({
      id: "phase-1-hdr",
      type: "phaseHeader",
      position: { x: BASE_X, y: 0 },
      data: {
        label: `Phase 1: Reduce to G1 (${p1Moves.length} moves)`,
        isActivePhase: activePhase === 1 && !isSolvedNow,
      },
    });

    // Root START node
    const startId = "fs-start";
    const isStartCurr = activeIdx === 0;
    if (isStartCurr) {
      activeNodeCenter = { x: BASE_X + NODE_W / 2, y: 48 + NODE_H / 2 };
    }
    flowNodes.push({
      id: startId,
      type: "cubeNode",
      position: { x: BASE_X, y: 48 },
      data: {
        move: "START",
        depthLabel: "P1 d=0",
        frontCells: isStartCurr ? activeCubeFront : null,
        size,
        isRoot: true,
        isCurrent: isStartCurr,
        onActivePath: true,
        onSolutionPath: isSolvedNow,
      },
    });

    const nodeByDepth = { 0: { id: startId, x: BASE_X, y: 48 } };
    let prevId = startId;

    for (let i = 0; i < p1Moves.length; i++) {
      const id = `fs-p1-${i}`;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = BASE_X + col * H_GAP;
      const y = 136 + row * V_GAP;
      const stepNumber = i + 1;
      const isCurr = stepNumber === activeIdx;
      const onActive = stepNumber <= activeIdx;

      if (isCurr) {
        activeNodeCenter = { x: x + NODE_W / 2, y: y + NODE_H / 2 };
      }
      nodeByDepth[stepNumber] = { id, x, y };

      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x, y },
        data: {
          move: p1Moves[i],
          depthLabel: `P1 d=${stepNumber}`,
          frontCells: isCurr ? activeCubeFront : null,
          size,
          side: "forward",
          isCurrent: isCurr,
          onActivePath: onActive,
          onSolutionPath: isSolvedNow,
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

    // Recently backtracked Phase 1 nodes (faded)
    const p1RecentBt = collectRecentBacktracks(events, end, 1);
    const p1TotalBt = events.slice(0, end).filter((e) => e.type === "backtrack" && (e.phase || 1) === 1).length;
    p1RecentBt.forEach((bt, idx) => {
      const parentRef = nodeByDepth[bt.parentDepth] || nodeByDepth[0];
      const bx = BASE_X + COLS * H_GAP;
      const by = 136 + idx * 72;
      flowNodes.push({
        id: `fs-p1-${bt.id}`,
        type: "cubeNode",
        position: { x: bx, y: by },
        data: {
          move: bt.move,
          depthLabel: `P1 pruned d=${bt.depth}`,
          frontCells: null,
          size,
          isBacktracked: true,
          stepIdx: bt.stepIdx,
        },
      });
      flowEdges.push({
        id: `e-${parentRef.id}-fs-p1-${bt.id}`,
        source: parentRef.id,
        target: `fs-p1-${bt.id}`,
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
    });

    if (p1TotalBt > p1RecentBt.length) {
      flowNodes.push({
        id: "fs-p1-bt-more",
        type: "collapsedNode",
        position: { x: BASE_X + COLS * H_GAP, y: 136 + p1RecentBt.length * 72 },
        data: { label: `+${p1TotalBt - p1RecentBt.length} P1 backtracks` },
      });
    }

    // Phase 2 section header
    const p1RowsHeight = Math.max(
      Math.max(1, Math.ceil(p1Moves.length / COLS)) * V_GAP,
      p1RecentBt.length * 72
    );
    const p2StartY = 136 + p1RowsHeight + 32;

    flowNodes.push({
      id: "phase-2-hdr",
      type: "phaseHeader",
      position: { x: BASE_X, y: p2StartY },
      data: {
        label:
          p2Moves.length > 0
            ? `Phase 2: Solve inside G1 (${p2Moves.length} moves)`
            : "Phase 2: Solve inside G1 (pending G1)",
        isActivePhase: activePhase === 2,
      },
    });

    for (let i = 0; i < p2Moves.length; i++) {
      const id = `fs-p2-${i}`;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = BASE_X + col * H_GAP;
      const y = p2StartY + 48 + row * V_GAP;
      const stepNumber = p1Moves.length + i + 1;
      const isGoal = isSolvedNow && stepNumber === displayMoves.length && solutionMoves.length > 0;
      const isCurr = stepNumber === activeIdx;
      const onActive = stepNumber <= activeIdx;

      if (isCurr) {
        activeNodeCenter = { x: x + NODE_W / 2, y: y + NODE_H / 2 };
      }
      nodeByDepth[stepNumber] = { id, x, y };

      flowNodes.push({
        id,
        type: "cubeNode",
        position: { x, y },
        data: {
          move: isGoal ? `${p2Moves[i]} (GOAL)` : p2Moves[i],
          depthLabel: `P2 d=${stepNumber}`,
          frontCells: isCurr ? activeCubeFront : null,
          size,
          side: "forward",
          isCurrent: isCurr,
          onActivePath: onActive,
          onSolutionPath: isSolvedNow,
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

    // Recently backtracked Phase 2 nodes (faded)
    const p2RecentBt = collectRecentBacktracks(events, end, 2);
    const p2TotalBt = events.slice(0, end).filter((e) => e.type === "backtrack" && e.phase === 2).length;
    p2RecentBt.forEach((bt, idx) => {
      const parentRef = nodeByDepth[bt.parentDepth] || nodeByDepth[p1Moves.length] || nodeByDepth[0];
      const bx = BASE_X + COLS * H_GAP;
      const by = p2StartY + 48 + idx * 72;
      flowNodes.push({
        id: `fs-p2-${bt.id}`,
        type: "cubeNode",
        position: { x: bx, y: by },
        data: {
          move: bt.move,
          depthLabel: `P2 pruned d=${bt.depth}`,
          frontCells: null,
          size,
          isBacktracked: true,
          stepIdx: bt.stepIdx,
        },
      });
      flowEdges.push({
        id: `e-${parentRef.id}-fs-p2-${bt.id}`,
        source: parentRef.id,
        target: `fs-p2-${bt.id}`,
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
    });

    if (p2TotalBt > p2RecentBt.length) {
      flowNodes.push({
        id: "fs-p2-bt-more",
        type: "collapsedNode",
        position: { x: BASE_X + COLS * H_GAP, y: p2StartY + 48 + p2RecentBt.length * 72 },
        data: { label: `+${p2TotalBt - p2RecentBt.length} P2 backtracks` },
      });
    }

    return { nodes: flowNodes, edges: flowEdges, activeNodeCenter };
  }

  // Standard DFS or Reverse path tree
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
    activeNodeCenter = { x: NODE_W / 2, y: NODE_H / 2 };
  }

  flowNodes.push({
    id: "pt-root",
    type: "cubeNode",
    position: { x: 0, y: 0 },
    data: {
      move: "START",
      depthLabel: "d=0",
      frontCells: isRootCurr ? activeCubeFront : null,
      size,
      isRoot: true,
      isCurrent: isRootCurr,
      onActivePath: true,
      onSolutionPath: true,
    },
  });

  const COLS = 3;
  const nodeByDepth = { 0: { id: "pt-root", x: 0, y: 0 } };
  let prevId = "pt-root";
  const isSolvedNow = replayMode === "solution" || (activeEvent && activeEvent.type === "solved");

  for (let i = 0; i < movesToShow.length; i++) {
    const id = `pt-${i}`;
    const stepNum = i + 1;
    const x = (i % COLS) * H_GAP;
    const y = 88 + Math.floor(i / COLS) * V_GAP;
    const isGoal = isSolvedNow && stepNum === movesToShow.length && solutionMoves.length > 0;
    const isCurr = stepNum === activeIdx;
    const onActive = stepNum <= activeIdx;

    if (isCurr) {
      activeNodeCenter = { x: x + NODE_W / 2, y: y + NODE_H / 2 };
    }
    nodeByDepth[stepNum] = { id, x, y };

    flowNodes.push({
      id,
      type: "cubeNode",
      position: { x, y },
      data: {
        move: isGoal ? `${movesToShow[i]} (GOAL)` : movesToShow[i],
        depthLabel: `d=${stepNum}`,
        frontCells: isCurr ? activeCubeFront : null,
        size,
        side: "forward",
        isCurrent: isCurr,
        onActivePath: onActive,
        onSolutionPath: isSolvedNow,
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

  // Show recently backtracked DFS branches faded beside the active branch
  if (method === "dfs") {
    const recentBt = collectRecentBacktracks(events, end, null);
    const totalBt = events.slice(0, end).filter((e) => e.type === "backtrack").length;
    recentBt.forEach((bt, idx) => {
      const parentRef = nodeByDepth[bt.parentDepth] || nodeByDepth[0];
      const bx = COLS * H_GAP;
      const by = 88 + idx * 72;
      flowNodes.push({
        id: `dfs-${bt.id}`,
        type: "cubeNode",
        position: { x: bx, y: by },
        data: {
          move: bt.move,
          depthLabel: `pruned d=${bt.depth}`,
          frontCells: null,
          size,
          isBacktracked: true,
          stepIdx: bt.stepIdx,
        },
      });
      flowEdges.push({
        id: `e-${parentRef.id}-dfs-${bt.id}`,
        source: parentRef.id,
        target: `dfs-${bt.id}`,
        style: { stroke: "#8d99ae", strokeWidth: 1.3, strokeDasharray: "4 3" },
      });
    });

    if (totalBt > recentBt.length) {
      flowNodes.push({
        id: "dfs-bt-more",
        type: "collapsedNode",
        position: { x: COLS * H_GAP, y: 88 + recentBt.length * 72 },
        data: { label: `+${totalBt - recentBt.length} backtracks` },
      });
    }
  }

  return { nodes: flowNodes, edges: flowEdges, activeNodeCenter };
}

function SearchGraphCanvas({
  nodes,
  edges,
  activeNodeCenter,
  solveKey,
  isVisible,
  onNodeClick,
}) {
  const containerRef = useRef(null);
  const userMovedRef = useRef(false);
  const wasHiddenRef = useRef(false);
  const [cameraPaused, setCameraPaused] = useState(false);
  const reactFlow = useReactFlow();

  // Focus camera on activeNodeCenter at a readable zoom (or fitView if no active center)
  const focusCamera = useCallback(
    (instant = false) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) {
        wasHiddenRef.current = true;
        return;
      }

      if (activeNodeCenter) {
        const readableZoom = rect.width < 500 ? 0.86 : 0.96;
        reactFlow.setCenter(activeNodeCenter.x, activeNodeCenter.y, {
          zoom: readableZoom,
          duration: instant ? 0 : 160,
        });
      } else {
        reactFlow.fitView({ padding: 0.2, duration: instant ? 0 : 160 });
      }
    },
    [activeNodeCenter, reactFlow]
  );

  // Reset user pan/zoom lock whenever a new solve is loaded
  useEffect(() => {
    userMovedRef.current = false;
    setCameraPaused(false);
  }, [solveKey]);

  // Follow the active node whenever it moves (unless user manually panned/zoomed)
  useEffect(() => {
    if (userMovedRef.current) return;
    const raf = requestAnimationFrame(() => focusCamera(false));
    return () => cancelAnimationFrame(raf);
  }, [focusCamera, solveKey]);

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

  // ResizeObserver: re-center when container transitions from 0x0 or changes dimensions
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
      const changed = Math.abs(width - lastW) > 4 || Math.abs(height - lastH) > 4;
      if (wasHiddenRef.current || changed) {
        wasHiddenRef.current = false;
        lastW = width;
        lastH = height;
        if (!userMovedRef.current) {
          requestAnimationFrame(() => focusCamera(true));
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [focusCamera]);

  function handleMoveStart(event) {
    // React Flow passes a DOM event for user pan/zoom and null for programmatic moves
    if (event) {
      userMovedRef.current = true;
      setCameraPaused(true);
    }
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
  activeCubeState = null,
  isVisible = true,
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

  const { nodes, edges, activeNodeCenter } = useMemo(() => {
    if (!events || events.length === 0) {
      return { nodes: [], edges: [], activeNodeCenter: null };
    }
    if (method === "bfs" || method === "two_way_bfs") {
      return buildBfsFlow(
        events,
        stepCount,
        size,
        expandedParents,
        replayMode,
        solutionStep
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

  const solveKey = `${method}-${events.length}-${solutionMoves.join(",")}`;

  return (
    <ReactFlowProvider>
      <SearchGraphCanvas
        nodes={nodes}
        edges={edges}
        activeNodeCenter={activeNodeCenter}
        solveKey={solveKey}
        isVisible={isVisible}
        onNodeClick={handleNodeClick}
      />
    </ReactFlowProvider>
  );
}

export default SearchGraph;
