const FACES = ["U", "R", "F", "D", "L", "B"];
const SUFFIXES = ["", "'", "2"];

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
  gridTemplateColumns: "repeat(6, 1fr)",
  gap: "6px",
};

const buttonStyle = {
  padding: "7px 4px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.8rem",
  fontWeight: 600,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "6px",
  cursor: "pointer",
};

// Manual move buttons for outer faces (and inner layers on 4x4 / 5x5)
function Controls({ size = 3, onMove, disabled = false }) {
  const outerMoves = buildLayerMoves(1);
  const innerMoves = size >= 4 ? buildLayerMoves(2) : [];

  function handleClick(move) {
    if (!disabled && onMove) {
      onMove(move);
    }
  }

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
    </div>
  );
}

export default Controls;
