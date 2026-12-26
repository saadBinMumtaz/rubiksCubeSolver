import { useEffect, useRef, useState } from "react";
import {
  applyCubeMove,
  applyCubeMoves,
  compareCube,
  createCube,
  scrambleCube,
  solveCube,
  validateCube,
} from "./api.js";
import ColorPicker from "./ColorPicker.jsx";
import Compare, { SolverStats } from "./Compare.jsx";
import Controls from "./Controls.jsx";
import Cube3d from "./Cube3d.jsx";
import { applyMovesToCube } from "./cubeSim.js";
import DepthChart from "./DepthChart.jsx";
import DfsView from "./DfsView.jsx";
import Help from "./Help.jsx";
import History from "./History.jsx";
import Loader from "./Loader.jsx";
import Picker, { SolverPicker, getSupportedSolvers } from "./Picker.jsx";
import QueueView from "./QueueView.jsx";
import SearchGraph from "./SearchGraph.jsx";
import StackView from "./StackView.jsx";
import VisitedView from "./VisitedView.jsx";

const FACE_ORDER = ["U", "R", "F", "D", "L", "B"];
const SCRAMBLE_LIMITS = { 2: 20, 3: 20, 4: 40, 5: 40 };
const LEARN_3X3_MAX_MOVES = 8;
const SPEED_OPTIONS = [
  { label: "0.5x", ms: 900 },
  { label: "1x", ms: 450 },
  { label: "2x", ms: 200 },
];

// Convert a flat 6*N*N BFS stateKey string directly into a 3D cube state object
function stateKeyToCube(stateKey, size) {
  if (!stateKey || stateKey.length !== 6 * size * size) return null;
  const cube = {};
  let idx = 0;
  for (let f = 0; f < FACE_ORDER.length; f++) {
    const face = FACE_ORDER[f];
    const grid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        row.push(stateKey[idx++]);
      }
      grid.push(row);
    }
    cube[face] = grid;
  }
  return cube;
}

function getInverseMove(move) {
  if (!move) return "";
  if (move.endsWith("'")) return move.slice(0, -1);
  if (move.endsWith("2")) return move;
  return `${move}'`;
}

function getDefaultSolver(size) {
  if (size === 2) return "bfs";
  if (size === 3) return "full_solve";
  return "reverse";
}

function getLimitMessage(result) {
  if (!result || result.status === "solved") return "";
  const label =
    result.method === "full_solve"
      ? "Full Solve"
      : result.method === "two_way_bfs"
        ? "Two-way BFS"
        : (result.method || "Solver").toUpperCase();
  if (result.status === "time_limit") {
    return `${label} stopped at the time limit (${result.seconds}s, ${result.explored} states).`;
  }
  if (result.status === "state_limit") {
    return `${label} stopped at the state limit (${result.explored} states in ${result.seconds}s).`;
  }
  if (result.status === "depth_limit") {
    return `${label} reached its depth limit (${result.explored} states in ${result.seconds}s).`;
  }
  return `${label} stopped with status "${result.status}".`;
}

// Build two short plain-English teaching lines ("What happened" + "Why") naming the DSA operation
function getStepTeaching(replayMode, solveResult, searchStep, solutionStep, activePhase = null) {
  if (!solveResult) {
    return {
      what: "No active solve yet — scramble the cube and press Solve.",
      why: "The search graph, matching data structure (Queue, Stack, or Hash Table), and depth chart stay synced to one replay step.",
    };
  }

  if (replayMode === "solution") {
    const total = solveResult.moves.length;
    const pPrefix = solveResult.method === "full_solve" && activePhase ? `Phase ${activePhase}: ` : "";
    if (total === 0) {
      return {
        what: "Cube is already solved (0 moves needed).",
        why: "Every face already has a uniform color.",
      };
    }
    if (solutionStep === 0) {
      return {
        what: `${pPrefix}Starting cube before replaying ${total} solution ${total === 1 ? "move" : "moves"}.`,
        why: "Step forward or press Space to watch each move transform the 3D cube.",
      };
    }
    const move = solveResult.moves[solutionStep - 1];
    return {
      what: `${pPrefix}Applied solution move ${solutionStep}/${total}: ${move}${solutionStep === total ? " — cube solved." : "."}`,
      why: "Solution Playback replays only the winning move sequence without the explored side branches.",
    };
  }

  const events = solveResult.events || [];
  if (events.length === 0) {
    return {
      what: `Finished (${solveResult.status}) with 0 search steps needed.`,
      why: "The cube was already solved before starting.",
    };
  }

  const idx = Math.max(0, Math.min(searchStep - 1, events.length - 1));
  const ev = events[idx];
  const sideLabel = ev.side ? (ev.side === "forward" ? "Forward" : "Backward") : "";
  const phaseLabel = ev.phase ? `Phase ${ev.phase}` : "";

  if (solveResult.method === "reverse") {
    if (ev.type === "push") {
      return {
        what: `Pushed recorded move ${ev.move} onto the LIFO Stack (size ${ev.stack ? ev.stack.length : ev.depth}).`,
        why: "Undo scramble is not a search — it stores every turn on a Stack so it can unwind them in reverse order.",
      };
    }
    if (ev.type === "pop") {
      return {
        what: `Popped ${ev.move} from the LIFO Stack and applied its inverse ${ev.inverse}.`,
        why: "Last-In, First-Out popping reverses the exact sequence of turns that scrambled the cube.",
      };
    }
    if (ev.type === "solved") {
      return {
        what: "Stack is empty — all recorded moves have been undone and the cube is solved.",
        why: "Undo scramble runs in O(m) time without searching a state graph.",
      };
    }
  }

  if (ev.milestone === "start") {
    if (ev.side) {
      return {
        what: `Enqueued ${sideLabel} root (${ev.side === "backward" ? "GOAL" : "START"}) into the ${sideLabel} FIFO Queue and Hash Table.`,
        why: "Two-Way BFS starts from both ends at once so the two frontiers meet in the middle.",
      };
    }
    return {
      what: `${phaseLabel ? `${phaseLabel}: ` : ""}Initialized empty LIFO Stack at depth 0.`,
      why: "Iterative-deepening DFS explores one branch at a time using O(depth) memory.",
    };
  }

  if (ev.type === "dequeue") {
    return {
      what: `${sideLabel ? `${sideLabel}: ` : ""}Dequeued ${ev.move || "root"} at depth ${ev.depth} from the FIFO Queue.`,
      why: "BFS expands the shallowest queued state first so the first meeting point yields a shortest solution.",
    };
  }

  if (ev.type === "enqueue") {
    return {
      what: `${sideLabel ? `${sideLabel}: ` : ""}Enqueued ${ev.move || "state"} (depth ${ev.depth}) into the FIFO Queue and inserted it in the Hash Table.`,
      why: "Recording each new state in the Hash Table lets BFS detect duplicates in O(1) average time.",
    };
  }

  if (ev.type === "skip") {
    return {
      what: `${sideLabel ? `${sideLabel}: ` : ""}Skipped ${ev.move} at depth ${ev.depth} — Hash Table lookup found this cube already visited.`,
      why: "Rejecting duplicates prevents cycles and stops the Queue from exploding with repeated states.",
    };
  }

  if (ev.type === "meet") {
    return {
      what: `${sideLabel} move ${ev.move} (depth ${ev.depth}) hit a state already in the opposite Hash Table!`,
      why: "When both frontiers meet, joining the forward path and reversed backward path solves the cube without searching full depth.",
    };
  }

  if (ev.type === "phase1_done") {
    return {
      what: `Phase 1 complete at depth ${ev.depth} — cube reached the G1 subgroup!`,
      why: "Inside G1 only U, D, R2, L2, F2, B2 are needed, shrinking the remaining search space dramatically for Phase 2.",
    };
  }

  if (ev.type === "prune") {
    const hInfo = typeof ev.heuristic === "number" ? `lower bound h=${ev.heuristic}` : "pruning table bound";
    const bInfo = typeof ev.bound === "number" ? `depth bound ${ev.bound}` : "current bound";
    return {
      what: `${phaseLabel ? `${phaseLabel}: ` : ""}Pruned ${ev.move || "branch"} at depth ${ev.depth} (${hInfo} exceeded ${bInfo}).`,
      why: "Because the BFS-built pruning table never overestimates, this branch cannot reach the goal within the bound.",
    };
  }

  if (ev.type === "push") {
    return {
      what: `${phaseLabel ? `${phaseLabel}: ` : ""}Pushed ${ev.move} onto the LIFO Stack (depth ${ev.depth}).`,
      why: ev.milestone === "new_depth"
        ? `Entered depth ${ev.depth} along the active branch while staying within the IDA* bound.`
        : "DFS dives deeper down this branch before testing sibling moves.",
    };
  }

  if (ev.type === "backtrack") {
    return {
      what: `${phaseLabel ? `${phaseLabel}: ` : ""}Popped ${ev.move} off the LIFO Stack and undid it with ${ev.inverse}.`,
      why: "No solution existed down that branch within the current bound, so DFS backtracks to try the next sibling.",
    };
  }

  if (ev.type === "solved") {
    return {
      what: `${phaseLabel ? `${phaseLabel}: ` : ""}Reached the solved goal cube (${solveResult.moves.length} ${solveResult.moves.length === 1 ? "move" : "moves"}).`,
      why: "Switch to Solution Playback or step through the move chips below to watch only the winning moves.",
    };
  }

  return {
    what: `Step ${idx + 1}/${events.length}: ${ev.type}.`,
    why: "Follow the highlighted red node on the graph and matching structure below.",
  };
}

function App() {
  const [cubeSize, setCubeSize] = useState(3);
  const [solverMethod, setSolverMethod] = useState("full_solve");
  const [scrambleLength, setScrambleLength] = useState(10);
  const [cubeState, setCubeState] = useState(null);

  // Move history (Doubly Linked List model)
  const [moveHistory, setMoveHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [generatedScrambleCount, setGeneratedScrambleCount] = useState(0);

  // Active solver result & comparison report
  const [solveResult, setSolveResult] = useState(null);
  const [comparisonResult, setComparisonResult] = useState(null);

  // Single unified replay state (drives 3D cube, SearchGraph, matching structure, and explanation)
  const [solveStartCube, setSolveStartCube] = useState(null);
  const [replayMode, setReplayMode] = useState("search"); // "search" | "solution"
  const [searchStep, setSearchStep] = useState(0); // 1..events.length
  const [solutionStep, setSolutionStep] = useState(0); // 0..moves.length
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(450);
  const [activeMove, setActiveMove] = useState(null);

  // Bottom structure sub-tab (shows matching structure + optional History / Compare / Stats)
  const [bottomPanelTab, setBottomPanelTab] = useState("structure"); // "structure" | "hash" | "history" | "compare" | "stats"
  const [mobileView, setMobileView] = useState("cube"); // "cube" | "graph" | "data"
  const [showManualPad, setShowManualPad] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [limitNotice, setLimitNotice] = useState("");
  const [errorText, setErrorText] = useState("");
  const [validNotice, setValidNotice] = useState("");

  const requestIdRef = useRef(0);
  const pendingCubeRef = useRef(null);
  const moveSeqRef = useRef(0);
  const activeMoveChipRef = useRef(null);
  const inFlightRef = useRef(false);

  const isLocked = isBusy || isPlaying;
  const is3x3LearnMode = cubeSize === 3 && (solverMethod === "bfs" || solverMethod === "dfs");
  const maxScramble = is3x3LearnMode ? LEARN_3X3_MAX_MOVES : SCRAMBLE_LIMITS[cubeSize] || 20;
  const scramblePresets = is3x3LearnMode ? [2, 4, 6, 8] : [3, 5, 10, maxScramble];
  const activeHistoryMoves = historyIndex >= 0 ? moveHistory.slice(0, historyIndex + 1) : [];
  const manualMoveCount = Math.max(0, activeHistoryMoves.length - generatedScrambleCount);
  const totalCubeMoves = activeHistoryMoves.length;
  const isOverSolverLimit = is3x3LearnMode && totalCubeMoves > LEARN_3X3_MAX_MOVES;

  const events = solveResult && Array.isArray(solveResult.events) ? solveResult.events : [];
  const solutionMoves = solveResult && Array.isArray(solveResult.moves) ? solveResult.moves : [];
  const activeMethod = solveResult ? solveResult.method : solverMethod;
  const isBfsActive = activeMethod === "bfs" || activeMethod === "two_way_bfs";

  const maxActiveStep = replayMode === "search" ? events.length : solutionMoves.length;
  const currentActiveStep = replayMode === "search" ? searchStep : solutionStep;
  const minActiveStep = replayMode === "search" ? (events.length > 0 ? 1 : 0) : 0;

  function animateMoveToState(move, nextCube) {
    pendingCubeRef.current = nextCube;
    moveSeqRef.current += 1;
    setActiveMove({ move, id: moveSeqRef.current });
  }

  function handleMoveAnimationDone() {
    if (pendingCubeRef.current) {
      setCubeState(pendingCubeRef.current);
      pendingCubeRef.current = null;
    }
    setActiveMove(null);
  }

  function clearSolveState() {
    setSolveResult(null);
    setComparisonResult(null);
    setSolveStartCube(null);
    setSearchStep(0);
    setSolutionStep(0);
    setLimitNotice("");
    setValidNotice("");
    setIsPlaying(false);
    setActiveMove(null);
    pendingCubeRef.current = null;
  }

  useEffect(() => {
    const supported = getSupportedSolvers(cubeSize);
    if (!supported.includes(solverMethod)) {
      setSolverMethod(getDefaultSolver(cubeSize));
    }
  }, [cubeSize, solverMethod]);

  useEffect(() => {
    if (is3x3LearnMode && scrambleLength > LEARN_3X3_MAX_MOVES) {
      setScrambleLength(6);
    } else if (!is3x3LearnMode && scrambleLength > maxScramble) {
      setScrambleLength(maxScramble);
    }
  }, [is3x3LearnMode, maxScramble, scrambleLength]);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setMoveHistory([]);
    setHistoryIndex(-1);
    setGeneratedScrambleCount(0);
    clearSolveState();
    setErrorText("");
    if (cubeSize !== 2) setShowColorPicker(false);

    createCube(cubeSize)
      .then((data) => {
        if (requestIdRef.current === reqId) setCubeState(data.cube);
      })
      .catch((err) => {
        if (requestIdRef.current === reqId) {
          setCubeState(null);
          setErrorText(
            (err && err.message) ||
              "Cannot reach the CubeMaster backend. Start it with: py -m backend.app"
          );
        }
      });
  }, [cubeSize]);

  // Sync the 3D cube to the exact Search Replay step
  async function syncCubeToSearchStep(targetStep) {
    if (!solveResult || !solveStartCube || events.length === 0) return;
    const clamped = Math.max(1, Math.min(targetStep, events.length));
    setSearchStep(clamped);

    const ev = events[clamped - 1];
    if (!ev) return;

    // BFS / Two-Way BFS: reconstruct cube directly from event's stateKey (instant, zero HTTP)
    if (ev.stateKey) {
      const parsed = stateKeyToCube(ev.stateKey, cubeSize);
      if (parsed) {
        pendingCubeRef.current = null;
        setActiveMove(null);
        setCubeState(parsed);
      }
      return;
    }

    // Reverse: apply all popped inverses up to clamped (instant local sim, zero HTTP lag)
    if (solveResult.method === "reverse") {
      const applied = [];
      for (let i = 0; i < clamped; i++) {
        if (events[i].type === "pop" && events[i].inverse) {
          applied.push(events[i].inverse);
        }
      }
      pendingCubeRef.current = null;
      setActiveMove(null);
      setCubeState(applied.length === 0 ? solveStartCube : applyMovesToCube(solveStartCube, applied));
      return;
    }

    // DFS / Full Solve: ev.stack holds the exact move path from solveStartCube (instant local sim)
    const stackMoves = Array.isArray(ev.stack) ? ev.stack : [];
    pendingCubeRef.current = null;
    setActiveMove(null);
    setCubeState(stackMoves.length === 0 ? solveStartCube : applyMovesToCube(solveStartCube, stackMoves));
  }

  // Sync the 3D cube to the exact Solution Playback step
  async function syncCubeToSolutionStep(targetStep, animateSingleMove = null) {
    if (!solveStartCube || !solveResult) return;
    const clamped = Math.max(0, Math.min(targetStep, solutionMoves.length));
    if (clamped === 0) {
      pendingCubeRef.current = null;
      setActiveMove(null);
      setCubeState(solveStartCube);
      setSolutionStep(0);
      return;
    }

    try {
      const data = await applyCubeMoves(solveStartCube, solutionMoves.slice(0, clamped));
      setSolutionStep(clamped);
      if (animateSingleMove) {
        animateMoveToState(animateSingleMove, data.cube);
      } else {
        pendingCubeRef.current = null;
        setActiveMove(null);
        setCubeState(data.cube);
      }
    } catch (err) {
      setIsPlaying(false);
      setErrorText(err.message || "Could not update playback step.");
    }
  }

  // Keep the active solution move chip scrolled into view on its single horizontal row
  useEffect(() => {
    if (replayMode === "solution" && activeMoveChipRef.current) {
      activeMoveChipRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [replayMode, solutionStep]);

  // Global keyboard shortcuts: Space = play/pause, ArrowLeft/ArrowRight = step.
  // Ignored whenever focus is inside a typing/form element.
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!solveResult || maxActiveStep === 0 || isBusy) return;

      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrevStep();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNextStep();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // Single unified auto-play timer driving whichever replay mode is active
  useEffect(() => {
    if (!isPlaying || !solveResult || !solveStartCube) return;

    if (replayMode === "search") {
      if (searchStep >= events.length) {
        setIsPlaying(false);
        return;
      }
      const timer = setTimeout(() => {
        syncCubeToSearchStep(searchStep + 1);
      }, playbackSpeed);
      return () => clearTimeout(timer);
    }

    if (solutionStep >= solutionMoves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      syncCubeToSolutionStep(solutionStep + 1, solutionMoves[solutionStep]);
    }, playbackSpeed);
    return () => clearTimeout(timer);
  }, [isPlaying, replayMode, searchStep, solutionStep, solveResult, solveStartCube, playbackSpeed]);

  function handleSwitchReplayMode(nextMode) {
    setIsPlaying(false);
    setReplayMode(nextMode);
    if (nextMode === "search" && events.length > 0) {
      syncCubeToSearchStep(searchStep || 1);
    } else if (nextMode === "solution") {
      syncCubeToSolutionStep(solutionStep);
    }
  }

  async function handleTogglePlay() {
    if (isBusy || !solveResult || maxActiveStep === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (replayMode === "search") {
      if (searchStep >= events.length) {
        await syncCubeToSearchStep(1);
      }
      setIsPlaying(true);
    } else {
      if (solutionStep >= solutionMoves.length) {
        await syncCubeToSolutionStep(0);
      }
      setIsPlaying(true);
    }
  }

  function handlePrevStep() {
    if (isBusy || !solveResult) return;
    setIsPlaying(false);
    if (replayMode === "search") {
      if (searchStep > 1) syncCubeToSearchStep(searchStep - 1);
    } else if (solutionStep > 0) {
      syncCubeToSolutionStep(solutionStep - 1, getInverseMove(solutionMoves[solutionStep - 1]));
    }
  }

  function handleNextStep() {
    if (isBusy || !solveResult) return;
    setIsPlaying(false);
    if (replayMode === "search") {
      if (searchStep < events.length) syncCubeToSearchStep(searchStep + 1);
    } else if (solutionStep < solutionMoves.length) {
      syncCubeToSolutionStep(solutionStep + 1, solutionMoves[solutionStep]);
    }
  }

  function handleSliderChange(val) {
    setIsPlaying(false);
    if (replayMode === "search") {
      syncCubeToSearchStep(val);
    } else {
      syncCubeToSolutionStep(val);
    }
  }

  async function handleScramble(overrideLen = null) {
    if (isLocked || inFlightRef.current) return;
    inFlightRef.current = true;
    const reqId = ++requestIdRef.current;
    const chosenLen = typeof overrideLen === "number" ? overrideLen : scrambleLength;
    const targetLen = is3x3LearnMode ? Math.min(chosenLen, LEARN_3X3_MAX_MOVES) : chosenLen;
    if (typeof overrideLen === "number") setScrambleLength(targetLen);
    setIsBusy(true);
    setBusyLabel(`Scrambling ${cubeSize}x${cubeSize} (${targetLen} moves)...`);
    setErrorText("");
    clearSolveState();

    try {
      const data = await scrambleCube(cubeSize, targetLen);
      if (requestIdRef.current !== reqId) return;
      setCubeState(data.cube);
      setMoveHistory(data.moves);
      setHistoryIndex(data.moves.length - 1);
      setGeneratedScrambleCount(data.moves.length);
    } catch (err) {
      if (requestIdRef.current === reqId) setErrorText(err.message || "Could not scramble cube.");
    } finally {
      inFlightRef.current = false;
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  async function handleReset() {
    if (isLocked || inFlightRef.current) return;
    inFlightRef.current = true;
    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel("Resetting cube...");
    setErrorText("");
    setMoveHistory([]);
    setHistoryIndex(-1);
    setGeneratedScrambleCount(0);
    clearSolveState();

    try {
      const data = await createCube(cubeSize);
      if (requestIdRef.current === reqId) setCubeState(data.cube);
    } catch (err) {
      if (requestIdRef.current === reqId) {
        setCubeState(null);
        setErrorText(
          (err && err.message) ||
            "Cannot reach the CubeMaster backend. Start it with: py -m backend.app"
        );
      }
    } finally {
      inFlightRef.current = false;
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  function handleHandColorChange(nextCube) {
    if (isLocked) return;
    setCubeState(nextCube);
    setMoveHistory([]);
    setHistoryIndex(-1);
    setGeneratedScrambleCount(0);
    clearSolveState();
    setErrorText("");
  }

  async function handleValidate() {
    if (isLocked || !cubeState) return;
    setErrorText("");
    setValidNotice("");
    try {
      const check = await validateCube(cubeState);
      if (check.valid) setValidNotice(`Valid ${check.size}x${check.size} cube.`);
      else setErrorText(check.message || "Cube state is invalid.");
    } catch (err) {
      setErrorText(err.message || "Could not validate cube.");
    }
  }

  async function handleTurnMove(move) {
    if (isLocked || !cubeState) return;
    setErrorText("");
    setValidNotice("");
    try {
      const baseCube = pendingCubeRef.current || cubeState;
      const data = await applyCubeMove(baseCube, move);
      const trimmed = historyIndex >= 0 ? moveHistory.slice(0, historyIndex + 1) : [];
      const nextHistory = [...trimmed, move];
      setMoveHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
      if (generatedScrambleCount > trimmed.length) setGeneratedScrambleCount(trimmed.length);
      clearSolveState();
      animateMoveToState(move, data.cube);
    } catch (err) {
      setErrorText(err.message || "Could not apply move.");
    }
  }

  async function handleUndoMove() {
    if (isLocked || !cubeState || historyIndex < 0) return;
    const inverse = getInverseMove(moveHistory[historyIndex]);
    setErrorText("");
    try {
      const baseCube = pendingCubeRef.current || cubeState;
      const data = await applyCubeMove(baseCube, inverse);
      setHistoryIndex((prev) => prev - 1);
      clearSolveState();
      animateMoveToState(inverse, data.cube);
    } catch (err) {
      setErrorText(err.message || "Could not undo move.");
    }
  }

  async function handleRedoMove() {
    if (isLocked || !cubeState || historyIndex >= moveHistory.length - 1) return;
    const nextMove = moveHistory[historyIndex + 1];
    setErrorText("");
    try {
      const baseCube = pendingCubeRef.current || cubeState;
      const data = await applyCubeMove(baseCube, nextMove);
      setHistoryIndex((prev) => prev + 1);
      clearSolveState();
      animateMoveToState(nextMove, data.cube);
    } catch (err) {
      setErrorText(err.message || "Could not redo move.");
    }
  }

  async function handleSolve() {
    if (isLocked || inFlightRef.current || isOverSolverLimit) return;
    if (!cubeState) {
      setErrorText("Cannot reach the CubeMaster backend. Start it with: py -m backend.app");
      return;
    }

    inFlightRef.current = true;
    const reqId = ++requestIdRef.current;
    const timeoutSec = cubeSize === 3 ? 10.0 : 6.0;
    const label = solverMethod === "full_solve" ? "Full Solve" : solverMethod.toUpperCase();
    setIsBusy(true);
    setBusyLabel(`Running ${label}...`);
    setIsPlaying(false);
    setLimitNotice("");
    setValidNotice("");
    setErrorText("");

    try {
      const startCube = solveStartCube || cubeState;
      const check = await validateCube(startCube);
      if (requestIdRef.current !== reqId) return;
      if (!check.valid) {
        setErrorText(check.message || "Cube state is invalid.");
        return;
      }

      const result = await solveCube(startCube, solverMethod, activeHistoryMoves, timeoutSec);
      if (requestIdRef.current !== reqId) return;

      if (result.status !== "solved") {
        setLimitNotice(getLimitMessage(result));
      }

      const evCount = result.events ? result.events.length : 0;
      setSolveStartCube(startCube);
      setCubeState(startCube);
      setSolveResult(result);
      setReplayMode(evCount > 0 ? "search" : "solution");
      setSearchStep(evCount);
      setSolutionStep(0);
      setBottomPanelTab("structure");
    } catch (err) {
      if (requestIdRef.current === reqId) setErrorText(err.message || "Could not solve cube.");
    } finally {
      inFlightRef.current = false;
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  async function handleCompareAll() {
    if (isLocked || inFlightRef.current || !cubeState || cubeSize >= 4) return;
    inFlightRef.current = true;
    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel("Comparing supported solvers...");
    setErrorText("");
    setLimitNotice("");

    try {
      const startCube = solveStartCube || cubeState;
      const report = await compareCube(startCube, activeHistoryMoves, 10.0);
      if (requestIdRef.current !== reqId) return;
      setComparisonResult(report);
      setBottomPanelTab("compare");
      setMobileView("data");
    } catch (err) {
      if (requestIdRef.current === reqId) setErrorText(err.message || "Could not compare solvers.");
    } finally {
      inFlightRef.current = false;
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  const currentEventObj =
    replayMode === "search" && events.length > 0
      ? events[Math.max(0, Math.min(searchStep - 1, events.length - 1))]
      : null;

  // Single source of truth for Full Solve active phase across text, badge, graph, and stack
  let fullSolvePhase = null;
  if (activeMethod === "full_solve" && solveResult) {
    if (replayMode === "solution") {
      const p1Done = events.find((e) => e.type === "phase1_done" && Array.isArray(e.stack));
      const p1Len = p1Done ? p1Done.stack.length : Math.ceil(solutionMoves.length / 2);
      fullSolvePhase = solutionStep <= p1Len ? 1 : 2;
    } else {
      fullSolvePhase = (currentEventObj && currentEventObj.phase) || 1;
    }
  }

  const teaching = getStepTeaching(replayMode, solveResult, searchStep, solutionStep, fullSolvePhase);
  const activeDepth =
    replayMode === "solution"
      ? solutionStep
      : currentEventObj && typeof currentEventObj.depth === "number"
        ? currentEventObj.depth
        : null;
  const showCubeOnMobile = mobileView === "cube";
  const showGraphOnMobile = mobileView === "graph" || mobileView === "data";
  const matchingStructureLabel = isBfsActive
    ? "Queue & Depth"
    : activeMethod === "reverse"
      ? "Undo Stack (LIFO)"
      : activeMethod === "full_solve"
        ? "Phase Stack & Depth"
        : "DFS Stack & Depth";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-brand">
          <h1>CubeMaster</h1>
          <p>Rubik&apos;s Cube &amp; DSA Visualizer</p>
        </div>
        <div className="header-controls">
          <Picker size={cubeSize} onChange={setCubeSize} disabled={isLocked} />
        </div>
      </header>

      <nav className="mobile-view-tabs" aria-label="Workspace sections">
        <button
          type="button"
          className={mobileView === "cube" ? "mobile-tab-btn active" : "mobile-tab-btn"}
          onClick={() => setMobileView("cube")}
        >
          Cube
        </button>
        <button
          type="button"
          className={mobileView === "graph" ? "mobile-tab-btn active" : "mobile-tab-btn"}
          onClick={() => setMobileView("graph")}
        >
          Graph
        </button>
        <button
          type="button"
          className={mobileView === "data" ? "mobile-tab-btn active" : "mobile-tab-btn"}
          onClick={() => setMobileView("data")}
        >
          Data
        </button>
      </nav>

      <main className="app-main">
        {/* Left 35%: 3D Cube + Compact Controls */}
        <section className={showCubeOnMobile ? "cube-pane" : "cube-pane mobile-hidden"}>
          <div className="pane-header">
            <h2>{cubeSize}x{cubeSize} Cube</h2>
            <div className="move-counter-bar" aria-label="Move counts">
              <span>Scramble: <strong>{generatedScrambleCount}</strong></span>
              <span>Manual: <strong>{manualMoveCount}</strong></span>
            </div>
          </div>

          <div className="stage-box">
            <Cube3d
              cubeState={cubeState}
              size={cubeSize}
              activeMove={activeMove}
              disabled={isLocked}
              turnDurationMs={Math.min(240, Math.max(110, Math.floor(playbackSpeed * 0.6)))}
              onMoveDone={handleMoveAnimationDone}
              onTurnMove={handleTurnMove}
            />
          </div>
          <p className="hint-line">Drag sticker to turn | Drag background to orbit</p>

          <div className="controls-stack">
            <SolverPicker
              method={solverMethod}
              size={cubeSize}
              onChange={setSolverMethod}
              disabled={isLocked}
            />

            {cubeSize >= 4 && (
              <div className="mode-note">
                {cubeSize}x{cubeSize} supports Undo scramble only (not a search — reverses recorded moves).
              </div>
            )}
            {is3x3LearnMode && !isOverSolverLimit && (
              <div className="mode-note">
                3x3 Learn mode: {solverMethod === "bfs" ? "Two-Way BFS" : "IDA* DFS"} (up to {LEARN_3X3_MAX_MOVES} moves).
              </div>
            )}
            {isOverSolverLimit && (
              <div className="limit-banner" role="status">
                <div>
                  3x3 {solverMethod.toUpperCase()} supports up to {LEARN_3X3_MAX_MOVES} moves (cube has {totalCubeMoves}).
                </div>
                <div className="btn-row" style={{ marginTop: "6px" }}>
                  <button
                    type="button"
                    className="speed-btn active"
                    disabled={isLocked}
                    onClick={() => setSolverMethod("full_solve")}
                  >
                    Use Full Solve
                  </button>
                  <button
                    type="button"
                    className="speed-btn"
                    disabled={isLocked}
                    onClick={() => handleScramble(6)}
                  >
                    New short scramble
                  </button>
                </div>
              </div>
            )}

            <div className="scramble-presets" role="group" aria-label="Scramble length">
              <span className="speed-label">Scramble:</span>
              {scramblePresets.map((len) => (
                <button
                  key={len}
                  type="button"
                  className={scrambleLength === len ? "speed-btn active" : "speed-btn"}
                  disabled={isLocked}
                  onClick={() => setScrambleLength(len)}
                >
                  {len === maxScramble && !is3x3LearnMode ? `Max (${len})` : String(len)}
                </button>
              ))}
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="action-btn secondary"
                disabled={isLocked}
                onClick={() => handleScramble()}
              >
                Scramble
              </button>
              <button
                type="button"
                className="action-btn"
                disabled={isLocked}
                onClick={handleReset}
              >
                Reset
              </button>
              <button
                type="button"
                className="action-btn primary"
                disabled={isLocked || isOverSolverLimit}
                title={
                  isOverSolverLimit
                    ? `3x3 ${solverMethod.toUpperCase()} supports up to ${LEARN_3X3_MAX_MOVES} moves`
                    : "Solve cube"
                }
                onClick={handleSolve}
              >
                {isBusy ? "Solving..." : "Solve"}
              </button>
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="action-btn"
                disabled={isLocked}
                onClick={() => setShowManualPad((prev) => !prev)}
              >
                {showManualPad ? "Hide Moves" : "Moves"}
              </button>
              {cubeSize === 2 && (
                <button
                  type="button"
                  className="action-btn"
                  disabled={isLocked}
                  onClick={() => setShowColorPicker((prev) => !prev)}
                >
                  {showColorPicker ? "Hide Paint" : "Paint 2x2"}
                </button>
              )}
            </div>

            <Loader visible={isBusy} label={busyLabel || "Working..."} />
            {errorText && <p className="error-text">{errorText}</p>}
            {limitNotice && <p className="limit-banner">{limitNotice}</p>}
            {activeHistoryMoves.length > 0 && (
              <p className="scramble-text">
                Moves ({activeHistoryMoves.length}): {activeHistoryMoves.join(" ")}
              </p>
            )}

            {showManualPad && (
              <div className="panel-card">
                <Controls size={cubeSize} disabled={isLocked} onMove={handleTurnMove} />
              </div>
            )}

            {cubeSize === 2 && showColorPicker && (
              <div className="panel-card">
                <h2>Hand-Color 2x2</h2>
                <ColorPicker cubeState={cubeState} onChangeCube={handleHandColorChange} />
                <button
                  type="button"
                  className="action-btn"
                  disabled={isLocked}
                  onClick={handleValidate}
                >
                  Validate 2x2
                </button>
                {validNotice && <p className="valid-text">{validNotice}</p>}
              </div>
            )}
          </div>
        </section>

        {/* Right 65%: Large Interactive @xyflow/react Search Graph + Matching Structure below */}
        <section className={showGraphOnMobile ? "graph-pane" : "graph-pane mobile-hidden"}>
          <div className="right-body">
            {/* Top (~65%): Search Graph (largest element on right side) */}
            <div
              className={
                mobileView === "data" ? "graph-card mobile-hidden" : "graph-card"
              }
            >
              <div className="pane-header">
                <h2>
                  Search Graph{" "}
                  {solveResult
                    ? `(${
                        activeMethod === "full_solve"
                          ? "Full Solve: Phase 1 + Phase 2"
                          : activeMethod === "two_way_bfs"
                            ? "Two-way BFS"
                            : activeMethod === "reverse"
                              ? "Undo scramble — not a search"
                              : activeMethod.toUpperCase()
                      })`
                    : ""}
                </h2>
                <span className="player-summary">
                  {solveResult && events.length > 0 && (
                    <span>
                      Showing {events.length} key {events.length === 1 ? "step" : "steps"} of{" "}
                      {(solveResult.explored || 0).toLocaleString()} states explored
                    </span>
                  )}
                </span>
              </div>

              <div
                className="explain-box"
                aria-live="polite"
                data-active-phase={fullSolvePhase || undefined}
              >
                <div className="explain-row">
                  <span className="explain-label">What happened:</span> {teaching.what}
                </div>
                <div className="explain-row">
                  <span className="explain-label">Why:</span> {teaching.why}
                </div>
              </div>

              <SearchGraph
                events={events}
                stepCount={replayMode === "search" ? searchStep : events.length}
                method={activeMethod}
                size={cubeSize}
                solutionMoves={solutionMoves}
                replayMode={replayMode}
                solutionStep={solutionStep}
                startCube={solveStartCube}
                isVisible={mobileView === "graph"}
                onSelectStep={(step) => {
                  setIsPlaying(false);
                  setReplayMode("search");
                  syncCubeToSearchStep(step);
                }}
              />
            </div>

            {/* Bottom (~35%): Matching Data Structure ONLY + optional tabs */}
            <div
              className={
                mobileView === "graph"
                  ? "panel-card scrollable-card mobile-hidden"
                  : "panel-card scrollable-card"
              }
            >
              <div className="pane-header">
                <div className="dsa-tabs" role="tablist" aria-label="Structure view">
                  <button
                    type="button"
                    role="tab"
                    className={bottomPanelTab === "structure" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                    onClick={() => setBottomPanelTab("structure")}
                  >
                    {matchingStructureLabel}
                  </button>
                  {isBfsActive && (
                    <button
                      type="button"
                      role="tab"
                      className={bottomPanelTab === "hash" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                      onClick={() => setBottomPanelTab("hash")}
                    >
                      Hash Table
                    </button>
                  )}
                  <button
                    type="button"
                    role="tab"
                    className={bottomPanelTab === "stats" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                    onClick={() => setBottomPanelTab("stats")}
                  >
                    Stats
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className={bottomPanelTab === "history" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                    onClick={() => setBottomPanelTab("history")}
                  >
                    History
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className={bottomPanelTab === "compare" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                    onClick={() => setBottomPanelTab("compare")}
                  >
                    Compare
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className={bottomPanelTab === "how" ? "dsa-tab-btn active" : "dsa-tab-btn"}
                    onClick={() => setBottomPanelTab("how")}
                  >
                    How it works
                  </button>
                </div>
              </div>

              {bottomPanelTab === "structure" && (
                <div className="structure-split">
                  <div>
                    {isBfsActive ? (
                      <QueueView
                        events={events}
                        eventCount={replayMode === "search" ? searchStep : events.length}
                        method={activeMethod}
                        truncated={Boolean(solveResult && solveResult.truncated)}
                      />
                    ) : activeMethod === "reverse" ? (
                      <StackView
                        events={events}
                        stepIndex={
                          replayMode === "search"
                            ? Math.max(0, searchStep - 1)
                            : Math.max(0, events.length - 1)
                        }
                        truncated={Boolean(solveResult && solveResult.truncated)}
                      />
                    ) : (
                      <DfsView
                        events={events}
                        stepIndex={
                          replayMode === "search"
                            ? Math.max(0, searchStep - 1)
                            : Math.max(0, events.length - 1)
                        }
                        method={activeMethod}
                        truncated={Boolean(solveResult && solveResult.truncated)}
                        activePhase={fullSolvePhase}
                        overrideStack={
                          replayMode === "solution"
                            ? solutionMoves.slice(0, solutionStep)
                            : null
                        }
                      />
                    )}
                  </div>
                  <DepthChart
                    depthStats={solveResult ? solveResult.depthStats : []}
                    activeDepth={activeDepth}
                    method={activeMethod}
                  />
                </div>
              )}

              {bottomPanelTab === "hash" && (
                <VisitedView
                  events={events}
                  eventCount={replayMode === "search" ? searchStep : events.length}
                  method={activeMethod}
                  truncated={Boolean(solveResult && solveResult.truncated)}
                />
              )}

              {bottomPanelTab === "stats" && <SolverStats result={solveResult} />}

              {bottomPanelTab === "history" && (
                <History
                  moves={moveHistory}
                  currentIndex={historyIndex}
                  disabled={isLocked}
                  onUndo={handleUndoMove}
                  onRedo={handleRedoMove}
                  onClear={handleReset}
                />
              )}

              {bottomPanelTab === "compare" && (
                <Compare
                  result={solveResult}
                  comparison={comparisonResult}
                  canCompare={cubeSize < 4}
                  disabled={isLocked}
                  onRunCompare={handleCompareAll}
                />
              )}

              {bottomPanelTab === "how" && <Help />}
            </div>
          </div>
        </section>
      </main>

      {/* Unified Bottom Timeline Bar: drives Cube, Graph, Structure & Explanation */}
      <footer className="timeline-bar" aria-label="Unified replay timeline">
        <div className="timeline-top-row">
          <div className="timeline-controls">
            <div className="timeline-mode-toggle" role="group" aria-label="Replay mode">
              <button
                type="button"
                className={replayMode === "search" ? "speed-btn active" : "speed-btn"}
                disabled={!solveResult || events.length === 0}
                onClick={() => handleSwitchReplayMode("search")}
              >
                Search Replay
              </button>
              <button
                type="button"
                className={replayMode === "solution" ? "speed-btn active" : "speed-btn"}
                disabled={!solveResult || solutionMoves.length === 0}
                onClick={() => handleSwitchReplayMode("solution")}
              >
                Solution Playback
              </button>
            </div>

            <button
              type="button"
              className="speed-btn"
              disabled={isBusy || currentActiveStep <= minActiveStep || maxActiveStep === 0}
              onClick={handlePrevStep}
            >
              Prev
            </button>
            <button
              type="button"
              className="action-btn primary"
              style={{ flex: "0 0 auto", padding: "5px 12px" }}
              disabled={isBusy || maxActiveStep === 0}
              onClick={handleTogglePlay}
            >
              {isPlaying ? "Pause" : currentActiveStep >= maxActiveStep && maxActiveStep > 0 ? "Replay" : "Play"}
            </button>
            <button
              type="button"
              className="speed-btn"
              disabled={isBusy || currentActiveStep >= maxActiveStep || maxActiveStep === 0}
              onClick={handleNextStep}
            >
              Next
            </button>

            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={playbackSpeed === opt.ms ? "speed-btn active" : "speed-btn"}
                onClick={() => setPlaybackSpeed(opt.ms)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="timeline-slider-wrap">
            <span className="speed-label">
              {currentActiveStep}/{maxActiveStep}
            </span>
            <input
              type="range"
              className="event-slider"
              aria-label={replayMode === "search" ? "Search replay step" : "Solution playback step"}
              min={minActiveStep}
              max={Math.max(minActiveStep, maxActiveStep)}
              value={currentActiveStep}
              disabled={isBusy || maxActiveStep === 0}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
            />
          </div>
        </div>

        {solutionMoves.length > 0 && (
          <div className="timeline-moves" aria-label="Solution move chips">
            {solutionMoves.map((move, idx) => {
              const stepNum = idx + 1;
              const isActiveChip = replayMode === "solution" && stepNum === solutionStep;
              let cls = "move-chip";
              if (replayMode === "solution") {
                if (stepNum < solutionStep) cls += " done";
                else if (isActiveChip) cls += " active";
              }
              return (
                <button
                  key={`${stepNum}-${move}`}
                  ref={isActiveChip ? activeMoveChipRef : null}
                  type="button"
                  className={cls}
                  disabled={isBusy}
                  onClick={() => {
                    setIsPlaying(false);
                    setReplayMode("solution");
                    syncCubeToSolutionStep(stepNum);
                  }}
                >
                  <small>{stepNum}.</small> {move}
                </button>
              );
            })}
          </div>
        )}
      </footer>
    </div>
  );
}

export default App;
