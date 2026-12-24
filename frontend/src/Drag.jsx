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

// Drag and swipe pad that turns cube layers with mouse or touch
function Drag({ size = 3, disabled = false, onTurnMove }) {
  const startRef = useRef(null);
  const [innerLayer, setInnerLayer] = useState(false);
  const [lastMove, setLastMove] = useState("");

  function beginDrag(x, y) {
    if (disabled) {
      return;
    }
    startRef.current = { x, y };
  }

  function finishDrag(x, y) {
    if (!startRef.current || disabled) {
      return;
    }

    const dx = x - startRef.current.x;
    const dy = y - startRef.current.y;
    startRef.current = null;

    const useInner = size >= 4 && innerLayer;
    const move = getMoveFromDrag(dx, dy, useInner);
    if (move && onTurnMove) {
      setLastMove(move);
      onTurnMove(move);
    }
  }

  function handlePointerDown(event) {
    beginDrag(event.clientX, event.clientY);
  }

  function handlePointerUp(event) {
    finishDrag(event.clientX, event.clientY);
  }

  // Touch events give smooth swipe support on mobile phones
  function handleTouchStart(event) {
    if (event.touches.length === 0) {
      return;
    }
    const touch = event.touches[0];
    beginDrag(touch.clientX, touch.clientY);
  }

  function handleTouchEnd(event) {
    if (event.changedTouches.length === 0) {
      return;
    }
    const touch = event.changedTouches[0];
    finishDrag(touch.clientX, touch.clientY);
  }

  return (
    <div className="drag-box">
      <div className="drag-head">
        <span>Drag / Swipe to Turn</span>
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
        aria-label="Drag or swipe left or right to turn U, up or down to turn R"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <span>Drag or swipe left/right (U) or up/down (R)</span>
        {lastMove && <small>Last move: {lastMove}</small>}
      </div>
    </div>
  );
}

export default Drag;
