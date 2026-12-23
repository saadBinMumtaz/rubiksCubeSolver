// Reusable loading state banner with spinner for solver and API actions
const boxStyle = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  padding: "10px 14px",
  backgroundColor: "var(--bg-stage)",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
};

const spinnerStyle = {
  width: "20px",
  height: "20px",
  borderRadius: "50%",
  border: "3px solid var(--border-color)",
  borderTopColor: "var(--accent-blue)",
  animation: "cubeMasterSpin 0.8s linear infinite",
  flexShrink: 0,
};

const textWrapStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "2px",
};

const labelStyle = {
  fontSize: "0.88rem",
  fontWeight: 600,
  color: "var(--text-main)",
};

const detailStyle = {
  fontSize: "0.78rem",
  color: "var(--text-muted)",
};

function Loader({ visible = false, label = "Solving cube...", detail = "" }) {
  if (!visible) {
    return null;
  }

  return (
    <div style={boxStyle} role="status" aria-live="polite">
      <style>
        {"@keyframes cubeMasterSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"}
      </style>
      <span style={spinnerStyle} aria-hidden="true" />
      <div style={textWrapStyle}>
        <span style={labelStyle}>{label}</span>
        {detail && <span style={detailStyle}>{detail}</span>}
      </div>
    </div>
  );
}

export default Loader;
