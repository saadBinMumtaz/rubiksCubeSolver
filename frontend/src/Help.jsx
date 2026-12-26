// "How it works" panel explaining BFS, Two-Way BFS, DFS/IDA*, Two-Phase Full Solve, and Reverse
const listWrapStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

const cardStyle = {
  padding: "8px 10px",
  backgroundColor: "#edf2f4",
  border: "1px solid #8d99ae",
  borderLeft: "4px solid #2b2d42",
  borderRadius: "6px",
  display: "flex",
  flexDirection: "column",
  gap: "3px",
};

const titleStyle = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.78rem",
  fontWeight: 700,
  color: "#2b2d42",
};

const descStyle = {
  fontSize: "0.8rem",
  color: "#2b2d42",
  lineHeight: 1.4,
};

const kbdStyle = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.74rem",
  fontWeight: 700,
  padding: "1px 5px",
  backgroundColor: "#ffffff",
  border: "1px solid #8d99ae",
  borderRadius: "4px",
  color: "#2b2d42",
};

const ALGORITHMS = [
  {
    name: "Two-Way BFS (2x2 any scramble, 3x3 up to 8 moves)",
    text: "Searches forward from the scrambled cube and backward from the solved cube at the same time using our FIFO Queue and Hash Table. Stops as soon as both frontiers meet in the middle, guaranteeing the shortest move sequence.",
  },
  {
    name: "DFS / IDA* (2x2 any scramble, 3x3 up to 8 moves)",
    text: "Iterative-deepening depth-first search on our LIFO Stack with BFS-built pruning tables. Dives down promising branches, undoes dead-end moves (backtracking), and skips branches that cannot finish within the depth bound.",
  },
  {
    name: "Two-Phase (Full Solve — 3x3, any scramble or manual turns)",
    text: "Our own Kociemba two-phase solver. Phase 1 uses IDA* with BFS-built pruning tables to reach the G1 subgroup (only U, D, R2, L2, F2, B2 needed), and Phase 2 solves inside G1 to the goal. Handles outer and inner-layer turns.",
  },
  {
    name: "Undo scramble (not a search — 4x4 & 5x5 only option, also on 2x2 & 3x3)",
    text: "Not a search algorithm: pushes recorded scramble and manual moves onto our LIFO Stack and pops their inverse moves one by one. On 4x4 and 5x5 cubes, only Undo scramble is available.",
  },
];

function Help() {
  return (
    <div style={listWrapStyle} aria-label="How CubeMaster solvers work">
      {ALGORITHMS.map((algo) => (
        <div key={algo.name} style={cardStyle}>
          <div style={titleStyle}>{algo.name}</div>
          <div style={descStyle}>{algo.text}</div>
        </div>
      ))}

      <div style={{ ...cardStyle, borderLeft: "4px solid #ef233c" }}>
        <div style={titleStyle}>Controls &amp; Keyboard Shortcuts</div>
        <div style={descStyle}>
          Press <span style={kbdStyle}>Space</span> to play/pause replay,{" "}
          <span style={kbdStyle}>&larr;</span> / <span style={kbdStyle}>&rarr;</span> to step
          backward or forward. Drag a cube sticker to turn a face; drag the background to orbit.
        </div>
      </div>
    </div>
  );
}

export default Help;
