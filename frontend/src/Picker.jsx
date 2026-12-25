// Supported Rubik's cube sizes and solver methods
const CUBE_SIZES = [2, 3, 4, 5];

const SOLVER_METHODS = [
  { id: "bfs", label: "BFS" },
  { id: "dfs", label: "DFS" },
  { id: "reverse", label: "Reverse" },
];

// Buttons to pick the cube size (2x2 to 5x5)
function Picker({ size, onChange, disabled = false }) {
  return (
    <div className="size-picker" role="group" aria-label="Cube size">
      {CUBE_SIZES.map((value) => {
        const isActive = size === value;
        return (
          <button
            key={value}
            type="button"
            className={isActive ? "size-btn active" : "size-btn"}
            aria-pressed={isActive}
            disabled={disabled}
            onClick={() => !disabled && onChange(value)}
          >
            {value}x{value}
          </button>
        );
      })}
    </div>
  );
}

// Buttons to pick which solver algorithm to run
export function SolverPicker({ method, onChange, disabled = false }) {
  return (
    <div className="solver-picker" role="group" aria-label="Solver method">
      {SOLVER_METHODS.map((item) => {
        const isActive = method === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={isActive ? "size-btn active" : "size-btn"}
            aria-pressed={isActive}
            disabled={disabled}
            onClick={() => !disabled && onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export default Picker;
