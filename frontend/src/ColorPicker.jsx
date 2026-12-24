import { useState } from "react";

// Standard sticker palette matching backend/cube.py
const PALETTE = [
  { code: "W", name: "White", css: "var(--cube-white)" },
  { code: "R", name: "Red", css: "var(--cube-red)" },
  { code: "G", name: "Green", css: "var(--cube-green)" },
  { code: "Y", name: "Yellow", css: "var(--cube-yellow)" },
  { code: "O", name: "Orange", css: "var(--cube-orange)" },
  { code: "B", name: "Blue", css: "var(--cube-blue)" },
];

const FACE_ORDER = ["U", "R", "F", "D", "L", "B"];

function getColorCss(code) {
  const found = PALETTE.find((item) => item.code === code);
  return found ? found.css : "var(--bg-stage)";
}

// Create a default solved 2x2 cube if cubeState is not loaded yet
function makeSolved2x2() {
  return {
    U: [["W", "W"], ["W", "W"]],
    R: [["R", "R"], ["R", "R"]],
    F: [["G", "G"], ["G", "G"]],
    D: [["Y", "Y"], ["Y", "Y"]],
    L: [["O", "O"], ["O", "O"]],
    B: [["B", "B"], ["B", "B"]],
  };
}

// Hand-coloring tool for 2x2 cubes only
function ColorPicker({ cubeState, onChangeCube }) {
  const [selectedColor, setSelectedColor] = useState("W");
  const activeCube = cubeState && cubeState.U.length === 2 ? cubeState : makeSolved2x2();

  function paintSticker(face, rowIdx, colIdx) {
    const nextCube = {};
    for (let i = 0; i < FACE_ORDER.length; i++) {
      const f = FACE_ORDER[i];
      nextCube[f] = activeCube[f].map((row) => [...row]);
    }
    nextCube[face][rowIdx][colIdx] = selectedColor;
    onChangeCube(nextCube);
  }

  return (
    <div className="color-picker">
      <div className="palette-row" role="group" aria-label="Sticker color palette">
        {PALETTE.map((item) => {
          const isSelected = selectedColor === item.code;
          return (
            <button
              key={item.code}
              type="button"
              className={isSelected ? "palette-btn active" : "palette-btn"}
              aria-label={item.name}
              aria-pressed={isSelected}
              onClick={() => setSelectedColor(item.code)}
            >
              <span
                className="color-swatch"
                style={{ backgroundColor: item.css }}
              />
              <span>{item.code}</span>
            </button>
          );
        })}
      </div>

      <div className="face-grid-list">
        {FACE_ORDER.map((face) => (
          <div key={face} className="face-editor">
            <span className="face-label">{face}</span>
            <div className="sticker-grid">
              {activeCube[face].map((row, rIdx) =>
                row.map((colorCode, cIdx) => (
                  <button
                    key={`${face}-${rIdx}-${cIdx}`}
                    type="button"
                    className="sticker-cell"
                    aria-label={`${face} row ${rIdx + 1} col ${cIdx + 1} (${colorCode})`}
                    style={{ backgroundColor: getColorCss(colorCode) }}
                    onClick={() => paintSticker(face, rIdx, cIdx)}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ColorPicker;
