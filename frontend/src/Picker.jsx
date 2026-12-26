// Supported Rubik's cube sizes and solver methods
const CUBE_SIZES = [2, 3, 4, 5];

export const SOLVER_METHODS = [
  { id: "full_solve", label: "Full Solve" },
  { id: "bfs", label: "BFS" },
  { id: "dfs", label: "DFS" },
  { id: "reverse", label: "Undo scramble" },
];

// Return which solver methods are supported for a given cube size
export function getSupportedSolvers(size) {
  if (size === 2) {
    return ["bfs", "dfs", "reverse"];
  }
  if (size === 3) {
    return ["full_solve", "bfs", "dfs", "reverse"];
  }
  // 4x4 and 5x5 support Reverse only
  return ["reverse"];
}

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

// Buttons to pick which solver algorithm to run (disables unsupported choices per size)
export function SolverPicker({ method, size = 3, onChange, disabled = false }) {
  const supported = getSupportedSolvers(size);

  return (
    <div className="solver-picker" role="group" aria-label="Solver method">
      {SOLVER_METHODS.map((item) => {
        const isSupported = supported.includes(item.id);
        const isActive = method === item.id;
        const isDisabled = disabled || !isSupported;
        const displayLabel =
          size === 3 && (item.id === "bfs" || item.id === "dfs")
            ? `${item.label} (Learn)`
            : item.label;

        return (
          <button
            key={item.id}
            type="button"
            className={isActive ? "size-btn active" : "size-btn"}
            aria-pressed={isActive}
            disabled={isDisabled}
            title={isSupported ? displayLabel : `${item.label} is not supported on ${size}x${size}`}
            onClick={() => !isDisabled && onChange(item.id)}
          >
            {displayLabel}
          </button>
        );
      })}
    </div>
  );
}

export default Picker;
