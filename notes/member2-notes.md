# Member 2 Notes — Queue, Hash Table, Tree, and BFS

Simple viva study notes for the data structures and algorithms owned by Member 2 in **CubeMaster**.

## 1. Queue (`backend/queue.py`)
- **Rule:** FIFO (First In, First Out) — the first cube state added is the first one checked.
- **Why BFS needs it:** Exploring states in FIFO order guarantees BFS checks all depth-1 moves before depth-2 moves, so the first solved state found is the shortest solution.
- **Operations:**
  - `enqueue(item)`: appends to the back in **O(1)** time.
  - `dequeue()`: reads `items[head]` and moves `head` forward in **O(1)** amortized time (avoids shifting the list with `pop(0)`).
  - **Compaction:** removes old popped slots once `head > 64` and at least half of the list is unused.

## 2. Hash Table (`backend/hashTable.py`)
- **Rule:** Stores key–value pairs in buckets computed by `hashKey(key) % capacity`.
- **Why BFS needs it:** Avoids checking the same cube state twice (e.g., `R` followed by `R'`), keeping lookups **O(1)** on average.
- **Collision handling:** **Separate chaining** — each bucket is a list of `[key, value]` pairs.
- **Resizing:** When `(count + 1) / capacity > 0.75` (`maxLoadFactor`), the table doubles its bucket count and re-inserts every existing key at its new index.

## 3. Search Tree (`backend/tree.py`)
- **Structure:** Each `TreeNode` stores `state`, `parent`, `move`, `depth`, and `children`.
- **Why it is efficient:** Instead of copying a full move list into every node, `rebuildPath(node)` follows `parent` pointers back from the goal node to the root and reverses the moves once at the end.

## 4. BFS (`backend/bfs.py`)
- Starts from a `TreeNode` root in a `Queue` and tracks seen states with `getStateKey(cube)` inside a `HashTable`.
- Records step events (`enqueue`, `dequeue`, `skip`, `solved`, `limit`), capped at `MAX_RECORDED_EVENTS = 250`.
- Stops cleanly at `DEFAULT_TIME_LIMIT = 10.0` seconds or `DEFAULT_STATE_LIMIT = 200000` states, then the frontend falls back to **Reverse** and shows why the search stopped.

## 5. Two-Way BFS for 2x2 (`backend/bfs.py`, `backend/validate.py`)
- **Validation:** `validate2x2Cube(cube)` checks:
  1. Each of the 6 colors appears exactly 4 times.
  2. All 8 corner pieces exist with no duplicates.
  3. Total corner twist is a multiple of 3 (`totalTwist % 3 == 0`).
- **Fixed corner goal:** Using only `U, R, F` turns keeps the back-bottom-left corner (`D[1][0]`, `B[1][1]`, `L[1][0]`) fixed, so `build2x2GoalFromFixedCorner(cube)` determines all 6 face colors in any orientation.
- **Meeting in the middle:** Searches forward from the start cube and backward from the goal cube, expanding the smaller queue each level. `joinMeetingPaths(fwdNode, bwdNode)` joins the forward moves with the inverted backward moves where the two `HashTable`s meet.
