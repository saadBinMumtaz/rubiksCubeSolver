# CubeMaster

A web app to scramble 2x2, 3x3, 4x4, and 5x5 Rubik's Cubes, view them in 3D, and solve them using BFS, DFS, or Reverse.

## Stack
- **Backend:** Python with Flask (`backend/`)
- **Frontend:** React with Three.js (`frontend/`)

## Cube Format
- **Face order:** `U, R, F, D, L, B` (Up, Right, Front, Down, Left, Back)
- **Colours:** `W` (White), `R` (Red), `G` (Green), `Y` (Yellow), `O` (Orange), `B` (Blue)
- Each face is stored as an `N x N` 2D list of colour letters.

## Move Notation
- Outer layers: `U, R, F, D, L, B` with `'` for counter-clockwise and `2` for half turns (e.g., `R`, `R'`, `R2`).
- Inner layers (for 4x4 and 5x5): `2R`, `2U`, etc. for the second layer.

## Running Backend Checks
From the project root:
```bash
python -m backend.cube
```
