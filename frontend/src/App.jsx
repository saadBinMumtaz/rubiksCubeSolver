import { useEffect, useState } from "react";
import { applyCubeMove, applyCubeMoves, checkHealth, createCube, scrambleCube, solveCube, validateCube } from "./api.js";
import ColorPicker from "./ColorPicker.jsx";
import Cube3d from "./Cube3d.jsx";
import Drag from "./Drag.jsx";
import Picker, { SolverPicker } from "./Picker.jsx";
import Player from "./Player.jsx";
import QueueView from "./QueueView.jsx";
import StackView from "./StackView.jsx";
import TreeView from "./TreeView.jsx";
import VisitedView from "./VisitedView.jsx";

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
  // Default to a standard 3x3 cube and BFS solver
  const [cubeSize, setCubeSize] = useState(3);
  const [solverMethod, setSolverMethod] = useState("bfs");
  const [cubeState, setCubeState] = useState(null);
  const [apiStatus, setApiStatus] = useState("checking");
  const [scrambleMoves, setScrambleMoves] = useState([]);
  const [solveResult, setSolveResult] = useState(null);
  const [solveStartCube, setSolveStartCube] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [searchEventStep, setSearchEventStep] = useState(0);
  const [limitNotice, setLimitNotice] = useState("");
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(600);
  const [isBusy, setIsBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [validNotice, setValidNotice] = useState("");

  // Check if the Flask backend is reachable when the page loads
  useEffect(() => {
    let active = true;

    checkHealth()
      .then(() => {
        if (active) {
          setApiStatus("online");
        }
      })
      .catch(() => {
        if (active) {
          setApiStatus("offline");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Load a solved cube from the API whenever the selected size changes
  useEffect(() => {
    let active = true;
    setScrambleMoves([]);
    setSolveResult(null);
    setSolveStartCube(null);
    setCurrentStep(0);
    setSearchEventStep(0);
    setLimitNotice("");
    if (cubeSize !== 2) {
      setShowColorPicker(false);
    }
    setIsPlaying(false);
    setErrorText("");

    createCube(cubeSize)
      .then((data) => {
        if (active) {
          setCubeState(data.cube);
          setApiStatus("online");
        }
      })
      .catch(() => {
        if (active) {
          // Cube3d falls back to a solved sample cube when cubeState is null
          setCubeState(null);
          setApiStatus("offline");
        }
      });

    return () => {
      active = false;
    };
  }, [cubeSize]);

  // Apply the first `step` solution moves onto the starting cube
  async function jumpToStep(step) {
    if (!solveStartCube || !solveResult) {
      return;
    }

    const clamped = Math.max(0, Math.min(step, solveResult.moves.length));
    if (clamped === 0) {
      setCubeState(solveStartCube);
      setCurrentStep(0);
      return;
    }

    try {
      const data = await applyCubeMoves(
        solveStartCube,
        solveResult.moves.slice(0, clamped)
      );
      setCubeState(data.cube);
      setCurrentStep(clamped);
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
      jumpToStep(currentStep + 1);
    }, playbackSpeed);

    return () => clearTimeout(timer);
  }, [isPlaying, currentStep, solveResult, solveStartCube, playbackSpeed]);

  // Toggle between Play, Pause, and Replay from the start
  async function handleTogglePlay() {
    if (!solveResult || solveResult.moves.length === 0) {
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

  // Step backward by one move in the solution
  function handlePrevStep() {
    setIsPlaying(false);
    jumpToStep(currentStep - 1);
  }

  // Step forward by one move in the solution
  function handleNextStep() {
    setIsPlaying(false);
    jumpToStep(currentStep + 1);
  }

  // Jump directly to a clicked move step
  function handleSelectStep(stepNumber) {
    setIsPlaying(false);
    jumpToStep(stepNumber);
  }

  // Ask the backend for a new scrambled cube
  async function handleScramble() {
    setIsBusy(true);
    setErrorText("");
    setSolveResult(null);
    setSolveStartCube(null);
    setCurrentStep(0);
    setSearchEventStep(0);
    setLimitNotice("");
    if (cubeSize !== 2) {
      setShowColorPicker(false);
    }
    setIsPlaying(false);

    try {
      const data = await scrambleCube(cubeSize);
      setCubeState(data.cube);
      setScrambleMoves(data.moves);
      setApiStatus("online");
    } catch (err) {
      setErrorText(err.message || "Could not scramble cube.");
      setApiStatus("offline");
    } finally {
      setIsBusy(false);
    }
  }

  // Ask the backend for a fresh solved cube of the current size
  async function handleReset() {
    setIsBusy(true);
    setErrorText("");
    setScrambleMoves([]);
    setSolveResult(null);
    setSolveStartCube(null);
    setCurrentStep(0);
    setSearchEventStep(0);
    setLimitNotice("");
    if (cubeSize !== 2) {
      setShowColorPicker(false);
    }
    setIsPlaying(false);

    try {
      const data = await createCube(cubeSize);
      setCubeState(data.cube);
      setApiStatus("online");
    } catch {
      // Fall back to the local solved sample cube if the backend is offline
      setCubeState(null);
      setApiStatus("offline");
    } finally {
      setIsBusy(false);
    }
  }

  // Apply a hand-colored 2x2 cube update and clear old solver results
  function handleHandColorChange(nextCube) {
    setCubeState(nextCube);
    setScrambleMoves([]);
    setSolveResult(null);
    setSolveStartCube(null);
    setCurrentStep(0);
    setSearchEventStep(0);
    setLimitNotice("");
    setErrorText("");
    setValidNotice("");
  }

  // Validate the current cube and show clear input errors if invalid
  async function handleValidate() {
    if (!cubeState) {
      setErrorText("Backend must be online to validate.");
      return;
    }

    setErrorText("");
    setValidNotice("");

    try {
      const check = await validateCube(cubeState);
      if (check.valid) {
        setValidNotice(`Valid ${check.size}x${check.size} cube.`);
      } else {
        setErrorText(check.message || "Cube state is invalid.");
      }
      setApiStatus("online");
    } catch (err) {
      setErrorText(err.message || "Could not validate cube.");
    }
  }

  // Apply one manual move (from drag or swipe) via the backend API
  async function handleTurnMove(move) {
    if (!cubeState) {
      setErrorText("Backend must be online to turn layers.");
      return;
    }

    setErrorText("");
    setValidNotice("");

    try {
      const data = await applyCubeMove(cubeState, move);
      setCubeState(data.cube);
      setScrambleMoves((prev) => [...prev, move]);
      setSolveResult(null);
      setSolveStartCube(null);
      setCurrentStep(0);
      setApiStatus("online");
    } catch (err) {
      setErrorText(err.message || "Could not apply move.");
    }
  }

  // Run the selected solver (BFS, DFS, or Reverse) on the current cube
  async function handleSolve() {
    if (!cubeState) {
      setErrorText("Backend must be online to solve.");
      return;
    }

    setIsBusy(true);
    setIsPlaying(false);
    setLimitNotice("");
    setValidNotice("");
    setErrorText("");

    try {
      const startCube = solveStartCube || cubeState;
      const check = await validateCube(startCube);
      if (!check.valid) {
        setErrorText(check.message || "Cube state is invalid.");
        return;
      }

      let result = await solveCube(startCube, solverMethod, scrambleMoves);

      // If BFS or DFS hits a limit, explain why and fall back to Reverse
      if (solverMethod !== "reverse" && result.status !== "solved") {
        const reason = getLimitMessage(result);
        setLimitNotice(`${reason} Falling back to Reverse.`);
        result = await solveCube(startCube, "reverse", scrambleMoves);
      }

      setSolveStartCube(startCube);
      setCubeState(startCube);
      setSolveResult(result);
      setCurrentStep(0);
      setSearchEventStep(result.events ? result.events.length : 0);
      setApiStatus("online");
    } catch (err) {
      setErrorText(err.message || "Could not solve cube.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="app-shell">
      {/* Top bar with app name and space for cube size picker */}
      <header className="app-header">
        <div className="header-brand">
          <h1>CubeMaster</h1>
          <p>2x2 to 5x5 Rubik&apos;s Cube Solver</p>
        </div>
        <div className="header-controls">
          <Picker size={cubeSize} onChange={setCubeSize} />
        </div>
      </header>

      {/* Middle area: 3D cube on the left, controls and results on the right */}
      <main className="app-main">
        <section className="cube-stage">
          <div className="stage-header">
            <h2>3D Cube View ({cubeSize}x{cubeSize})</h2>
            <span className={`api-badge ${apiStatus}`}>
              API: {apiStatus}
            </span>
          </div>
          <div className="stage-box">
            <Cube3d cubeState={cubeState} size={cubeSize} />
          </div>
          <Drag
            size={cubeSize}
            disabled={isBusy}
            onTurnMove={handleTurnMove}
          />
        </section>

        <aside className="side-panel">
          <section className="panel-card">
            <h2>Controls</h2>
            <SolverPicker method={solverMethod} onChange={setSolverMethod} />
            <div className="btn-row">
              <button
                type="button"
                className="action-btn primary"
                disabled={isBusy}
                onClick={handleScramble}
              >
                {isBusy ? "Working..." : "Scramble"}
              </button>
              <button
                type="button"
                className="action-btn"
                disabled={isBusy}
                onClick={handleReset}
              >
                Reset
              </button>
              <button
                type="button"
                className="action-btn primary"
                disabled={isBusy}
                onClick={handleSolve}
              >
                Solve
              </button>
              {cubeSize === 2 && (
                <button
                  type="button"
                  className="action-btn"
                  disabled={isBusy}
                  onClick={() => setShowColorPicker(!showColorPicker)}
                >
                  {showColorPicker ? "Hide Paint" : "Paint 2x2"}
                </button>
              )}
            </div>
            {errorText && <p className="error-text">{errorText}</p>}
            {limitNotice && <p className="limit-banner">{limitNotice}</p>}
            {!limitNotice && solveResult && solveResult.status !== "solved" && (
              <p className="limit-banner">{getLimitMessage(solveResult)}</p>
            )}
            {scrambleMoves.length > 0 && (
              <p className="scramble-text">
                Scramble ({scrambleMoves.length}): {scrambleMoves.join(" ")}
              </p>
            )}
            {solveResult && (
              <p className="scramble-text">
                {solveResult.method.toUpperCase()} ({solveResult.status}):{" "}
                {solveResult.moves.length > 0
                  ? solveResult.moves.join(" ")
                  : "No moves"}
              </p>
            )}
          </section>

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
                  disabled={isBusy}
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
            <p>States explored, time taken, and status go here.</p>
          </section>
        </aside>
      </main>

      {/* Reverse stack animation when Reverse runs (directly or as fallback) */}
      {solveResult && solveResult.method === "reverse" && (
        <section className="panel-card">
          <h2>Reverse Stack</h2>
          <StackView
            events={solveResult.events}
            stepDelayMs={playbackSpeed}
          />
        </section>
      )}

      {/* Step controls for recorded BFS search events */}
      {solveResult && solveResult.method === "bfs" && solveResult.events.length > 0 && (
        <section className="panel-card event-stepper">
          <div className="event-stepper-head">
            <h2>Search Events</h2>
            <span className="player-summary">
              Event {searchEventStep} / {solveResult.events.length}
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
              max={solveResult.events.length}
              value={searchEventStep}
              onChange={(e) => setSearchEventStep(Number(e.target.value))}
            />
            <button
              type="button"
              className="speed-btn"
              disabled={searchEventStep >= solveResult.events.length}
              onClick={() => setSearchEventStep(searchEventStep + 1)}
            >
              Next
            </button>
            <button
              type="button"
              className="speed-btn"
              disabled={searchEventStep >= solveResult.events.length}
              onClick={() => setSearchEventStep(solveResult.events.length)}
            >
              End
            </button>
          </div>
        </section>
      )}

      {/* Bottom row: boxes for the data structure views */}
      <section className="dsa-section">
        <div className="panel-card">
          <h2>Queue View</h2>
          <QueueView
            events={solveResult ? solveResult.events : []}
            eventCount={searchEventStep}
            method={solveResult ? solveResult.method : ""}
          />
        </div>
        <div className="panel-card">
          <h2>Visited Set View</h2>
          <VisitedView
            events={solveResult ? solveResult.events : []}
            eventCount={searchEventStep}
            method={solveResult ? solveResult.method : ""}
          />
        </div>
        <div className="panel-card">
          <h2>Search Tree View</h2>
          <TreeView
            events={solveResult ? solveResult.events : []}
            eventCount={searchEventStep}
            method={solveResult ? solveResult.method : ""}
          />
        </div>
      </section>
    </div>
  );
}

export default App;
