import { useEffect } from "react";

const FACES = ["U", "R", "F", "D", "L", "B"];
const SUFFIXES = ["", "'", "2"];

// Map a keyboard event to a move string like "R" or "R'" (Shift = prime)
function getMoveFromKeyEvent(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return null;
  }

  const key = event.key.toUpperCase();
  if (!FACES.includes(key)) {
    return null;
  }

  return event.shiftKey ? key + "'" : key;
}

// Build the list of move labels for a layer (1 = outer, 2 = inner slice)
function buildLayerMoves(layer) {
  const prefix = layer === 1 ? "" : String(layer);
  const moves = [];

  for (let i = 0; i < FACES.length; i++) {
    const face = FACES[i];
    for (let j = 0; j < SUFFIXES.length; j++) {
      moves.push(prefix + face + SUFFIXES[j]);
    }
  }

  return moves;
}

const sectionTitleStyle = {
  fontSize: "0.8rem",
  fontWeight: 600,
  color: "var(--text-muted)",
  marginBottom: "6px",
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(46px, 1fr))",
  gap: "6px",
};

const buttonStyle = {
  minHeight: "40px",
  padding: "8px 4px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.82rem",
  fontWeight: 600,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "6px",
  cursor: "pointer",
};

// Manual move buttons and keyboard shortcuts for outer and inner turns
function Controls({ size = 3, onMove, disabled = false }) {
  const outerMoves = buildLayerMoves(1);
  const innerMoves = size >= 4 ? buildLayerMoves(2) : [];

  function handleClick(move) {
    if (!disabled && onMove) {
      onMove(move);
    }
  }

  // Listen for U, R, F, D, L, B key presses (hold Shift for prime turn)
  useEffect(() => {
    function handleKeyDown(event) {
      if (disabled || !onMove) {
        return;
      }

      const move = getMoveFromKeyEvent(event);
      if (move) {
        event.preventDefault();
        onMove(move);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [disabled, onMove]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <div>
        <div style={sectionTitleStyle}>Outer Moves</div>
        <div style={gridStyle} role="group" aria-label="Outer face moves">
          {outerMoves.map((move) => (
            <button
              key={move}
              type="button"
              disabled={disabled}
              style={{
                ...buttonStyle,
                opacity: disabled ? 0.5 : 1,
                cursor: disabled ? "not-allowed" : "pointer",
              }}
              onClick={() => handleClick(move)}
            >
              {move}
            </button>
          ))}
        </div>
      </div>

      {innerMoves.length > 0 && (
        <div>
          <div style={sectionTitleStyle}>Inner Layer Moves (2nd Slice)</div>
          <div style={gridStyle} role="group" aria-label="Inner layer moves">
            {innerMoves.map((move) => (
              <button
                key={move}
                type="button"
                disabled={disabled}
                style={{
                  ...buttonStyle,
                  opacity: disabled ? 0.5 : 1,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
                onClick={() => handleClick(move)}
              >
                {move}
              </button>
            ))}
          </div>
        </div>
      )}
      <p style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
        Keyboard: U R F D L B (hold Shift for prime &apos;)
      </p>
    </div>
  );
}

export default Controls;
