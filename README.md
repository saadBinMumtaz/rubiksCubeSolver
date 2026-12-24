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
