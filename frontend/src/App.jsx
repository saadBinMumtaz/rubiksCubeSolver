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
import Picker, { SolverPicker } from "./Picker.jsx";
import Player from "./Player.jsx";
import QueueView from "./QueueView.jsx";
import StackView from "./StackView.jsx";
import TreeView from "./TreeView.jsx";
import VisitedView from "./VisitedView.jsx";

const SCRAMBLE_LIMITS = { 2: 20, 3: 20, 4: 40, 5: 40 };
const INTERACTIVE_TIMEOUT_SEC = 4.0;

const DSA_TABS = [
  { id: "bfs", label: "BFS (Queue · Hash · Tree)" },
  { id: "dfs", label: "DFS (Backtracking)" },
  { id: "reverse", label: "Reverse (LIFO Stack)" },
  { id: "history", label: "Linked List (History)" },
  { id: "compare", label: "Compare (Table & Chart)" },
];

// Compute the inverse of a move string like "R" -> "R'", "2U'" -> "2U", "F2" -> "F2"
function getInverseMove(move) {
  if (!move) return "";
  if (move.endsWith("'")) return move.slice(0, -1);
  if (move.endsWith("2")) return move;
  return `${move}'`;
}

// Build a plain-English message when BFS or DFS stops at a limit
function getLimitMessage(result) {
  if (!result || result.status === "solved") {
    return "";
  }

  const label = result.method ? result.method.toUpperCase() : "Search";
  if (result.status === "time_limit") {
    return `${label} stopped at the time limit (${result.seconds}s, ${result.explored} states explored).`;
  }
  if (result.status === "state_limit") {
    return `${label} stopped at the state limit (${result.explored} states explored in ${result.seconds}s).`;
  }
  if (result.status === "depth_limit") {
    return `${label} reached its depth limit (${result.explored} states explored in ${result.seconds}s).`;
  }
  return `${label} stopped with status "${result.status}" (${result.explored} states explored).`;
}

// Main layout for the CubeMaster web app
function App() {
  const [cubeSize, setCubeSize] = useState(3);
  const [solverMethod, setSolverMethod] = useState("bfs");
  const [scrambleLength, setScrambleLength] = useState(3);
  const [cubeState, setCubeState] = useState(null);

  // Move history (Doubly Linked List model: moves array + current index pointer)
  const [moveHistory, setMoveHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [generatedScrambleCount, setGeneratedScrambleCount] = useState(0);

  // Solver results preserved separately so fallback never erases BFS/DFS events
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
  const [playbackSpeed, setPlaybackSpeed] = useState(600);
  const [activeMove, setActiveMove] = useState(null);

  // UI state
  const [activeDsaTab, setActiveDsaTab] = useState("bfs");
  const [showManualPad, setShowManualPad] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [limitNotice, setLimitNotice] = useState("");
  const [errorText, setErrorText] = useState("");
  const [validNotice, setValidNotice] = useState("");

  // Refs to prevent stale async responses and coordinate 3D animation completion
  const requestIdRef = useRef(0);
  const pendingCubeRef = useRef(null);
  const moveSeqRef = useRef(0);

  const isLocked = isBusy || isPlaying;
  const maxScramble = SCRAMBLE_LIMITS[cubeSize] || 20;
  const activeHistoryMoves = historyIndex >= 0 ? moveHistory.slice(0, historyIndex + 1) : [];
  const manualMoveCount = Math.max(0, activeHistoryMoves.length - generatedScrambleCount);
  const scramblePresets = [3, 5, 10, maxScramble];

  // Trigger a smooth 3D slice turn animation, then commit the next cube state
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

  // Clear solver & playback state (used on reset, scramble, or size change)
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

  // Load a solved cube whenever the selected size changes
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
    setScrambleLength((prev) => Math.min(prev, SCRAMBLE_LIMITS[cubeSize] || 20));

    createCube(cubeSize)
      .then((data) => {
        if (requestIdRef.current === reqId) {
          setCubeState(data.cube);
        }
      })
      .catch(() => {
        if (requestIdRef.current === reqId) {
          setCubeState(null);
          setErrorText("Local backend server is not running (start with: py -m backend.app).");
        }
      });
  }, [cubeSize]);

  // Apply the first `step` solution moves onto the starting cube
  async function jumpToStep(step, animateSingleMove = null) {
    if (!solveStartCube || !solveResult) {
      return;
    }

    const clamped = Math.max(0, Math.min(step, solveResult.moves.length));
    if (clamped === 0) {
      pendingCubeRef.current = null;
      setActiveMove(null);
      setCubeState(solveStartCube);
      setCurrentStep(0);
      return;
    }

    try {
      const data = await applyCubeMoves(
        solveStartCube,
        solveResult.moves.slice(0, clamped)
      );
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

  // Advance playback automatically while Play is active
  useEffect(() => {
    if (!isPlaying || !solveResult || !solveStartCube) {
      return;
    }

    if (currentStep >= solveResult.moves.length) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      const nextMove = solveResult.moves[currentStep];
      jumpToStep(currentStep + 1, nextMove);
    }, playbackSpeed);

    return () => clearTimeout(timer);
  }, [isPlaying, currentStep, solveResult, solveStartCube, playbackSpeed]);

  async function handleTogglePlay() {
    if (isBusy || !solveResult || solveResult.moves.length === 0) {
      return;
    }

    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    if (currentStep >= solveResult.moves.length) {
      await jumpToStep(0);
    }
    setIsPlaying(true);
  }

  function handlePrevStep() {
    if (isBusy || !solveResult || currentStep <= 0) return;
    setIsPlaying(false);
    const undoneMove = solveResult.moves[currentStep - 1];
    jumpToStep(currentStep - 1, getInverseMove(undoneMove));
  }

  function handleNextStep() {
    if (isBusy || !solveResult || currentStep >= solveResult.moves.length) return;
    setIsPlaying(false);
    const nextMove = solveResult.moves[currentStep];
    jumpToStep(currentStep + 1, nextMove);
  }

  function handleSelectStep(stepNumber) {
    if (isBusy) return;
    setIsPlaying(false);
    jumpToStep(stepNumber);
  }

  // Generate a new scramble of the chosen length
  async function handleScramble() {
    if (isLocked) return;
    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel(`Scrambling ${cubeSize}x${cubeSize} (${scrambleLength} moves)...`);
    setErrorText("");
    clearSolveState();

    try {
      const data = await scrambleCube(cubeSize, scrambleLength);
      if (requestIdRef.current !== reqId) return;
      setCubeState(data.cube);
      setMoveHistory(data.moves);
      setHistoryIndex(data.moves.length - 1);
      setGeneratedScrambleCount(data.moves.length);
    } catch (err) {
      if (requestIdRef.current === reqId) {
        setErrorText(err.message || "Could not scramble cube.");
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  // Reset to a fresh solved cube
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
      if (requestIdRef.current === reqId) {
        setCubeState(data.cube);
      }
    } catch {
      if (requestIdRef.current === reqId) {
        setCubeState(null);
        setErrorText("Local backend server is not running (start with: py -m backend.app).");
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  // Apply a hand-colored 2x2 cube update
  function handleHandColorChange(nextCube) {
    if (isLocked) return;
    setCubeState(nextCube);
    setMoveHistory([]);
    setHistoryIndex(-1);
    setGeneratedScrambleCount(0);
    clearSolveState();
    setErrorText("");
  }

  // Validate the current cube
  async function handleValidate() {
    if (isLocked || !cubeState) return;
    setErrorText("");
    setValidNotice("");

    try {
      const check = await validateCube(cubeState);
      if (check.valid) {
        setValidNotice(`Valid ${check.size}x${check.size} cube.`);
      } else {
        setErrorText(check.message || "Cube state is invalid.");
      }
    } catch (err) {
      setErrorText(err.message || "Could not validate cube.");
    }
  }

  // Apply one manual move (from Controls buttons, keyboard, or Drag pad)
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
      if (generatedScrambleCount > trimmed.length) {
        setGeneratedScrambleCount(trimmed.length);
      }

      clearSolveState();
      animateMoveToState(move, data.cube);
    } catch (err) {
      setErrorText(err.message || "Could not apply move.");
    }
  }

  // Doubly linked list Undo: apply inverse of current move and step pointer back
  async function handleUndoMove() {
    if (isLocked || !cubeState || historyIndex < 0) return;
    const moveToUndo = moveHistory[historyIndex];
    const inverse = getInverseMove(moveToUndo);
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

  // Doubly linked list Redo: re-apply next move and step pointer forward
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

  // Run the selected solver (BFS, DFS, or Reverse)
  async function handleSolve() {
    if (isLocked) return;
    if (!cubeState) {
      setErrorText("Local backend server must be running to solve.");
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel(
      `Running ${solverMethod.toUpperCase()} (limit: ${INTERACTIVE_TIMEOUT_SEC}s / 200k states)...`
    );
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

      const initialResult = await solveCube(
        startCube,
        solverMethod,
        activeHistoryMoves,
        INTERACTIVE_TIMEOUT_SEC
      );
      if (requestIdRef.current !== reqId) return;

      // Save the primary solver's events so fallback never wipes them
      if (solverMethod === "bfs") {
        setBfsResult(initialResult);
        setSearchEventStep(initialResult.events ? initialResult.events.length : 0);
        setActiveDsaTab("bfs");
      } else if (solverMethod === "dfs") {
        setDfsResult(initialResult);
        setActiveDsaTab("dfs");
      } else {
        setReverseResult(initialResult);
        setActiveDsaTab("reverse");
      }

      let finalResult = initialResult;

      // If BFS or DFS hits a limit, explain why and fall back to Reverse
      if (solverMethod !== "reverse" && initialResult.status !== "solved") {
        const reason = getLimitMessage(initialResult);
        setLimitNotice(`${reason} Falling back to Reverse.`);
        setBusyLabel("Search hit limit — running Reverse Stack fallback...");
        const fallback = await solveCube(
          startCube,
          "reverse",
          activeHistoryMoves,
          INTERACTIVE_TIMEOUT_SEC
        );
        if (requestIdRef.current !== reqId) return;
        setReverseResult(fallback);
        finalResult = fallback;
      }

      setSolveStartCube(startCube);
      setCubeState(startCube);
      setSolveResult(finalResult);
      setCurrentStep(0);
    } catch (err) {
      if (requestIdRef.current === reqId) {
        setErrorText(err.message || "Could not solve cube.");
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  // Run BFS, DFS, and Reverse on the same cube and show Compare Table + Bar Chart
  async function handleCompareAll() {
    if (isLocked) return;
    if (!cubeState) {
      setErrorText("Local backend server must be running to compare solvers.");
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsBusy(true);
    setBusyLabel("Comparing BFS, DFS, and Reverse on this cube...");
    setErrorText("");
    setLimitNotice("");

    try {
      const startCube = solveStartCube || cubeState;
      const report = await compareCube(startCube, activeHistoryMoves, INTERACTIVE_TIMEOUT_SEC);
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
    } catch (err) {
      if (requestIdRef.current === reqId) {
        setErrorText(err.message || "Could not compare solvers.");
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setIsBusy(false);
        setBusyLabel("");
      }
    }
  }

  return (
    <div className="app-shell">
      {/* Top bar with app name and cube size picker */}
      <header className="app-header">
        <div className="header-brand">
          <h1>CubeMaster</h1>
          <p>2x2 to 5x5 Rubik&apos;s Cube &amp; DSA Visualizer</p>
        </div>
        <div className="header-controls">
          <Picker size={cubeSize} onChange={setCubeSize} disabled={isLocked} />
        </div>
      </header>

      {/* Middle area: 3D cube on the left, controls and results on the right */}
      <main className="app-main">
        <section className="cube-stage">
          <div className="stage-header">
            <h2>3D Cube View ({cubeSize}x{cubeSize})</h2>
            <div className="move-counter-bar" aria-label="Move counts">
              <span>Scramble: <strong>{generatedScrambleCount}</strong></span>
              <span>Manual: <strong>{manualMoveCount}</strong></span>
              <span>Total: <strong>{activeHistoryMoves.length}</strong></span>
            </div>
          </div>

          <div className="stage-box">
            <Cube3d
              cubeState={cubeState}
              size={cubeSize}
              activeMove={activeMove}
              disabled={isLocked}
              turnDurationMs={Math.min(260, Math.max(120, Math.floor(playbackSpeed * 0.65)))}
              onMoveDone={handleMoveAnimationDone}
              onTurnMove={handleTurnMove}
            />
          </div>

          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", textAlign: "center" }}>
            Drag any sticker on the cube to turn that face or slice · Drag background to rotate camera
          </p>
        </section>

        <aside className="side-panel">
          <section className="panel-card">
            <h2>Controls</h2>
            <SolverPicker
              method={solverMethod}
              onChange={setSolverMethod}
              disabled={isLocked}
            />

            {/* Scramble length presets so BFS/DFS can be tested live on shallow scrambles */}
            <div className="scramble-presets" role="group" aria-label="Scramble length">
              <span className="speed-label">Scramble Moves:</span>
              {scramblePresets.map((len) => {
                const isActive = scrambleLength === len;
                const label = len === maxScramble ? `Max (${len})` : String(len);
                return (
                  <button
                    key={len}
                    type="button"
                    className={isActive ? "speed-btn active" : "speed-btn"}
                    disabled={isLocked}
                    onClick={() => setScrambleLength(len)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="action-btn primary"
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
                disabled={isLocked}
                onClick={handleCompareAll}
              >
                Compare All
              </button>
              <button
                type="button"
                className="action-btn"
                disabled={isLocked}
                onClick={() => setShowManualPad((prev) => !prev)}
              >
                {showManualPad ? "Hide Move Pad" : "Move Buttons"}
              </button>
              {cubeSize === 2 && (
                <button
                  type="button"
                  className="action-btn"
                  disabled={isLocked}
                  onClick={() => setShowColorPicker(!showColorPicker)}
                >
                  {showColorPicker ? "Hide Paint" : "Paint 2x2"}
                </button>
              )}
            </div>

            <Loader
              visible={isBusy}
              label={busyLabel || "Working..."}
              detail="Controls are locked while the solver runs."
            />

            {errorText && <p className="error-text">{errorText}</p>}
            {limitNotice && <p className="limit-banner">{limitNotice}</p>}
            {!limitNotice && solveResult && solveResult.status !== "solved" && (
              <p className="limit-banner">{getLimitMessage(solveResult)}</p>
            )}
            {activeHistoryMoves.length > 0 && (
              <p className="scramble-text">
                Moves ({activeHistoryMoves.length}): {activeHistoryMoves.join(" ")}
              </p>
            )}
          </section>

          {showManualPad && (
            <section className="panel-card">
              <h2>Manual Moves</h2>
              <Controls
                size={cubeSize}
                disabled={isLocked}
                onMove={handleTurnMove}
              />
            </section>
          )}

          {cubeSize === 2 && showColorPicker && (
            <section className="panel-card">
              <h2>Hand-Color 2x2</h2>
              <ColorPicker
                cubeState={cubeState}
                onChangeCube={handleHandColorChange}
              />
              <div className="btn-row">
                <button
                  type="button"
                  className="action-btn"
                  disabled={isLocked}
                  onClick={handleValidate}
                >
                  Validate 2x2
                </button>
              </div>
              {validNotice && <p className="valid-text">{validNotice}</p>}
            </section>
          )}

          <section className="panel-card">
            <h2>Solution Moves</h2>
            <Player
              moves={solveResult ? solveResult.moves : []}
              currentStep={currentStep}
              status={solveResult ? solveResult.status : ""}
              method={solveResult ? solveResult.method : ""}
              isPlaying={isPlaying}
              speed={playbackSpeed}
              onChangeSpeed={setPlaybackSpeed}
              onTogglePlay={handleTogglePlay}
              onPrevStep={handlePrevStep}
              onNextStep={handleNextStep}
              onSelectStep={handleSelectStep}
            />
          </section>

          <section className="panel-card">
            <h2>Stats</h2>
            <SolverStats result={solveResult} />
          </section>

          <section className="panel-card">
            <Help defaultOpen={false} />
          </section>
        </aside>
      </main>

      {/* Prominent Data Structures Showcase Hub */}
      <section className="panel-card dsa-hub">
        <div className="stage-header">
          <h2>Data Structures Showcase</h2>
          <div className="dsa-tabs" role="tablist" aria-label="Data Structure Views">
            {DSA_TABS.map((tab) => {
              const isActive = activeDsaTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={isActive ? "dsa-tab-btn active" : "dsa-tab-btn"}
                  onClick={() => setActiveDsaTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* BFS Tab: Event Stepper + Queue, Hash Table (Visited Set), and Search Tree */}
        {activeDsaTab === "bfs" && (
          <div className="dsa-tab-content">
            {bfsResult && bfsResult.events && bfsResult.events.length > 0 && (
              <div className="event-stepper">
                <div className="event-stepper-head">
                  <strong>BFS Step Replay</strong>
                  <span className="player-summary" style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                    {bfsResult.truncated && (
                      <span
                        style={{
                          padding: "2px 7px",
                          borderRadius: "999px",
                          fontSize: "0.72rem",
                          fontWeight: 600,
                          color: "#fbbf24",
                          border: "1px solid rgba(251, 191, 36, 0.55)",
                          backgroundColor: "rgba(251, 191, 36, 0.12)",
                        }}
                      >
                        Replay shortened
                      </span>
                    )}
                    <span>
                      Event {searchEventStep} / {bfsResult.events.length}
                    </span>
                  </span>
                </div>
                <div className="event-stepper-controls">
                  <button
                    type="button"
                    className="speed-btn"
                    disabled={searchEventStep <= 1}
                    onClick={() => setSearchEventStep(1)}
                  >
                    Start
                  </button>
                  <button
                    type="button"
                    className="speed-btn"
                    disabled={searchEventStep <= 1}
                    onClick={() => setSearchEventStep(searchEventStep - 1)}
                  >
                    Prev
                  </button>
                  <input
                    type="range"
                    className="event-slider"
                    aria-label="Search event step"
                    min={1}
                    max={bfsResult.events.length}
                    value={searchEventStep}
                    onChange={(e) => setSearchEventStep(Number(e.target.value))}
                  />
                  <button
                    type="button"
                    className="speed-btn"
                    disabled={searchEventStep >= bfsResult.events.length}
                    onClick={() => setSearchEventStep(searchEventStep + 1)}
                  >
                    Next
                  </button>
                  <button
                    type="button"
                    className="speed-btn"
                    disabled={searchEventStep >= bfsResult.events.length}
                    onClick={() => setSearchEventStep(bfsResult.events.length)}
                  >
                    End
                  </button>
                </div>
              </div>
            )}

            {bfsResult && bfsResult.method === "two_way_bfs" && (
              <p className="scramble-text">
                2x2 solved with Two-Way BFS in {bfsResult.seconds}s ({bfsResult.explored} states
                explored across forward &amp; backward frontiers).
              </p>
            )}

            <div className="dsa-section">
              <div className="panel-card">
                <h2>Queue View (FIFO)</h2>
                <QueueView
                  events={bfsResult ? bfsResult.events : []}
                  eventCount={searchEventStep}
                  method={bfsResult ? bfsResult.method : ""}
                  truncated={Boolean(bfsResult && bfsResult.truncated)}
                />
              </div>
              <div className="panel-card">
                <h2>Visited Set (Hash Table)</h2>
                <VisitedView
                  events={bfsResult ? bfsResult.events : []}
                  eventCount={searchEventStep}
                  method={bfsResult ? bfsResult.method : ""}
                  truncated={Boolean(bfsResult && bfsResult.truncated)}
                />
              </div>
              <div className="panel-card">
                <h2>Search Tree View</h2>
                <TreeView
                  events={bfsResult ? bfsResult.events : []}
                  eventCount={searchEventStep}
                  method={bfsResult ? bfsResult.method : ""}
                  truncated={Boolean(bfsResult && bfsResult.truncated)}
                />
              </div>
            </div>
          </div>
        )}

        {/* DFS Tab: Backtracking Stack */}
        {activeDsaTab === "dfs" && (
          <div className="dsa-tab-content">
            <DfsView
              events={dfsResult ? dfsResult.events : []}
              stepDelayMs={playbackSpeed}
              truncated={Boolean(dfsResult && dfsResult.truncated)}
            />
          </div>
        )}

        {/* Reverse Tab: LIFO Stack */}
        {activeDsaTab === "reverse" && (
          <div className="dsa-tab-content">
            <StackView
              events={reverseResult ? reverseResult.events : []}
              stepDelayMs={playbackSpeed}
              truncated={Boolean(reverseResult && reverseResult.truncated)}
            />
          </div>
        )}

        {/* Linked List Tab: Move History with Undo / Redo */}
        {activeDsaTab === "history" && (
          <div className="dsa-tab-content">
            <History
              moves={moveHistory}
              currentIndex={historyIndex}
              disabled={isLocked}
              onUndo={handleUndoMove}
              onRedo={handleRedoMove}
              onClear={handleReset}
            />
          </div>
        )}

        {/* Compare Tab: Table & Bar Chart */}
        {activeDsaTab === "compare" && (
          <div className="dsa-tab-content">
            <Compare
              result={solveResult}
              comparison={comparisonResult}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export default App;
