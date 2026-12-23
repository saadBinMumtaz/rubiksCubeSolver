// Supported Rubik's cube sizes
const CUBE_SIZES = [2, 3, 4, 5];

// Buttons to pick the cube size (2x2 to 5x5)
function Picker({ size, onChange }) {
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
            onClick={() => onChange(value)}
          >
            {value}x{value}
          </button>
        );
      })}
    </div>
  );
}

export default Picker;
