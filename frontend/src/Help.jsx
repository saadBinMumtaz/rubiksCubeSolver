import { useState } from "react";

// Collapsible "How to Use" guide explaining controls, notation, and solvers
const wrapStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
};

const headerRowStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "10px",
};

const toggleBtnStyle = {
  padding: "5px 10px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "6px",
  cursor: "pointer",
};

const bodyStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  padding: "12px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
  fontSize: "0.86rem",
  color: "var(--text-muted)",
};

const sectionTitleStyle = {
  fontSize: "0.84rem",
  fontWeight: 700,
  color: "var(--text-main)",
  marginBottom: "4px",
};

const listStyle = {
  paddingLeft: "18px",
  display: "flex",
  flexDirection: "column",
  gap: "4px",
};

const codeStyle = {
  fontFamily: "var(--font-mono)",
  color: "var(--text-main)",
};

function Help({ defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div style={wrapStyle}>
      <div style={headerRowStyle}>
        <h2>How to Use</h2>
        <button
          type="button"
          style={toggleBtnStyle}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? "Hide Guide" : "Show Guide"}
        </button>
      </div>

      {isOpen && (
        <div style={bodyStyle}>
          <div>
            <div style={sectionTitleStyle}>1. Pick a Cube &amp; Scramble</div>
            <ul style={listStyle}>
              <li>Choose 2x2, 3x3, 4x4, or 5x5 from the top bar.</li>
              <li>
                Generated scrambles stay within limits: up to 20 moves for 2x2/3x3 and up to 40
                moves for 4x4/5x5.
              </li>
            </ul>
          </div>

          <div>
            <div style={sectionTitleStyle}>2. Rotate &amp; Turn Manually</div>
            <ul style={listStyle}>
              <li>Drag on the 3D cube to orbit the camera; scroll to zoom.</li>
              <li>
                Use move buttons or press <span style={codeStyle}>U R F D L B</span> (hold{" "}
                <span style={codeStyle}>Shift</span> for counter-clockwise prime turns).
              </li>
              <li>
                Notation: <span style={codeStyle}>R</span> = clockwise,{" "}
                <span style={codeStyle}>R&apos;</span> = counter-clockwise,{" "}
                <span style={codeStyle}>R2</span> = half turn,{" "}
                <span style={codeStyle}>2R</span> = second inner slice (4x4 &amp; 5x5).
              </li>
            </ul>
          </div>

          <div>
            <div style={sectionTitleStyle}>3. Solvers &amp; DSA Views</div>
            <ul style={listStyle}>
              <li>
                <strong>Reverse:</strong> Pushes move history onto a Stack and pops each inverse
                move (solves any scramble length).
              </li>
              <li>
                <strong>BFS:</strong> Uses a Queue, Hash Table, and Search Tree for shortest paths
                on shallow scrambles.
              </li>
              <li>
                <strong>DFS:</strong> Searches depth-first with backtracking up to depth, time, and
                state limits, then falls back to Reverse if a limit is hit.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default Help;
