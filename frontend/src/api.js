// Base URL of the Flask backend (can be changed with VITE_API_URL when deployed)
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// Shared helper to call the backend and return parsed JSON
async function sendRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  return data;
}

// Check if the Flask server is running
export function checkHealth() {
  return sendRequest("/health", { method: "GET" });
}

// Ask the backend for a solved cube of the given size
export function createCube(size = 3) {
  return sendRequest("/cube/new", {
    method: "POST",
    body: JSON.stringify({ size }),
  });
}

// Ask the backend to apply one move string (like "R", "R'", or "2R")
export function applyCubeMove(cube, move) {
  return sendRequest("/cube/move", {
    method: "POST",
    body: JSON.stringify({ cube, move }),
  });
}

// Ask the backend to apply a list or space-separated string of moves
export function applyCubeMoves(cube, moves) {
  return sendRequest("/cube/move", {
    method: "POST",
    body: JSON.stringify({ cube, moves }),
  });
}

// Ask the backend for a scrambled cube (respects size scramble limits)
export function scrambleCube(size = 3, length) {
  const body = length === undefined ? { size } : { size, length };
  return sendRequest("/cube/scramble", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// Ask the backend to solve the cube with "bfs", "dfs", or "reverse"
export function solveCube(cube, method = "bfs", historyMoves = [], maxSeconds = 4.0) {
  return sendRequest("/cube/solve", {
    method: "POST",
    body: JSON.stringify({ cube, method, historyMoves, maxSeconds }),
  });
}

// Ask the backend to compare BFS, DFS, and Reverse on the same cube
export function compareCube(cube, historyMoves = [], maxSeconds = 4.0) {
  return sendRequest("/cube/compare", {
    method: "POST",
    body: JSON.stringify({ cube, historyMoves, maxSeconds }),
  });
}

// Ask the backend to check color counts (and 2x2 corner pieces and twist)
export function validateCube(cube) {
  return sendRequest("/cube/validate", {
    method: "POST",
    body: JSON.stringify({ cube }),
  });
}
