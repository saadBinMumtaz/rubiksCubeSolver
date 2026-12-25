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
    name: "BFS (Breadth-First Search — 3x3 Learn)",
    text: "Explores moves level by level using a FIFO Queue and a Hash Table of visited states. Always finds the shortest move sequence on 1-4 move scrambles.",
  },
  {
    name: "Two-Way BFS (2x2)",
    text: "Searches forward from the scrambled cube and backward from the solved cube at the same time. Stops as soon as both frontiers meet in the middle.",
  },
  {
    name: "DFS / IDA* (Depth-First Search)",
    text: "Dives down one move branch on a LIFO Stack and undoes dead-end moves (backtracking). On 2x2 it uses iterative deepening with BFS-built pruning tables to solve any scramble; on 3x3 Learn it runs plain DFS on 1-4 move scrambles.",
  },
  {
    name: "Two-Phase (Full Solve — 3x3)",
    text: "Our own Kociemba two-phase solver. Phase 1 uses IDA* with BFS-built pruning tables to reach the G1 subgroup (only U, D, R2, L2, F2, B2 needed), and Phase 2 solves inside G1 to the goal.",
  },
  {
    name: "Reverse (4x4 & 5x5)",
    text: "Pushes recorded scramble and manual moves onto a LIFO Stack and pops their inverse moves one by one.",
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
