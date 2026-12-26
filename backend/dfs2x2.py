# 2x2 Iterative-Deepening DFS (IDA*) with BFS-built pruning tables.
# Uses our own Queue and HashTable to build Corner Orientation (729 states) and
# Corner Permutation (5,040 states) pruning tables once (cached to disk), then
# searches with our own Stack using IDA* backtracking.
import os
import pickle
import time

from backend.bfs import TWO_WAY_2X2_MOVES, build2x2GoalFromFixedCorner
from backend.cube import createSolvedCube
from backend.hashTable import HashTable
from backend.moves import applyMove, getInverseMove
from backend.queue import Queue
from backend.replay import DepthStatsTracker, MAX_KEY_STEPS, capKeyEvents
from backend.stack import Stack
from backend.state import copyCube, isSolved
from backend.validate import validate2x2Cube

DEFAULT_TIME_LIMIT = 10.0
DEFAULT_STATE_LIMIT = None
MAX_RECORDED_EVENTS = MAX_KEY_STEPS

CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
CACHE_PATH = os.path.join(CACHE_DIR, "pruning_2x2.pkl")

# The 7 movable corners when back-bottom-left (DBL) is kept fixed.
# Each corner is listed as (U/D sticker, clockwise sticker, counter-clockwise sticker).
MOVABLE_CORNERS_2X2 = [
    (("U", 1, 1), ("R", 0, 0), ("F", 0, 1)),  # 0: URF
    (("U", 1, 0), ("F", 0, 0), ("L", 0, 1)),  # 1: UFL
    (("U", 0, 0), ("L", 0, 0), ("B", 0, 1)),  # 2: ULB
    (("U", 0, 1), ("B", 0, 0), ("R", 0, 1)),  # 3: UBR
    (("D", 0, 1), ("F", 1, 1), ("R", 1, 0)),  # 4: DFR
    (("D", 0, 0), ("L", 1, 1), ("F", 1, 0)),  # 5: DLF
    (("D", 1, 1), ("R", 1, 1), ("B", 1, 0)),  # 6: DRB
]

FACTORIALS_7 = [720, 120, 24, 6, 2, 1, 1]
_TABLES_CACHE = None


def readCornerColors(cube, cornerSpec):
    return tuple(cube[f][r][c] for f, r, c in cornerSpec)


# Extract (perm[0..6], ori[0..6]) relative to goalCube
def cube2x2ToCubies(cube, goalCube):
    udColors = {goalCube["U"][0][0], goalCube["D"][0][0]}
    goalSets = [frozenset(readCornerColors(goalCube, spec)) for spec in MOVABLE_CORNERS_2X2]
    pieceBySet = {s: idx for idx, s in enumerate(goalSets)}

    perm = [0] * 7
    ori = [0] * 7
    for slot, spec in enumerate(MOVABLE_CORNERS_2X2):
        colors = readCornerColors(cube, spec)
        perm[slot] = pieceBySet[frozenset(colors)]
        if colors[0] in udColors:
            ori[slot] = 0
        elif colors[1] in udColors:
            ori[slot] = 1
        else:
            ori[slot] = 2

    return tuple(perm), tuple(ori)


# Encode 7 orientations into 0..728 (last orientation is fixed by sum % 3 == 0)
def encodeOri(ori):
    val = 0
    for i in range(6):
        val = val * 3 + ori[i]
    return val


def decodeOri(idx):
    ori = [0] * 7
    total = 0
    for i in range(5, -1, -1):
        d = idx % 3
        ori[i] = d
        total += d
        idx //= 3
    ori[6] = (-total) % 3
    return tuple(ori)


# Encode permutation of 0..6 into 0..5039 (Lehmer code)
def encodePerm(perm):
    val = 0
    for i in range(6):
        smaller = 0
        pi = perm[i]
        for j in range(i + 1, 7):
            if perm[j] < pi:
                smaller += 1
        val += smaller * FACTORIALS_7[i]
    return val


def decodePerm(idx):
    pool = [0, 1, 2, 3, 4, 5, 6]
    perm = []
    for i in range(6):
        f = FACTORIALS_7[i]
        q, idx = divmod(idx, f)
        perm.append(pool.pop(q))
    perm.append(pool[0])
    return tuple(perm)


# Derive the 9 cubie moves directly from backend/moves.py so signs match 100%
def derive2x2CubieMoves():
    solved = createSolvedCube(2)
    cubieMoves = []
    for move in TWO_WAY_2X2_MOVES:
        c = copyCube(solved)
        applyMove(c, move)
        cubieMoves.append(cube2x2ToCubies(c, solved))
    return cubieMoves


def applyCubieMove(perm, ori, movePerm, moveOri):
    newPerm = tuple(perm[movePerm[i]] for i in range(7))
    newOri = tuple((ori[movePerm[i]] + moveOri[i]) % 3 for i in range(7))
    return newPerm, newOri


# Build exact distance table using BFS with our own Queue and HashTable
def buildBfsPruningTable(size, moveTable):
    dist = [-1] * size
    visited = HashTable(capacity=max(64, size * 2))
    queue = Queue()

    dist[0] = 0
    visited.add(0, 0)
    queue.enqueue(0)

    while not queue.isEmpty():
        curr = queue.dequeue()
        nextDist = dist[curr] + 1
        row = moveTable[curr]
        for nxt in row:
            if not visited.contains(nxt):
                dist[nxt] = nextDist
                visited.add(nxt, nextDist)
                queue.enqueue(nxt)

    return dist


# Build or load cached 2x2 move + pruning tables
def get2x2Tables():
    global _TABLES_CACHE
    if _TABLES_CACHE is not None:
        return _TABLES_CACHE

    if os.path.exists(CACHE_PATH):
        try:
            with open(CACHE_PATH, "rb") as f:
                _TABLES_CACHE = pickle.load(f)
            return _TABLES_CACHE
        except Exception:
            pass

    cubieMoves = derive2x2CubieMoves()

    oriMove = []
    for idx in range(729):
        o = decodeOri(idx)
        row = []
        for mPerm, mOri in cubieMoves:
            _, newO = applyCubieMove((0, 1, 2, 3, 4, 5, 6), o, mPerm, mOri)
            row.append(encodeOri(newO))
        oriMove.append(tuple(row))

    permMove = []
    for idx in range(5040):
        p = decodePerm(idx)
        row = []
        for mPerm, mOri in cubieMoves:
            newP, _ = applyCubieMove(p, (0, 0, 0, 0, 0, 0, 0), mPerm, mOri)
            row.append(encodePerm(newP))
        permMove.append(tuple(row))

    oriPrun = buildBfsPruningTable(729, oriMove)
    permPrun = buildBfsPruningTable(5040, permMove)

    _TABLES_CACHE = {
        "oriMove": oriMove,
        "permMove": permMove,
        "oriPrun": oriPrun,
        "permPrun": permPrun,
    }

    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(CACHE_PATH, "wb") as f:
            pickle.dump(_TABLES_CACHE, f)
    except OSError:
        pass

    return _TABLES_CACHE


def addDfs2x2Event(events, eventType, move, depth, pathStack, inverse=None, reason=None, milestone=None, heuristic=None, bound=None, maxEvents=MAX_RECORDED_EVENTS, truncatedRef=None):
    isFinal = eventType in ("solved", "limit")
    if len(events) >= maxEvents:
        if truncatedRef is not None:
            truncatedRef[0] = True
        if not isFinal or maxEvents <= 0:
            return

    entry = {
        "step": len(events) if len(events) >= maxEvents else len(events) + 1,
        "type": eventType,
        "move": move,
        "inverse": inverse,
        "depth": depth,
        "reason": reason,
        "stack": pathStack.toList(),
    }
    if milestone is not None:
        entry["milestone"] = milestone
    if heuristic is not None:
        entry["heuristic"] = heuristic
    if bound is not None:
        entry["bound"] = bound

    if len(events) >= maxEvents:
        events[-1] = entry
    else:
        events.append(entry)


# Solve any valid 2x2 cube using IDA* (Iterative-Deepening DFS) with BFS-built pruning tables
def solveDfs2x2(
    cube,
    maxSeconds=DEFAULT_TIME_LIMIT,
    maxStates=DEFAULT_STATE_LIMIT,
    maxEvents=MAX_RECORDED_EVENTS,
):
    startTime = time.perf_counter()
    workCube = copyCube(cube)

    ok, _ = validate2x2Cube(workCube)
    if not ok:
        return {
            "moves": [],
            "events": [],
            "explored": 0,
            "seconds": round(time.perf_counter() - startTime, 6),
            "status": "invalid",
            "method": "dfs",
            "alreadySolved": False,
            "truncated": False,
        }

    if isSolved(workCube):
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": round(time.perf_counter() - startTime, 6),
            "status": "solved",
            "method": "dfs",
            "alreadySolved": True,
            "truncated": False,
        }

    tables = get2x2Tables()
    oriMove = tables["oriMove"]
    permMove = tables["permMove"]
    oriPrun = tables["oriPrun"]
    permPrun = tables["permPrun"]

    goalCube = build2x2GoalFromFixedCorner(workCube)
    startPerm, startOri = cube2x2ToCubies(workCube, goalCube)
    startO = encodeOri(startOri)
    startP = encodePerm(startPerm)

    # Precompute inverse moves and non-same-face follow-up move indices (0..8)
    inverses = [getInverseMove(m) for m in TWO_WAY_2X2_MOVES]
    moveFace = [m[0] for m in TWO_WAY_2X2_MOVES]
    nextIndices = {None: tuple(range(9))}
    for idx in range(9):
        f = moveFace[idx]
        nextIndices[idx] = tuple(j for j in range(9) if moveFace[j] != f)

    pathStack = Stack()
    events = []
    truncated = [False]
    explored = [1]
    stopReason = [None]
    depthStats = DepthStatsTracker()
    depthStats.recordGenerated(0, 1)
    sampleCounts = {}

    addDfs2x2Event(events, "push", None, 0, pathStack, milestone="start", maxEvents=maxEvents, truncatedRef=truncated)

    def search(oIdx, pIdx, depth, bound, lastMoveIdx):
        if stopReason[0] is not None:
            return False

        h = oriPrun[oIdx]
        hp = permPrun[pIdx]
        if hp > h:
            h = hp

        if depth + h > bound:
            depthStats.recordPruned(depth)
            pKey = ("prune", depth)
            if sampleCounts.get(pKey, 0) < 1 and depth > 0:
                sampleCounts[pKey] = 1
                topMove = None if pathStack.isEmpty() else pathStack.peek()
                addDfs2x2Event(events, "prune", topMove, depth, pathStack, milestone="prune", heuristic=h, bound=bound, maxEvents=maxEvents, truncatedRef=truncated)
            return False

        if oIdx == 0 and pIdx == 0:
            topMove = None if pathStack.isEmpty() else pathStack.peek()
            addDfs2x2Event(events, "solved", topMove, depth, pathStack, milestone="solved", maxEvents=maxEvents, truncatedRef=truncated)
            return True

        oRow = oriMove[oIdx]
        pRow = permMove[pIdx]

        for mIdx in nextIndices[lastMoveIdx]:
            if maxStates is not None and explored[0] >= maxStates:
                stopReason[0] = "state_limit"
                addDfs2x2Event(events, "limit", TWO_WAY_2X2_MOVES[mIdx], depth, pathStack, reason="state_limit", maxEvents=maxEvents, truncatedRef=truncated)
                return False

            if maxSeconds <= 0 or (explored[0] & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    stopReason[0] = "time_limit"
                    addDfs2x2Event(events, "limit", TWO_WAY_2X2_MOVES[mIdx], depth, pathStack, reason="time_limit", maxEvents=maxEvents, truncatedRef=truncated)
                    return False

            move = TWO_WAY_2X2_MOVES[mIdx]
            pathStack.push(move)
            explored[0] += 1
            depthStats.recordGenerated(depth + 1)
            dKey = ("push", depth + 1)
            cnt = sampleCounts.get(dKey, 0)
            if cnt < 2:
                sampleCounts[dKey] = cnt + 1
                addDfs2x2Event(events, "push", move, depth + 1, pathStack, milestone="new_depth" if cnt == 0 else "sample", bound=bound, maxEvents=maxEvents, truncatedRef=truncated)
            else:
                truncated[0] = True

            if search(oRow[mIdx], pRow[mIdx], depth + 1, bound, mIdx):
                return True

            lastMove = pathStack.pop()
            bKey = ("bt", depth)
            if sampleCounts.get(bKey, 0) < 1:
                sampleCounts[bKey] = 1
                addDfs2x2Event(events, "backtrack", lastMove, depth, pathStack, inverse=inverses[mIdx], milestone="backtrack", maxEvents=maxEvents, truncatedRef=truncated)
            else:
                truncated[0] = True

            if stopReason[0] is not None:
                return False

        return False

    initialBound = max(oriPrun[startO], permPrun[startP])
    found = False
    # God's number for 2x2 in HTM is 11
    for bound in range(initialBound, 12):
        if search(startO, startP, 0, bound, None):
            found = True
            break
        if stopReason[0] is not None:
            break

    wasTrunc = truncated[0] or len(events) > maxEvents
    events = capKeyEvents(events, maxSteps=maxEvents)
    elapsed = round(time.perf_counter() - startTime, 6)
    status = "solved" if found else (stopReason[0] or "depth_limit")

    return {
        "moves": pathStack.toList() if found else [],
        "events": events,
        "explored": explored[0],
        "seconds": elapsed,
        "status": status,
        "method": "dfs",
        "alreadySolved": False,
        "truncated": wasTrunc,
        "depthStats": depthStats.toList(),
    }


if __name__ == "__main__":
    from backend.scramble import scrambleCube

    # Warm up / build cache
    tables = get2x2Tables()
    assert len(tables["oriPrun"]) == 729
    assert len(tables["permPrun"]) == 5040
    assert all(d >= 0 for d in tables["oriPrun"])
    assert all(d >= 0 for d in tables["permPrun"])

    # Verify 20 random 20-move 2x2 scrambles
    for seed in range(20):
        cube, _ = scrambleCube(2, length=20, seed=seed)
        res = solveDfs2x2(cube)
        assert res["status"] == "solved", f"Failed seed {seed}: {res['status']}"
        check = copyCube(cube)
        for m in res["moves"]:
            applyMove(check, m)
        assert isSolved(check), f"Invalid solution for seed {seed}"

    print("2x2 IDA* DFS with BFS pruning tables OK")
