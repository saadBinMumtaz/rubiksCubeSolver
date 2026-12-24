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
py -m backend.cube
py -m backend.moves
py -m backend.stack
py -m backend.linkedList
py -m backend.check
py -m backend.benchmark
```

## DSA Notes (2D Arrays, Stack, Linked List, and DFS)

### 1. 2D Arrays (`backend/cube.py`, `backend/moves.py`)
- Each of the 6 cube faces (`U, R, F, D, L, B`) is represented as an `N x N` 2D list of sticker colour letters, supporting `2x2`, `3x3`, `4x4`, and `5x5` cubes with the same code.
- Rotating a face 90° clockwise maps `face[row][col]` to `newFace[col][n - 1 - row]` in `O(N^2)` time.
- Outer turns rotate one face plus the 4 adjacent edge strips; inner slice turns (`2U`, `2R`, etc.) cycle only the matching inner ring of stickers.

### 2. Stack (`backend/stack.py`, `backend/reverse.py`)
- A **LIFO (Last-In, First-Out)** data structure where `push`, `pop`, `peek`, `isEmpty`, and `getSize` all run in `O(1)` time using the end of a Python list as the top.
- **Reverse Solver:** Pushes every scramble and manual move onto the stack, then pops them one by one and applies `getInverseMove(move)` (`R` <-> `R'`, `R2` <-> `R2`). This guarantees a solution for any scramble length in `O(m)` time and `O(m)` space (where `m` is the number of moves).

### 3. Doubly Linked List (`backend/linkedList.py`)
- `MoveHistory` stores each move in a `MoveNode` with both `prev` and `next` pointers, tracking `head`, `tail`, and `current`.
- **Undo (`O(1)`):** Moves `current` backward to `current.prev` and returns `getInverseMove(undoneMove)` to revert the cube.
- **Redo (`O(1)`):** Moves `current` forward to `current.next` and returns the move to re-apply.
- Adding a new move after undoing unlinks any stale redo nodes after `current` so history stays consistent.

### 4. DFS with Backtracking (`backend/dfs.py`)
- Explores one move branch all the way down to `maxDepth` (`6` for 2x2, `4` for 3x3, `3` for 4x4/5x5) before backing up.
- Uses `pathStack` to track the active move path and modifies a single `workCube` in place. On a dead end, it **backtracks** by popping the move from `pathStack` and applying `getInverseMove`, keeping memory usage `O(maxDepth)` instead of copying cubes at every node.
- **Pruning (`isUselessMove`):** Skips turning the same layer and face twice in a row (e.g. `R` then `R'`) and skips duplicate commuting opposite-face orderings (`D` after `U`, `L` after `R`, `B` after `F`).
- **Safety Limits:** Stops cleanly at `10` seconds or `200,000` explored states (`time_limit` / `state_limit`) so the app never freezes and can fall back to the Reverse solver.

## Benchmark Results (`py -m backend.benchmark`)

Reproducible comparison of **BFS**, **DFS**, and **Reverse** on identical seeded scrambles across all 4 cube sizes:

| Cube | Scramble | Method | Status | Moves | Explored | Time (ms) |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 2x2 | 2 (`F B2`) | BFS | solved | 1 | 8 | 0.53 |
| 2x2 | 2 (`F B2`) | DFS | solved | 1 | 98 | 4.74 |
| 2x2 | 2 (`F B2`) | REVERSE | solved | 2 | 3 | 0.08 |
| 2x2 | 3 (`R' D2 R2`) | BFS | solved | 3 | 1269 | 92.06 |
| 2x2 | 3 (`R' D2 R2`) | DFS | solved | 3 | 1106 | 48.63 |
| 2x2 | 3 (`R' D2 R2`) | REVERSE | solved | 3 | 4 | 0.07 |
| 3x3 | 2 (`U2 D'`) | BFS | solved | 2 | 56 | 5.36 |
| 3x3 | 2 (`U2 D'`) | DFS | solved | 2 | 41 | 1.91 |
| 3x3 | 2 (`U2 D'`) | REVERSE | solved | 2 | 3 | 0.05 |
| 3x3 | 3 (`L B L'`) | BFS | solved | 3 | 2679 | 350.33 |
| 3x3 | 3 (`L B L'`) | DFS | solved | 3 | 2613 | 153.16 |
| 3x3 | 3 (`L B L'`) | REVERSE | solved | 3 | 4 | 0.11 |
| 4x4 | 2 (`2F' 2L'`) | BFS | solved | 2 | 935 | 149.02 |
| 4x4 | 2 (`2F' 2L'`) | DFS | solved | 2 | 1008 | 65.82 |
| 4x4 | 2 (`2F' 2L'`) | REVERSE | solved | 2 | 3 | 0.06 |
| 5x5 | 2 (`2L' F`) | BFS | solved | 2 | 296 | 100.78 |
| 5x5 | 2 (`2L' F`) | DFS | solved | 2 | 268 | 40.41 |
| 5x5 | 2 (`2L' F`) | REVERSE | solved | 2 | 3 | 0.20 |

### Key Takeaways
- **Reverse (Stack)** always finishes in under **0.3 ms** and explores only `m + 1` states, scaling effortlessly to full 20-move and 40-move scrambles.
- **BFS (Queue + Hash Table)** guarantees the shortest move count (notice `2x2` scramble `F B2` solved in **1 move** instead of 2), at the cost of higher memory and state expansion.
- **DFS (Backtracking)** uses `O(maxDepth)` memory and avoids copying cube states, running faster than BFS on shallow 3-move scrambles while staying bounded by depth, time, and state limits.
