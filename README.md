# CubeMaster

An interactive 3D Rubik's Cube and Data Structures & Algorithms visualizer supporting 2x2, 3x3, 4x4, and 5x5 cubes. Built with a Flask backend and a React + Three.js + `@xyflow/react` frontend.

## Screenshots

### Desktop (1440px) — 3x3 Full Solve (Phase 1 + Phase 2)
![CubeMaster Desktop Full Solve](docs/screenshots/desktop_fullsolve_1440.png)

### Desktop (1440px) — 3x3 BFS (Learn Mode)
![CubeMaster Desktop BFS](docs/screenshots/desktop_bfs_1440.png)

### Mobile (390px) — Top-Down Search Graph
![CubeMaster Mobile Full Solve](docs/screenshots/mobile_fullsolve_390.png)

## Architecture

- **Backend (`backend/`):** Python + Flask REST API (`backend/app.py`).
  - **Cube model & moves:** `cube.py`, `moves.py`, `state.py` (compact tuple representation with precomputed permutation tables for fast move application).
  - **Custom DSA classes (used by the solvers):**
    - `stack.py` — LIFO `Stack` (Reverse solver, DFS/IDA* path tracking).
    - `queue.py` — FIFO `Queue` (BFS and Two-Way BFS frontiers, pruning table generation).
    - `linkedList.py` — Doubly linked list `MoveHistory` (O(1) undo/redo).
    - `hashTable.py` — Open-chaining `HashTable` for visited states (**note:** computes bucket indices using Python's built-in `hash()`).
    - `tree.py` — `SearchTree` storing parent links and move edges.
  - **Solvers:**
    - `bfs.py` — Plain BFS (3x3 Learn mode, 1-4 moves) and Two-Way BFS (2x2, any scramble).
    - `dfs.py` — Plain iterative-deepening DFS (3x3 Learn mode, 1-4 moves).
    - `dfs2x2.py` — 2x2 IDA* with BFS-built pruning tables (`backend/cache/prune_2x2.pkl`).
    - `kociemba.py` — Our own from-scratch 3x3 Two-Phase solver (Kociemba's method, no external solver library): Phase 1 reduces any 3x3 into the `G1` subgroup (`U, D, R2, L2, F2, B2`), and Phase 2 solves inside `G1`. Pruning tables are built once via BFS and cached in `backend/cache/prune_3x3.pkl`.
    - `reverse.py` — LIFO Stack inverse solver (4x4 and 5x5, plus available on 2x2 and 3x3).
- **Frontend (`frontend/`):** React + Vite + Three.js (`Cube3d.jsx`) + `@xyflow/react` (`SearchGraph.jsx`).
  - One unified replay timeline drives the 3D cube, the interactive search graph (with real cube faces on every node via `cubeSim.js`), the matching data structure view (Queue, Hash Table, or Stack), and a one-line step explanation.
  - Keyboard shortcuts: `Space` (play/pause), `ArrowLeft` / `ArrowRight` (step).

## Running Locally

### 1. Backend (Python 3.10+)
```bash
py -m pip install -r backend/requirements.txt
py -m backend.buildCache   # pre-builds 2x2 and 3x3 pruning caches in backend/cache/
py -m backend.app          # starts Flask API on http://127.0.0.1:5000
```

### 2. Frontend (Node.js 18+)
```bash
cd frontend
npm install
npm run dev                # starts Vite dev server on http://localhost:5173
```

### 3. Running Backend Checks
```bash
py -m backend.cube
py -m backend.moves
py -m backend.stack
py -m backend.queue
py -m backend.hashTable
py -m backend.linkedList
py -m backend.bfs
py -m backend.dfs2x2
py -m backend.kociemba
```

## Measured Benchmarks

All solutions below were verified by applying the returned moves to the scrambled cube and confirming the solved state:

| Cube | Solver | Test Set | Solved | Avg Time | Worst Time | Longest Solution |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 2x2 | Two-Way BFS (`bfs.py`) | 100 random 20-move scrambles | 100 / 100 | 0.015s | 0.14s | 11 moves |
| 2x2 | DFS / IDA* (`dfs2x2.py`) | 100 random 20-move scrambles | 100 / 100 | 0.002s | 0.02s | 11 moves |
| 3x3 | Two-Phase Full Solve (`kociemba.py`) | 500 random 20-move scrambles + seed 2092 | 500 / 500 | 0.56s | 3.72s | 25 moves |

- **First-run cache generation (`py -m backend.buildCache`):** ~14s once (cached to `backend/cache/`; subsequent startups load tables in ~0.15s). `render.yaml` runs `python -m backend.buildCache` during build so user requests never wait for table generation.

## Limitations

- **3x3 Learn mode (plain BFS / DFS):** Capped at 1-4 move scrambles because unpruned 3x3 state-space search grows exponentially (~18^d).
- **4x4 and 5x5 cubes:** Support **Reverse** only (unsupported solvers and Compare are disabled in the UI; the backend never silently falls back to another solver).
- **Replay event budget:** To keep the browser responsive, search replay records at most 250 events (split evenly between Phase 1 and Phase 2 for Full Solve) and displays a **"Replay shortened"** badge when events were trimmed.
- **Two-Phase optimality:** Full Solve finds short solutions (typically 18-25 moves), not guaranteed shortest-possible (God's number) solutions.
- **HashTable hashing:** `backend/hashTable.py` implements its own bucket array and chaining, but relies on Python's built-in `hash()` to hash state keys.
