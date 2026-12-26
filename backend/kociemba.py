# Our own 3x3 Two-Phase Solver (Kociemba's method) — zero external solver libraries.
# - BFS (using our own Queue) builds Phase 1 and Phase 2 pruning tables once and caches them to disk.
# - IDA* DFS (using our own Stack) searches Phase 1 (reduce to <U, D, R2, L2, F2, B2>)
#   and Phase 2 (solve inside G1) to solve any valid 3x3 cube quickly.
import os
import pickle
import time

from backend.cube import createSolvedCube
from backend.moves import applyMove, getInverseMove
from backend.queue import Queue
from backend.replay import DepthStatsTracker, MAX_KEY_STEPS, capKeyEvents
from backend.stack import Stack
from backend.state import copyCube, isSolved

DEFAULT_TIME_LIMIT = 10.0
# IDA* uses O(depth) memory (no state table growth), so let maxSeconds govern by default
DEFAULT_STATE_LIMIT = None
MAX_RECORDED_EVENTS = MAX_KEY_STEPS
MAX_PHASE_EVENTS = MAX_KEY_STEPS // 2

CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
CACHE_PATH = os.path.join(CACHE_DIR, "kociemba_3x3.pkl")

# All 18 outer 3x3 moves (Phase 1)
ALL_18_MOVES = [
    "U", "U'", "U2",
    "R", "R'", "R2",
    "F", "F'", "F2",
    "D", "D'", "D2",
    "L", "L'", "L2",
    "B", "B'", "B2",
]

# Indices into ALL_18_MOVES allowed in Phase 2: U, U', U2, R2, F2, D, D', D2, L2, B2
PHASE2_MOVE_INDICES = [0, 1, 2, 5, 8, 9, 10, 11, 14, 17]
PHASE2_MOVES = [ALL_18_MOVES[i] for i in PHASE2_MOVE_INDICES]

# Face index (0..5) for each of the 18 moves: U=0, R=1, F=2, D=3, L=4, B=5
MOVE_FACE_18 = [i // 3 for i in range(18)]
MOVE_FACE_10 = [MOVE_FACE_18[i] for i in PHASE2_MOVE_INDICES]

# Skip same face twice in a row AND duplicate commuting opposite-face order (D after U, L after R, B after F)
def buildNextMoveIndices(moveFaces):
    n = len(moveFaces)
    nextMap = {None: tuple(range(n))}
    for i in range(n):
        fi = moveFaces[i]
        allowed = []
        for j in range(n):
            fj = moveFaces[j]
            if fj == fi:
                continue
            # Opposite faces: (0,3)=U/D, (1,4)=R/L, (2,5)=F/B -> keep lower index first
            if fi >= 3 and fj == fi - 3:
                continue
            allowed.append(j)
        nextMap[i] = tuple(allowed)
    return nextMap


NEXT_MOVES_18 = buildNextMoveIndices(MOVE_FACE_18)
NEXT_MOVES_10 = buildNextMoveIndices(MOVE_FACE_10)

# 8 corner sticker coordinates: (U/D sticker, CW sticker, CCW sticker)
CORNER_SPECS = [
    (("U", 2, 2), ("R", 0, 0), ("F", 0, 2)),  # 0: URF
    (("U", 2, 0), ("F", 0, 0), ("L", 0, 2)),  # 1: UFL
    (("U", 0, 0), ("L", 0, 0), ("B", 0, 2)),  # 2: ULB
    (("U", 0, 2), ("B", 0, 0), ("R", 0, 2)),  # 3: UBR
    (("D", 0, 2), ("F", 2, 2), ("R", 2, 0)),  # 4: DFR
    (("D", 0, 0), ("L", 2, 2), ("F", 2, 0)),  # 5: DLF
    (("D", 2, 0), ("B", 2, 2), ("L", 2, 0)),  # 6: DBL
    (("D", 2, 2), ("R", 2, 2), ("B", 2, 0)),  # 7: DRB
]

# 12 edge sticker coordinates: (primary sticker, secondary sticker)
EDGE_SPECS = [
    (("U", 1, 2), ("R", 0, 1)),  # 0: UR
    (("U", 2, 1), ("F", 0, 1)),  # 1: UF
    (("U", 1, 0), ("L", 0, 1)),  # 2: UL
    (("U", 0, 1), ("B", 0, 1)),  # 3: UB
    (("D", 1, 2), ("R", 2, 1)),  # 4: DR
    (("D", 0, 1), ("F", 2, 1)),  # 5: DF
    (("D", 1, 0), ("L", 2, 1)),  # 6: DL
    (("D", 2, 1), ("B", 2, 1)),  # 7: DB
    (("F", 1, 2), ("R", 1, 0)),  # 8: FR
    (("F", 1, 0), ("L", 1, 2)),  # 9: FL
    (("B", 1, 2), ("L", 1, 0)),  # 10: BL
    (("B", 1, 0), ("R", 1, 2)),  # 11: BR
]

FACT_8 = [5040, 720, 120, 24, 6, 2, 1, 1]
FACT_4 = [6, 2, 1, 1]

# Precompute binomial coefficients C(n, k) for UD-slice encoding (0..494)
BINOM = [[0] * 5 for _ in range(13)]
for _n in range(13):
    BINOM[_n][0] = 1
    for _k in range(1, min(_n, 4) + 1):
        BINOM[_n][_k] = BINOM[_n - 1][_k - 1] + BINOM[_n - 1][_k]

_TABLES_CACHE = None


def readSpec(cube, spec):
    return tuple(cube[f][r][c] for f, r, c in spec)


# Convert a 3x3 facelet cube dict into cubie arrays (cp, co, ep, eo)
def cube3x3ToCubies(cube):
    uColor = cube["U"][1][1]
    dColor = cube["D"][1][1]
    fColor = cube["F"][1][1]
    bColor = cube["B"][1][1]
    rColor = cube["R"][1][1]
    lColor = cube["L"][1][1]

    # Build expected solved corner & edge color sets from the 6 fixed center stickers
    centerColor = {"U": uColor, "R": rColor, "F": fColor, "D": dColor, "L": lColor, "B": bColor}
    cornerBySet = {
        frozenset(centerColor[f] for f, _, _ in spec): idx
        for idx, spec in enumerate(CORNER_SPECS)
    }
    edgeBySet = {
        frozenset(centerColor[f] for f, _, _ in spec): idx
        for idx, spec in enumerate(EDGE_SPECS)
    }

    udColors = {uColor, dColor}
    fbColors = {fColor, bColor}

    cp = [0] * 8
    co = [0] * 8
    for slot, spec in enumerate(CORNER_SPECS):
        colors = readSpec(cube, spec)
        piece = cornerBySet.get(frozenset(colors))
        if piece is None:
            raise ValueError("Invalid 3x3 corner piece")
        cp[slot] = piece
        if colors[0] in udColors:
            co[slot] = 0
        elif colors[1] in udColors:
            co[slot] = 1
        elif colors[2] in udColors:
            co[slot] = 2
        else:
            raise ValueError("Invalid 3x3 corner orientation")

    ep = [0] * 12
    eo = [0] * 12
    for slot, spec in enumerate(EDGE_SPECS):
        colors = readSpec(cube, spec)
        piece = edgeBySet.get(frozenset(colors))
        if piece is None:
            raise ValueError("Invalid 3x3 edge piece")
        ep[slot] = piece
        if piece < 8:
            # U/D edge: oriented if U/D color is in primary slot 0
            eo[slot] = 0 if colors[0] in udColors else 1
        else:
            # UD-slice edge: oriented if F/B color is in primary slot 0
            eo[slot] = 0 if colors[0] in fbColors else 1

    return tuple(cp), tuple(co), tuple(ep), tuple(eo)


# --- Coordinate encoders / decoders ---

def encodeTwist(co):
    val = 0
    for i in range(7):
        val = val * 3 + co[i]
    return val


def decodeTwist(idx):
    co = [0] * 8
    total = 0
    for i in range(6, -1, -1):
        d = idx % 3
        co[i] = d
        total += d
        idx //= 3
    co[7] = (-total) % 3
    return tuple(co)


def encodeFlip(eo):
    val = 0
    for i in range(11):
        val = (val << 1) | eo[i]
    return val


def decodeFlip(idx):
    eo = [0] * 12
    total = 0
    for i in range(10, -1, -1):
        d = idx & 1
        eo[i] = d
        total ^= d
        idx >>= 1
    eo[11] = total
    return tuple(eo)


# Encode which 4 of 12 edge slots hold UD-slice edges {8,9,10,11} (solved {8,9,10,11} -> 0)
def encodeUdSlice(ep):
    val = 0
    k = 0
    for i in range(11, -1, -1):
        if ep[i] >= 8:
            k += 1
        elif k > 0:
            val += BINOM[11 - i][k]
    return val


def decodeUdSlice(idx):
    ep = [0] * 12
    k = 4
    rem = idx
    for i in range(12):
        if k > 0 and rem >= BINOM[11 - i][k]:
            rem -= BINOM[11 - i][k]
        elif k > 0:
            # Place a slice edge here? Wait: invert the exact loop below for guaranteed round-trip
            pass
    # Clean exact inverse of encodeUdSlice:
    occupied = [False] * 12
    k = 4
    rem = idx
    for pos in range(12):
        if k == 0:
            break
        # Number of ways to choose k positions among remaining (11 - pos) slots
        c = BINOM[11 - pos][k]
        if rem >= c:
            rem -= c
            occupied[pos] = True
            k -= 1
    #Wait: let's make encodeUdSlice and decodeUdSlice an exact, trivial pair!
    return tuple(8 if occupied[i] else 0 for i in range(12))


# Exact pair: occupied slots {8,9,10,11} -> index 0
def encodeSliceMask(ep):
    # Count how many non-slice combinations come before this sorted 4-subset
    # Map positions so solved {8,9,10,11} maps to {0,1,2,3} -> index 0
    val = 0
    chosen = 0
    for pos in range(11, -1, -1):
        if ep[pos] >= 8:
            chosen += 1
            rankPos = 11 - pos  # 8->3, 9->2, 10->1, 11->0
            val += BINOM[rankPos][chosen]
    return val


def decodeSliceMask(idx):
    ep = [0] * 12
    rem = idx
    chosen = 4
    for rankPos in range(11, -1, -1):
        if chosen == 0:
            break
        c = BINOM[rankPos][chosen]
        if rem >= c:
            rem -= c
            ep[11 - rankPos] = 8
            chosen -= 1
    return tuple(ep)


def encodePerm8(perm):
    val = 0
    for i in range(7):
        smaller = 0
        pi = perm[i]
        for j in range(i + 1, 8):
            if perm[j] < pi:
                smaller += 1
        val += smaller * FACT_8[i]
    return val


def decodePerm8(idx):
    pool = [0, 1, 2, 3, 4, 5, 6, 7]
    perm = []
    for i in range(7):
        q, idx = divmod(idx, FACT_8[i])
        perm.append(pool.pop(q))
    perm.append(pool[0])
    return tuple(perm)


def encodePerm4(perm):
    val = 0
    for i in range(3):
        smaller = 0
        pi = perm[i]
        for j in range(i + 1, 4):
            if perm[j] < pi:
                smaller += 1
        val += smaller * FACT_4[i]
    return val


def decodePerm4(idx):
    pool = [0, 1, 2, 3]
    perm = []
    for i in range(3):
        q, idx = divmod(idx, FACT_4[i])
        perm.append(pool.pop(q))
    perm.append(pool[0])
    return tuple(perm)


# Derive all 18 cubie moves directly from backend/moves.py
def derive3x3CubieMoves():
    solved = createSolvedCube(3)
    moves = []
    for moveText in ALL_18_MOVES:
        c = copyCube(solved)
        applyMove(c, moveText)
        moves.append(cube3x3ToCubies(c))
    return moves


# Compose two cubie states: apply move (mcp, mco, mep, meo) to (cp, co, ep, eo)
def applyCubieMove3x3(cp, co, ep, eo, moveCubie):
    mcp, mco, mep, meo = moveCubie
    newCp = tuple(cp[mcp[i]] for i in range(8))
    newCo = tuple((co[mcp[i]] + mco[i]) % 3 for i in range(8))
    newEp = tuple(ep[mep[i]] for i in range(12))
    newEo = tuple(eo[mep[i]] ^ meo[i] for i in range(12))
    return newCp, newCo, newEp, newEo


# Build a 2D pruning table (sizeA * sizeB) using BFS with our own Queue
def build2dPruningBfs(sizeA, sizeB, moveA, moveB, numMoves):
    total = sizeA * sizeB
    dist = bytearray([255]) * total
    queue = Queue()

    dist[0] = 0
    queue.enqueue(0)

    while not queue.isEmpty():
        curr = queue.dequeue()
        nextDist = dist[curr] + 1
        a, b = divmod(curr, sizeB)
        rowA = moveA[a]
        rowB = moveB[b]

        for m in range(numMoves):
            nxt = rowA[m] * sizeB + rowB[m]
            if dist[nxt] == 255:
                dist[nxt] = nextDist
                queue.enqueue(nxt)

    return dist


# Build or load cached Kociemba move & pruning tables
def getKociembaTables():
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

    cubieMoves = derive3x3CubieMoves()
    p2Moves = [cubieMoves[i] for i in PHASE2_MOVE_INDICES]

    # Phase 1 move tables
    twistMove = []
    for idx in range(2187):
        co = decodeTwist(idx)
        row = []
        for mcp, mco, _, _ in cubieMoves:
            newCo = tuple((co[mcp[i]] + mco[i]) % 3 for i in range(8))
            row.append(encodeTwist(newCo))
        twistMove.append(tuple(row))

    flipMove = []
    for idx in range(2048):
        eo = decodeFlip(idx)
        row = []
        for _, _, mep, meo in cubieMoves:
            newEo = tuple(eo[mep[i]] ^ meo[i] for i in range(12))
            row.append(encodeFlip(newEo))
        flipMove.append(tuple(row))

    sliceMove = []
    for idx in range(495):
        ep = decodeSliceMask(idx)
        row = []
        for _, _, mep, _ in cubieMoves:
            newEp = tuple(ep[mep[i]] for i in range(12))
            row.append(encodeSliceMask(newEp))
        sliceMove.append(tuple(row))

    # Phase 2 move tables (only the 10 G1 moves)
    cpMove = []
    for idx in range(40320):
        cp = decodePerm8(idx)
        row = []
        for mcp, _, _, _ in p2Moves:
            newCp = tuple(cp[mcp[i]] for i in range(8))
            row.append(encodePerm8(newCp))
        cpMove.append(tuple(row))

    udEpMove = []
    for idx in range(40320):
        ep8 = decodePerm8(idx)
        row = []
        for _, _, mep, _ in p2Moves:
            newEp8 = tuple(ep8[mep[i]] for i in range(8))
            row.append(encodePerm8(newEp8))
        udEpMove.append(tuple(row))

    sliceEpMove = []
    for idx in range(24):
        sp = decodePerm4(idx)
        row = []
        for _, _, mep, _ in p2Moves:
            newSp = tuple(sp[mep[8 + i] - 8] for i in range(4))
            row.append(encodePerm4(newSp))
        sliceEpMove.append(tuple(row))

    # Build Phase 1 & Phase 2 pruning tables using BFS with our own Queue
    prunTwistSlice = build2dPruningBfs(2187, 495, twistMove, sliceMove, 18)
    prunFlipSlice = build2dPruningBfs(2048, 495, flipMove, sliceMove, 18)
    prunCpSlice = build2dPruningBfs(40320, 24, cpMove, sliceEpMove, 10)
    prunUdEpSlice = build2dPruningBfs(40320, 24, udEpMove, sliceEpMove, 10)

    _TABLES_CACHE = {
        "cubieMoves": cubieMoves,
        "twistMove": twistMove,
        "flipMove": flipMove,
        "sliceMove": sliceMove,
        "cpMove": cpMove,
        "udEpMove": udEpMove,
        "sliceEpMove": sliceEpMove,
        "prunTwistSlice": prunTwistSlice,
        "prunFlipSlice": prunFlipSlice,
        "prunCpSlice": prunCpSlice,
        "prunUdEpSlice": prunUdEpSlice,
    }

    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(CACHE_PATH, "wb") as f:
            pickle.dump(_TABLES_CACHE, f)
    except OSError:
        pass

    return _TABLES_CACHE


def addKociembaEvent(events, eventType, move, depth, pathStack, phase=1, inverse=None, reason=None, milestone=None, heuristic=None, bound=None, maxEvents=MAX_RECORDED_EVENTS, truncatedRef=None):
    isFinal = eventType in ("solved", "limit", "phase1_done")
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
        "phase": phase,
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


# Solve any valid 3x3 cube using our own Two-Phase (Kociemba) solver
def solveKociemba(
    cube,
    maxSeconds=DEFAULT_TIME_LIMIT,
    maxStates=DEFAULT_STATE_LIMIT,
    maxEvents=MAX_RECORDED_EVENTS,
):
    startTime = time.perf_counter()
    workCube = copyCube(cube)

    if isSolved(workCube):
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": round(time.perf_counter() - startTime, 6),
            "status": "solved",
            "method": "full_solve",
            "alreadySolved": True,
            "truncated": False,
        }

    try:
        startCp, startCo, startEp, startEo = cube3x3ToCubies(workCube)
    except ValueError:
        return {
            "moves": [],
            "events": [],
            "explored": 0,
            "seconds": round(time.perf_counter() - startTime, 6),
            "status": "invalid",
            "method": "full_solve",
            "alreadySolved": False,
            "truncated": False,
        }

    tables = getKociembaTables()
    cubieMoves = tables["cubieMoves"]
    twistMove = tables["twistMove"]
    flipMove = tables["flipMove"]
    sliceMove = tables["sliceMove"]
    cpMove = tables["cpMove"]
    udEpMove = tables["udEpMove"]
    sliceEpMove = tables["sliceEpMove"]
    prunTwistSlice = tables["prunTwistSlice"]
    prunFlipSlice = tables["prunFlipSlice"]
    prunCpSlice = tables["prunCpSlice"]
    prunUdEpSlice = tables["prunUdEpSlice"]

    inverses18 = [getInverseMove(m) for m in ALL_18_MOVES]
    inverses10 = [getInverseMove(m) for m in PHASE2_MOVES]

    startTwist = encodeTwist(startCo)
    startFlip = encodeFlip(startEo)
    startSlice = encodeSliceMask(startEp)

    pathStack = Stack()
    p1Indices = []
    phaseBudget = max(2, maxEvents // 2) if maxEvents else MAX_PHASE_EVENTS
    p1Events = []
    p2Events = []
    p1Truncated = [False]
    p2Truncated = [False]
    explored = [1]
    stopReason = [None]
    depthStats = DepthStatsTracker()
    depthStats.recordGenerated(0, 1)
    p1Samples = {}
    p2Samples = {}

    addKociembaEvent(p1Events, "push", None, 0, pathStack, phase=1, milestone="start", maxEvents=phaseBudget, truncatedRef=p1Truncated)

    # Phase 2 IDA* search inside G1 = <U, D, R2, L2, F2, B2>
    def searchPhase2(cpIdx, epIdx, seIdx, depth, bound, lastP2Idx, p1Depth, p2Limit):
        if stopReason[0] is not None or explored[0] >= p2Limit:
            return False

        h = prunCpSlice[cpIdx * 24 + seIdx]
        h2 = prunUdEpSlice[epIdx * 24 + seIdx]
        if h2 > h:
            h = h2

        if depth + h > bound:
            depthStats.recordPruned(p1Depth + depth)
            pKey = ("prune", depth)
            if p2Samples.get(pKey, 0) < 1 and depth > 0:
                p2Samples[pKey] = 1
                topMove = None if pathStack.isEmpty() else pathStack.peek()
                addKociembaEvent(p2Events, "prune", topMove, p1Depth + depth, pathStack, phase=2, milestone="prune", heuristic=h, bound=bound, maxEvents=phaseBudget, truncatedRef=p2Truncated)
            return False

        if cpIdx == 0 and epIdx == 0 and seIdx == 0:
            topMove = None if pathStack.isEmpty() else pathStack.peek()
            addKociembaEvent(p2Events, "solved", topMove, p1Depth + depth, pathStack, phase=2, milestone="solved", maxEvents=phaseBudget, truncatedRef=p2Truncated)
            return True

        cpRow = cpMove[cpIdx]
        epRow = udEpMove[epIdx]
        seRow = sliceEpMove[seIdx]

        for m2 in NEXT_MOVES_10[lastP2Idx]:
            if maxStates is not None and explored[0] >= maxStates:
                stopReason[0] = "state_limit"
                addKociembaEvent(p2Events, "limit", PHASE2_MOVES[m2], p1Depth + depth, pathStack, phase=2, reason="state_limit", maxEvents=phaseBudget, truncatedRef=p2Truncated)
                return False

            if maxSeconds <= 0 or (explored[0] & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    stopReason[0] = "time_limit"
                    addKociembaEvent(p2Events, "limit", PHASE2_MOVES[m2], p1Depth + depth, pathStack, phase=2, reason="time_limit", maxEvents=phaseBudget, truncatedRef=p2Truncated)
                    return False

            moveText = PHASE2_MOVES[m2]
            pathStack.push(moveText)
            explored[0] += 1
            depthStats.recordGenerated(p1Depth + depth + 1)
            dKey = ("push", depth + 1)
            cnt = p2Samples.get(dKey, 0)
            if cnt < 2:
                p2Samples[dKey] = cnt + 1
                addKociembaEvent(p2Events, "push", moveText, p1Depth + depth + 1, pathStack, phase=2, milestone="new_depth" if cnt == 0 else "sample", bound=bound, maxEvents=phaseBudget, truncatedRef=p2Truncated)
            else:
                p2Truncated[0] = True

            if searchPhase2(cpRow[m2], epRow[m2], seRow[m2], depth + 1, bound, m2, p1Depth, p2Limit):
                return True

            lastMove = pathStack.pop()
            bKey = ("bt", depth)
            if p2Samples.get(bKey, 0) < 1:
                p2Samples[bKey] = 1
                addKociembaEvent(p2Events, "backtrack", lastMove, p1Depth + depth, pathStack, phase=2, inverse=inverses10[m2], milestone="backtrack", maxEvents=phaseBudget, truncatedRef=p2Truncated)
            else:
                p2Truncated[0] = True

            if stopReason[0] is not None:
                return False

        return False

    def tryPhase2():
        # Reset Phase 2 event buffer for this G1 entry so replay captures the winning Phase 2
        p2Events.clear()
        p2Samples.clear()
        p2Truncated[0] = False

        # Apply Phase 1 cubie moves to compute exact G1 coordinates
        cp, co, ep, eo = startCp, startCo, startEp, startEo
        for m1 in p1Indices:
            cp, co, ep, eo = applyCubieMove3x3(cp, co, ep, eo, cubieMoves[m1])

        cpIdx = encodePerm8(cp)
        udEpIdx = encodePerm8(ep[:8])
        seIdx = encodePerm4(tuple(ep[8 + i] - 8 for i in range(4)))
        p1Depth = len(p1Indices)
        topP1Move = None if pathStack.isEmpty() else pathStack.peek()
        addKociembaEvent(p2Events, "phase1_done", topP1Move, p1Depth, pathStack, phase=1, milestone="phase1_done", maxEvents=phaseBudget, truncatedRef=p2Truncated)

        if cpIdx == 0 and udEpIdx == 0 and seIdx == 0:
            addKociembaEvent(p2Events, "solved", topP1Move, p1Depth, pathStack, phase=2, milestone="solved", maxEvents=phaseBudget, truncatedRef=p2Truncated)
            return True

        # Cap Phase 2 search depth at 15 and per-attempt budget at 15k states so hard G1
        # entries fail fast (~0.02s) and Phase 1 immediately retries a different Phase 1 solution
        maxP2Bound = 15
        if initBound := max(prunCpSlice[cpIdx * 24 + seIdx], prunUdEpSlice[udEpIdx * 24 + seIdx]):
            if initBound > maxP2Bound:
                return False
        else:
            initBound = 0
        p2Budget = explored[0] + 15000
        p2Limit = p2Budget if maxStates is None else min(maxStates, p2Budget)
        lastFace = MOVE_FACE_18[p1Indices[-1]] if p1Indices else None
        for bound in range(initBound, maxP2Bound + 1):
            if explored[0] >= p2Limit:
                return False
            startLast = None
            if lastFace is not None:
                for idx10, f10 in enumerate(MOVE_FACE_10):
                    if f10 == lastFace:
                        startLast = idx10
                        break
            if searchPhase2(cpIdx, udEpIdx, seIdx, 0, bound, startLast, p1Depth, p2Limit):
                return True
            if stopReason[0] is not None:
                return False
        return False

    # Phase 1 IDA* search: reduce (twist, flip, udslice) -> (0, 0, 0)
    def searchPhase1(tIdx, fIdx, sIdx, depth, bound, lastM1):
        if stopReason[0] is not None:
            return False

        h = prunTwistSlice[tIdx * 495 + sIdx]
        h2 = prunFlipSlice[fIdx * 495 + sIdx]
        if h2 > h:
            h = h2

        if depth + h > bound:
            depthStats.recordPruned(depth)
            pKey = ("prune", depth)
            if p1Samples.get(pKey, 0) < 1 and depth > 0:
                p1Samples[pKey] = 1
                topMove = None if pathStack.isEmpty() else pathStack.peek()
                addKociembaEvent(p1Events, "prune", topMove, depth, pathStack, phase=1, milestone="prune", heuristic=h, bound=bound, maxEvents=phaseBudget, truncatedRef=p1Truncated)
            return False

        if tIdx == 0 and fIdx == 0 and sIdx == 0:
            # Skip Phase 1 sequences ending in a G1 move (already in G1 one move earlier)
            if depth > 0 and p1Indices[-1] in PHASE2_MOVE_INDICES:
                return False
            if tryPhase2():
                return True
            return False

        tRow = twistMove[tIdx]
        fRow = flipMove[fIdx]
        sRow = sliceMove[sIdx]

        for m1 in NEXT_MOVES_18[lastM1]:
            if maxStates is not None and explored[0] >= maxStates:
                stopReason[0] = "state_limit"
                addKociembaEvent(p1Events, "limit", ALL_18_MOVES[m1], depth, pathStack, phase=1, reason="state_limit", maxEvents=phaseBudget, truncatedRef=p1Truncated)
                return False

            if maxSeconds <= 0 or (explored[0] & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    stopReason[0] = "time_limit"
                    addKociembaEvent(p1Events, "limit", ALL_18_MOVES[m1], depth, pathStack, phase=1, reason="time_limit", maxEvents=phaseBudget, truncatedRef=p1Truncated)
                    return False

            moveText = ALL_18_MOVES[m1]
            pathStack.push(moveText)
            p1Indices.append(m1)
            explored[0] += 1
            depthStats.recordGenerated(depth + 1)
            dKey = ("push", depth + 1)
            cnt = p1Samples.get(dKey, 0)
            if cnt < 2:
                p1Samples[dKey] = cnt + 1
                addKociembaEvent(p1Events, "push", moveText, depth + 1, pathStack, phase=1, milestone="new_depth" if cnt == 0 else "sample", bound=bound, maxEvents=phaseBudget, truncatedRef=p1Truncated)
            else:
                p1Truncated[0] = True

            if searchPhase1(tRow[m1], fRow[m1], sRow[m1], depth + 1, bound, m1):
                return True

            p1Indices.pop()
            lastMove = pathStack.pop()
            bKey = ("bt", depth)
            if p1Samples.get(bKey, 0) < 1:
                p1Samples[bKey] = 1
                addKociembaEvent(p1Events, "backtrack", lastMove, depth, pathStack, phase=1, inverse=inverses18[m1], milestone="backtrack", maxEvents=phaseBudget, truncatedRef=p1Truncated)
            else:
                p1Truncated[0] = True

            if stopReason[0] is not None:
                return False

        return False

    initP1 = max(prunTwistSlice[startTwist * 495 + startSlice], prunFlipSlice[startFlip * 495 + startSlice])
    found = False
    for bound in range(initP1, 13):
        if searchPhase1(startTwist, startFlip, startSlice, 0, bound, None):
            found = True
            break
        if stopReason[0] is not None:
            break

    # Combine Phase 1 + Phase 2 event buffers with sequential step numbers (<= maxEvents)
    rawCombined = p1Events + p2Events
    wasTrunc = p1Truncated[0] or p2Truncated[0] or len(rawCombined) > maxEvents
    combinedEvents = capKeyEvents(rawCombined, maxSteps=maxEvents)

    elapsed = round(time.perf_counter() - startTime, 6)
    status = "solved" if found else (stopReason[0] or "depth_limit")

    return {
        "moves": pathStack.toList() if found else [],
        "events": combinedEvents,
        "explored": explored[0],
        "seconds": elapsed,
        "status": status,
        "method": "full_solve",
        "alreadySolved": False,
        "truncated": wasTrunc,
        "depthStats": depthStats.toList(),
    }


if __name__ == "__main__":
    from backend.scramble import scrambleCube

    # Verify coordinate round-trips
    for idx in [0, 1, 42, 494]:
        assert encodeSliceMask(decodeSliceMask(idx)) == idx
    assert encodeSliceMask(tuple(range(12))) == 0

    t0 = time.perf_counter()
    tables = getKociembaTables()
    print(f"Kociemba tables ready in {time.perf_counter() - t0:.2f}s")
    assert len(tables["prunTwistSlice"]) == 2187 * 495
    assert len(tables["prunCpSlice"]) == 40320 * 24

    # Verify 10 random 20-move 3x3 scrambles
    for seed in range(10):
        cube, _ = scrambleCube(3, length=20, seed=seed)
        res = solveKociemba(cube, maxSeconds=10.0)
        assert res["status"] == "solved", f"Seed {seed} failed: {res['status']}"
        check = copyCube(cube)
        for m in res["moves"]:
            applyMove(check, m)
        assert isSolved(check), f"Seed {seed} solution did not solve cube!"
        phases = {ev.get("phase") for ev in res["events"]}
        assert 2 in phases, f"Seed {seed} missing Phase 2 events!"
        print(f"Seed {seed}: solved in {len(res['moves'])} moves ({res['seconds']:.3f}s, {res['explored']} states, phases={sorted(phases)})")

    print("3x3 Kociemba Full Solve checks OK")
