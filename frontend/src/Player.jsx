// Speed presets for playback (milliseconds between moves)
const SPEED_OPTIONS = [
  { label: "0.5x", ms: 1200 },
  { label: "1x", ms: 600 },
  { label: "2x", ms: 300 },
];

// Shows the solution move list and playback controls
function Player({
  moves = [],
  currentStep = 0,
  status,
  method,
  isPlaying = false,
  speed = 600,
  onChangeSpeed,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onSelectStep,
}) {
  if (!status) {
    return <p>Run a solver to see the solution moves.</p>;
  }

  if (moves.length === 0) {
    return (
      <p>
        {method ? method.toUpperCase() : "Solver"} finished with status:{" "}
        <strong>{status}</strong> (no moves to play).
      </p>
    );
  }

  return (
    <div className="player-box">
      <div className="player-summary">
        <span>
          Step {currentStep} / {moves.length}
        </span>
        <span>
          {method ? method.toUpperCase() : ""} ({status})
        </span>
      </div>

      <div className="btn-row">
        <button
          type="button"
          className="action-btn"
          disabled={currentStep <= 0}
          onClick={onPrevStep}
        >
          Prev
        </button>
        <button
          type="button"
          className="action-btn primary"
          onClick={onTogglePlay}
        >
          {isPlaying ? "Pause" : currentStep >= moves.length ? "Replay" : "Play"}
        </button>
        <button
          type="button"
          className="action-btn"
          disabled={currentStep >= moves.length}
          onClick={onNextStep}
        >
          Next
        </button>
      </div>

      <div className="speed-row" role="group" aria-label="Playback speed">
        <span className="speed-label">Speed:</span>
        {SPEED_OPTIONS.map((opt) => {
          const isActive = speed === opt.ms;
          return (
            <button
              key={opt.label}
              type="button"
              className={isActive ? "speed-btn active" : "speed-btn"}
              aria-pressed={isActive}
              onClick={() => onChangeSpeed && onChangeSpeed(opt.ms)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="move-list" aria-label="Solution moves">
        {moves.map((move, index) => {
          const stepNumber = index + 1;
          let chipClass = "move-chip";
          if (stepNumber < currentStep) {
            chipClass += " done";
          } else if (stepNumber === currentStep) {
            chipClass += " active";
          }

          return (
            <button
              key={`${stepNumber}-${move}`}
              type="button"
              className={chipClass}
              onClick={() => onSelectStep && onSelectStep(stepNumber)}
            >
              <small>{stepNumber}.</small> {move}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Player;
