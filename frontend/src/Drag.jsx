import { useRef, useState } from "react";

const DRAG_THRESHOLD = 28;

// Map a drag direction (left/right/up/down) to a cube layer turn
function getMoveFromDrag(dx, dy, innerLayer) {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (absX < DRAG_THRESHOLD && absY < DRAG_THRESHOLD) {
    return null;
  }

  const prefix = innerLayer ? "2" : "";

  if (absX >= absY) {
    // Horizontal drag turns the top (U) layer
    return dx > 0 ? `${prefix}U'` : `${prefix}U`;
  }

  // Vertical drag turns the right (R) layer
  return dy > 0 ? `${prefix}R'` : `${prefix}R`;
}

// Drag pad that turns cube layers when the user drags with a mouse
function Drag({ size = 3, disabled = false, onTurnMove }) {
  const startRef = useRef(null);
  const [innerLayer, setInnerLayer] = useState(false);
  const [lastMove, setLastMove] = useState("");

  function handlePointerDown(event) {
    if (disabled) {
      return;
    }
    startRef.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerUp(event) {
    if (!startRef.current || disabled) {
      return;
    }

    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;
    startRef.current = null;

    const useInner = size >= 4 && innerLayer;
    const move = getMoveFromDrag(dx, dy, useInner);
    if (move && onTurnMove) {
      setLastMove(move);
      onTurnMove(move);
    }
  }

  return (
    <div className="drag-box">
      <div className="drag-head">
        <span>Drag to Turn</span>
        {size >= 4 && (
          <button
            type="button"
            className={innerLayer ? "speed-btn active" : "speed-btn"}
            onClick={() => setInnerLayer(!innerLayer)}
          >
            {innerLayer ? "Layer 2" : "Outer"}
          </button>
        )}
      </div>

      <div
        className="drag-pad"
        role="button"
        tabIndex={0}
        aria-label="Drag left or right to turn U, up or down to turn R"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <span>Drag left/right (U) or up/down (R)</span>
        {lastMove && <small>Last drag move: {lastMove}</small>}
      </div>
    </div>
  );
}

export default Drag;
