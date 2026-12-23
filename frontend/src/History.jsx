// Displays the doubly linked list move history with Undo / Redo / Clear buttons
const containerStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
};

const headerRowStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "8px",
  flexWrap: "wrap",
};

const metaStyle = {
  fontFamily: "var(--font-mono)",
  fontSize: "0.8rem",
  color: "var(--text-muted)",
};

const btnRowStyle = {
  display: "flex",
  gap: "6px",
};

const btnStyle = {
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

const listBoxStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "6px",
  minHeight: "64px",
  maxHeight: "160px",
  overflowY: "auto",
  padding: "10px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const nodeChipStyle = {
  padding: "4px 8px",
  borderRadius: "6px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.8rem",
  fontWeight: 600,
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  color: "var(--text-main)",
};

const currentChipStyle = {
  ...nodeChipStyle,
  borderColor: "var(--accent-blue)",
  backgroundColor: "rgba(59, 130, 246, 0.18)",
};

const undoneChipStyle = {
  ...nodeChipStyle,
  borderStyle: "dashed",
  color: "var(--text-muted)",
  opacity: 0.55,
};

function History({
  moves = [],
  currentIndex = null,
  onUndo = null,
  onRedo = null,
  onClear = null,
  disabled = false,
}) {
  const safeCurrent = currentIndex === null ? moves.length - 1 : currentIndex;
  const activeCount = Math.max(0, Math.min(safeCurrent + 1, moves.length));
  const canUndo = !disabled && activeCount > 0 && Boolean(onUndo);
  const canRedo = !disabled && safeCurrent < moves.length - 1 && Boolean(onRedo);
  const canClear = !disabled && moves.length > 0 && Boolean(onClear);

  return (
    <div style={containerStyle}>
      <div style={headerRowStyle}>
        <span style={metaStyle}>
          Active: {activeCount} / {moves.length}
        </span>

        <div style={btnRowStyle}>
          <button
            type="button"
            style={{ ...btnStyle, opacity: canUndo ? 1 : 0.45 }}
            disabled={!canUndo}
            onClick={() => onUndo && onUndo()}
          >
            Undo
          </button>
          <button
            type="button"
            style={{ ...btnStyle, opacity: canRedo ? 1 : 0.45 }}
            disabled={!canRedo}
            onClick={() => onRedo && onRedo()}
          >
            Redo
          </button>
          <button
            type="button"
            style={{ ...btnStyle, opacity: canClear ? 1 : 0.45 }}
            disabled={!canClear}
            onClick={() => onClear && onClear()}
          >
            Clear
          </button>
        </div>
      </div>

      <div style={listBoxStyle} aria-label="Move history linked list">
        {moves.length === 0 ? (
          <p style={{ margin: "auto 0" }}>No moves yet. Scramble or turn a face to start history.</p>
        ) : (
          moves.map((move, idx) => {
            const isCurrent = idx === safeCurrent;
            const isUndone = idx > safeCurrent;
            const chipStyle = isCurrent
              ? currentChipStyle
              : isUndone
                ? undoneChipStyle
                : nodeChipStyle;

            return (
              <span
                key={`${idx}-${move}`}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <span style={chipStyle}>
                  {idx + 1}. {move}
                </span>
                {idx < moves.length - 1 && (
                  <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>&harr;</span>
                )}
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

export default History;
