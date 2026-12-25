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
import DfsView from "./DfsView.jsx";
import Help from "./Help.jsx";
import History from "./History.jsx";
import Loader from "./Loader.jsx";
import Picker, { SolverPicker, getSupportedSolvers } from "./Picker.jsx";
import QueueView from "./QueueView.jsx";
import StackView from "./StackView.jsx";
import TreeView from "./TreeView.jsx";
import VisitedView from "./VisitedView.jsx";

const SCRAMBLE_LIMITS = { 2: 20, 3: 20, 4: 40, 5: 40 };
const SPEED_OPTIONS = [
  { label: "0.5x", ms: 1000 },
  { label: "1x", ms: 500 },
  { label: "2x", ms: 250 },
];

const DSA_TABS = [
  { id: "bfs", label: "BFS (Queue / Hash / Tree)" },
  { id: "dfs", label: "DFS / Full Solve" },
  { id: "reverse", label: "Reverse (Stack)" },
  { id: "history", label: "History (Linked List)" },
  { id: "compare", label: "Compare" },
];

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

function App() {
  const [cubeSize, setCubeSize] = useState(3);
  const [solverMethod, setSolverMethod] = useState("full_solve");
  const [scrambleLength, setScrambleLength] = useState(10);
  const [cubeState, setCubeState] = useState(null);

  // Move history (Doubly Linked List model)
  const [moveHistory, setMoveHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [generatedScrambleCount, setGeneratedScrambleCount] = useState(0);

  // Solver results (no silent fallback — each solver reports its own honest outcome)
  const [solveResult, setSolveResult] = useState(null);
  const [bfsResult, setBfsResult] = useState(null);
  const [dfsResult, setDfsResult] = useState(null);
  const [reverseResult, setReverseResult] = useState(null);
  const [comparisonResult, setComparisonResult] = useState(null);

  // Playback & 3D animation state
  const [solveStartCube, setSolveStartCube] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [searchEventStep, setSearchEventStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(500);
  const [activeMove, setActiveMove] = useState(null);

  // Layout & UI state
  const [activeDsaTab, setActiveDsaTab] = useState("dfs");
  const [mobileView, setMobileView] = useState("cube"); // "cube" | "graph" | "data"
  const [showManualPad, setShowManualPad] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [limitNotice, setLimitNotice] = useState("");
  const [errorText, setErrorText] = useState("");
  const [validNotice, setValidNotice] = useState("");

  const requestIdRef = useRef(0);
  const pendingCubeRef = useRef(null);
  const moveSeqRef = useRef(0);

  const isLocked = isBusy || isPlaying;
  const is3x3LearnMode = cubeSize === 3 && (solverMethod === "bfs" || solverMethod === "dfs");
  const maxScramble = is3x3LearnMode ? 4 : SCRAMBLE_LIMITS[cubeSize] || 20;
  const scramblePresets = is3x3LearnMode ? [1, 2, 3, 4] : [3, 5, 10, maxScramble];
  const activeHistoryMoves = historyIndex >= 0 ? moveHistory.slice(0, historyIndex + 1) : [];
  const manualMoveCount = Math.max(0, activeHistoryMoves.length - generatedScrambleCount);
  const solutionMoves = solveResult ? solveResult.moves : [];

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
    setBfsResult(null);
    setDfsResult(null);
    setReverseResult(null);
    setComparisonResult(null);
    setSolveStartCube(null);
    setCurrentStep(0);
    setSearchEventStep(0);
    setLimitNotice("");
    setValidNotice("");
    setIsPlaying(false);
    setActiveMove(null);
    pendingCubeRef.current = null;
  }

  // Keep solverMethod valid when cubeSize changes
  useEffect(() => {
    const supported = getSupportedSolvers(cubeSize);
    if (!supported.includes(solverMethod)) {
      setSolverMethod(getDefaultSolver(cubeSize));
    }
  }, [cubeSize, solverMethod]);

  // Clamp scrambleLength to 4 when entering 3x3 Learn mode (BFS/DFS)
  useEffect(() => {
    if (is3x3LearnMode && scrambleLength > 4) {
      setScrambleLength(3);
    } else if (!is3x3LearnMode && scrambleLength > maxScramble) {
      setScrambleLength(maxScramble);
    }
  }, [is3x3LearnMode, maxScramble, scrambleLength]);

  // Load solved cube when cubeSize changes
  useEffect(() => {
    const reqId = ++requestIdRef.current;
    setMoveHistory([]);
    setHistoryIndex(-1);
    setGeneratedScrambleCount(0);
    clearSolveState();
    setErrorText("");
    if (cubeSize !== 2) {
      setShowColorPicker(false);
    }

    createCube(cubeSize)
      .then((data) => {
        if (requestIdRef.current === reqId) {
          setCubeState(data.cube);
        }
      })
      .catch(() => {
        if (requestIdRef.current === reqId) {
          setCubeState(null);
          setErrorText("Backend server offline. Start with: py -m backend.app");
        }
      });
  }, [cubeSize]);

  async function jumpToStep(step, animateSingleMove = null) {
    if (!solveStartCube || !solveResult) return;
    const clamped = Math.max(0, Math.min(step, solveResult.moves.length));
    if (clamped === 0) {
      pendingCubeRef.current = null;
      setActiveMove(null);
      setCubeState(solveStartCube);
      setCurrentStep(0);
      return;
    }

    try {
      const data = await applyCubeMoves(solveStartCube, solveResult.moves.slice(0, clamped));
      setCurrentStep(clamped);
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

  useEffect(() => {
    if (!isPlaying || !solveResult || !solveStartCube) return;
    if (currentStep >= solveResult.moves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      jumpToStep(currentStep + 1, solveResult.moves[currentStep]);
    }, playbackSpeed);
    return () => clearTimeout(timer);
  }, [isPlaying, currentStep, solveResult, solveStartCube, playbackSpeed]);

  async function handleTogglePlay() {
    if (isBusy || solutionMoves.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (currentStep >= solutionMoves.length) {
      await jumpToStep(0);
    }
    setIsPlaying(true);
  }

  function handlePrevStep() {
    if (isBusy || !solveResult || currentStep <= 0) return;
    setIsPlaying(false);
    jumpToStep(currentStep - 1, getInverseMove(solveResult.moves[currentStep - 1]));
  }

  function handleNextStep() {
    if (isBusy || !solveResult || currentStep >= solveResult.moves.length) return;
    setIsPlaying(false);
    jumpToStep(currentStep + 1, solveResult.moves[currentStep]);
  }

  async function handleScramble() {
    if (isLocked) return;
    const reqId = ++requestIdRef.current;
    const targetLen = is3x3LearnMode ? Math.min(scrambleLength, 4) : scrambleLength;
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
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  async function handleReset() {
    if (isLocked) return;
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
    } catch {
      if (requestIdRef.current === reqId) {
        setCubeState(null);
        setErrorText("Backend server offline. Start with: py -m backend.app");
      }
    } finally {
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

  // Run only the selected solver — NEVER silently fall back to another solver
  async function handleSolve() {
    if (isLocked) return;
    if (!cubeState) {
      setErrorText("Backend server must be running to solve.");
      return;
    }

    const reqId = ++requestIdRef.current;
    const timeoutSec = solverMethod === "full_solve" ? 10.0 : 4.0;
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

      if (solverMethod === "bfs") {
        setBfsResult(result);
        setSearchEventStep(result.events ? result.events.length : 0);
        setActiveDsaTab("bfs");
      } else if (solverMethod === "dfs" || solverMethod === "full_solve") {
        setDfsResult(result);
        setActiveDsaTab("dfs");
      } else {
        setReverseResult(result);
        setActiveDsaTab("reverse");
      }

      if (result.status !== "solved") {
        setLimitNotice(getLimitMessage(result));
      }

      setSolveStartCube(startCube);
      setCubeState(startCube);
      setSolveResult(result);
      setCurrentStep(0);
    } catch (err) {
      if (requestIdRef.current === reqId) setErrorText(err.message || "Could not solve cube.");
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  async function handleCompareAll() {
    if (isLocked || !cubeState || cubeSize >= 4) return;
    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel("Comparing supported solvers...");
    setErrorText("");
    setLimitNotice("");

    try {
      const startCube = solveStartCube || cubeState;
      const report = await compareCube(startCube, activeHistoryMoves, 4.0);
      if (requestIdRef.current !== reqId) return;
      setComparisonResult(report);
      if (report.results) {
        if (report.results.bfs) {
          setBfsResult(report.results.bfs);
          setSearchEventStep(report.results.bfs.events ? report.results.bfs.events.length : 0);
        }
        if (report.results.dfs) setDfsResult(report.results.dfs);
        if (report.results.reverse) setReverseResult(report.results.reverse);
      }
      setActiveDsaTab("compare");
      setMobileView("data");
    } catch (err) {
      if (requestIdRef.current === reqId) setErrorText(err.message || "Could not compare solvers.");
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  const showCubeOnMobile = mobileView === "cube";
  const showGraphOnMobile = mobileView === "graph" || mobileView === "data";

  return (
    <div className="app-shell">
      {/* Top Header (Space Indigo) */}
      <header className="app-header">
        <div className="header-brand">
          <h1>CubeMaster</h1>
          <p>Rubik&apos;s Cube &amp; DSA Visualizer</p>
        </div>
        <div className="header-controls">
          <Picker size={cubeSize} onChange={setCubeSize} disabled={isLocked} />
        </div>
      </header>

      {/* Mobile / Tablet View Switcher (< 1024px) */}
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

      {/* Main Split Workspace: Left 35% Cube & Controls | Right 65% Search & Data */}
      <main className="app-main">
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
                {cubeSize}x{cubeSize} supports Reverse only (unwinds scramble &amp; manual stack).
              </div>
            )}
            {is3x3LearnMode && (
              <div className="mode-note">
                3x3 Learn mode: plain {solverMethod.toUpperCase()} limited to scrambles of 1-4 moves.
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
                onClick={handleScramble}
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
                disabled={isLocked}
                onClick={handleSolve}
              >
                {isBusy ? "Solving..." : "Solve"}
              </button>
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="action-btn"
                disabled={isLocked || cubeSize >= 4}
                onClick={handleCompareAll}
              >
                Compare
              </button>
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
              <button
                type="button"
                className="action-btn"
                onClick={() => setShowHelp((prev) => !prev)}
              >
                {showHelp ? "Hide Help" : "Help"}
              </button>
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

            {showHelp && (
              <div className="panel-card">
                <Help defaultOpen={true} />
              </div>
            )}
          </div>
        </section>

        {/* Right 65% Panel: Search Graph & Matching Data Structure */}
        <section className={showGraphOnMobile ? "graph-pane" : "graph-pane mobile-hidden"}>
          <div className="right-top-bar">
            <h2>Search &amp; Data Structures</h2>
            <div className="dsa-tabs" role="tablist" aria-label="Data Structure Views">
              {DSA_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeDsaTab === tab.id}
                  className={activeDsaTab === tab.id ? "dsa-tab-btn active" : "dsa-tab-btn"}
                  onClick={() => setActiveDsaTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="right-body">
            {/* Primary Visualization Area */}
            <div
              className={
                mobileView === "data" ? "panel-card scrollable-card mobile-hidden" : "panel-card scrollable-card"
              }
            >
              {activeDsaTab === "bfs" && (
                <>
                  {bfsResult && bfsResult.events && bfsResult.events.length > 0 && (
                    <div className="event-stepper">
                      <div className="event-stepper-head">
                        <strong>BFS Step Replay</strong>
                        <span className="player-summary">
                          {bfsResult.truncated && (
                            <span
                              style={{
                                padding: "2px 7px",
                                borderRadius: "999px",
                                fontSize: "0.72rem",
                                fontWeight: 600,
                                color: "#ffffff",
                                backgroundColor: "var(--punch-red)",
                              }}
                            >
                              Replay shortened
                            </span>
                          )}
                          <span>Event {searchEventStep} / {bfsResult.events.length}</span>
                        </span>
                      </div>
                      <div className="event-stepper-controls">
                        <button type="button" className="speed-btn" disabled={searchEventStep <= 1} onClick={() => setSearchEventStep(1)}>Start</button>
                        <button type="button" className="speed-btn" disabled={searchEventStep <= 1} onClick={() => setSearchEventStep(searchEventStep - 1)}>Prev</button>
                        <input
                          type="range"
                          className="event-slider"
                          aria-label="Search event step"
                          min={1}
                          max={bfsResult.events.length}
                          value={searchEventStep}
                          onChange={(e) => setSearchEventStep(Number(e.target.value))}
                        />
                        <button type="button" className="speed-btn" disabled={searchEventStep >= bfsResult.events.length} onClick={() => setSearchEventStep(searchEventStep + 1)}>Next</button>
                        <button type="button" className="speed-btn" disabled={searchEventStep >= bfsResult.events.length} onClick={() => setSearchEventStep(bfsResult.events.length)}>End</button>
                      </div>
                    </div>
                  )}
                  <div className="dsa-section">
                    <div className="panel-card">
                      <h2>Search Tree</h2>
                      <TreeView
                        events={bfsResult ? bfsResult.events : []}
                        eventCount={searchEventStep}
                        method={bfsResult ? bfsResult.method : ""}
                        truncated={Boolean(bfsResult && bfsResult.truncated)}
                      />
                    </div>
                    <div className="panel-card">
                      <h2>Queue (FIFO)</h2>
                      <QueueView
                        events={bfsResult ? bfsResult.events : []}
                        eventCount={searchEventStep}
                        method={bfsResult ? bfsResult.method : ""}
                        truncated={Boolean(bfsResult && bfsResult.truncated)}
                      />
                    </div>
                    <div className="panel-card">
                      <h2>Hash Table (Visited)</h2>
                      <VisitedView
                        events={bfsResult ? bfsResult.events : []}
                        eventCount={searchEventStep}
                        method={bfsResult ? bfsResult.method : ""}
                        truncated={Boolean(bfsResult && bfsResult.truncated)}
                      />
                    </div>
                  </div>
                </>
              )}

              {activeDsaTab === "dfs" && (
                <DfsView
                  events={dfsResult ? dfsResult.events : []}
                  stepDelayMs={playbackSpeed}
                  truncated={Boolean(dfsResult && dfsResult.truncated)}
                />
              )}

              {activeDsaTab === "reverse" && (
                <StackView
                  events={reverseResult ? reverseResult.events : []}
                  stepDelayMs={playbackSpeed}
                  truncated={Boolean(reverseResult && reverseResult.truncated)}
                />
              )}

              {activeDsaTab === "history" && (
                <History
                  moves={moveHistory}
                  currentIndex={historyIndex}
                  disabled={isLocked}
                  onUndo={handleUndoMove}
                  onRedo={handleRedoMove}
                  onClear={handleReset}
                />
              )}

              {activeDsaTab === "compare" && (
                <Compare result={solveResult} comparison={comparisonResult} />
              )}
            </div>

            {/* Compact Stats Strip below Graph (shown on Desktop and Mobile "Data" tab) */}
            <div className={mobileView === "graph" ? "panel-card mobile-hidden" : "panel-card"}>
              <h2>Solver Stats</h2>
              <SolverStats result={solveResult} />
            </div>
          </div>
        </section>
      </main>

      {/* Unified Bottom Timeline Bar */}
      <footer className="timeline-bar" aria-label="Solution timeline">
        <div className="timeline-controls">
          <button
            type="button"
            className="speed-btn"
            disabled={isBusy || currentStep <= 0 || solutionMoves.length === 0}
            onClick={handlePrevStep}
          >
            Prev
          </button>
          <button
            type="button"
            className="action-btn primary"
            style={{ flex: "0 0 auto", padding: "6px 14px" }}
            disabled={isBusy || solutionMoves.length === 0}
            onClick={handleTogglePlay}
          >
            {isPlaying ? "Pause" : currentStep >= solutionMoves.length && solutionMoves.length > 0 ? "Replay" : "Play"}
          </button>
          <button
            type="button"
            className="speed-btn"
            disabled={isBusy || currentStep >= solutionMoves.length || solutionMoves.length === 0}
            onClick={handleNextStep}
          >
            Next
          </button>
          <span className="speed-label">
            Step {currentStep}/{solutionMoves.length}
          </span>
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

        <div className="timeline-moves" aria-label="Solution move chips">
          {solutionMoves.length === 0 ? (
            <span className="dsa-key">Run a solver to populate the timeline.</span>
          ) : (
            solutionMoves.map((move, idx) => {
              const stepNum = idx + 1;
              let cls = "move-chip";
              if (stepNum < currentStep) cls += " done";
              else if (stepNum === currentStep) cls += " active";
              return (
                <button
                  key={`${stepNum}-${move}`}
                  type="button"
                  className={cls}
                  disabled={isBusy}
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToStep(stepNum);
                  }}
                >
                  <small>{stepNum}.</small> {move}
                </button>
              );
            })
          )}
        </div>
      </footer>
    </div>
  );
}

export default App;
