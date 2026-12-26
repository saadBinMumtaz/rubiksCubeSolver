# 3x3 Iterative-Deepening DFS (IDA*) with BFS-built pruning tables.
# Uses our own Queue (to build pruning tables via BFS) and Stack (for DFS path tracking).
# No external solver libraries.
import os
import pickle
import time

from backend.cube import createSolvedCube
from backend.kociemba import (
    ALL_18_MOVES,
    NEXT_MOVES_18,
    cube3x3ToCubies,
    encodeFlip,
    encodeSliceMask,
    encodeTwist,
    getKociembaTables,
)
from backend.moves import applyMove, getInverseMove
from backend.queue import Queue
from backend.replay import DepthStatsTracker, MAX_KEY_STEPS, capKeyEvents
from backend.stack import Stack
from backend.state import copyCube, isSolved

DEFAULT_TIME_LIMIT = 10.0
DEFAULT_MAX_DEPTH = 8
MAX_RECORDED_EVENTS = MAX_KEY_STEPS

CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
CACHE_PATH = os.path.join(CACHE_DIR, "dfs_3x3.pkl")

_DFS3_TABLES = None


# Encode 3 tracked pieces (out of N slots, each with oriBase orientations) into one integer
def encodeTracked3(positions, oris, numSlots, oriBase):
    p0, p1, p2 = positions
    # Lehmer-like ranking for ordered triple of distinct slots in 0..numSlots-1
    r0 = p0
    r1 = p1 - (1 if p1 > p0 else 0)
    r2 = p2 - (1 if p2 > p0 else 0) - (1 if p2 > p1 else 0)
    permIdx = (r0 * (numSlots - 1) + r1) * (numSlots - 2) + r2
    oriIdx = (oris[0] * oriBase + oris[1]) * oriBase + oris[2]
    return permIdx * (oriBase ** 3) + oriIdx


def decodeTracked3(idx, numSlots, oriBase):
    oriSpace = oriBase ** 3
    oriIdx = idx % oriSpace
    permIdx = idx // oriSpace

    o2 = oriIdx % oriBase
    oriIdx //= oriBase
    o1 = oriIdx % oriBase
    o0 = oriIdx // oriBase

    n2 = numSlots - 2
    n1 = numSlots - 1
    r2 = permIdx % n2
    permIdx //= n2
    r1 = permIdx % n1
    r0 = permIdx // n1

    avail = list(range(numSlots))
    p0 = avail.pop(r0)
    p1 = avail.pop(r1)
    p2 = avail.pop(r2)
    return (p0, p1, p2), (o0, o1, o2)


# Build move table and BFS pruning table for tracking 3 corners or 3 edges
def buildTracked3Tables(cubieMoves, isCorner, targetPieces):
    numSlots = 8 if isCorner else 12
    oriBase = 3 if isCorner else 2
    totalStates = numSlots * (numSlots - 1) * (numSlots - 2) * (oriBase ** 3)

    # Precompute inverse slot lookup for each of the 18 moves:
    # In kociemba's composeCubies: newP[slot] = p[mp[slot]], newO[slot] = (o[mp[slot]] + mo[slot]) % oriBase
    # So a piece currently at oldSlot moves to newSlot where mp[newSlot] == oldSlot, with delta ori mo[newSlot].
    slotMap = []
    for mcp, mco, mep, meo in cubieMoves:
        mp = mcp if isCorner else mep
        mo = mco if isCorner else meo
        destOf = [0] * numSlots
        deltaOf = [0] * numSlots
        for newSlot in range(numSlots):
            oldSlot = mp[newSlot]
            destOf[oldSlot] = newSlot
            deltaOf[oldSlot] = mo[newSlot]
        slotMap.append((tuple(destOf), tuple(deltaOf)))

    moveTable = [None] * totalStates
    for idx in range(totalStates):
        (p0, p1, p2), (o0, o1, o2) = decodeTracked3(idx, numSlots, oriBase)
        row = []
        for destOf, deltaOf in slotMap:
            np0, np1, np2 = destOf[p0], destOf[p1], destOf[p2]
            no0 = (o0 + deltaOf[p0]) % oriBase
            no1 = (o1 + deltaOf[p1]) % oriBase
            no2 = (o2 + deltaOf[p2]) % oriBase
            row.append(encodeTracked3((np0, np1, np2), (no0, no1, no2), numSlots, oriBase))
        moveTable[idx] = tuple(row)

    # BFS using our own Queue from solved positions of targetPieces
    solvedIdx = encodeTracked3(targetPieces, (0, 0, 0), numSlots, oriBase)
    dist = bytearray([255]) * totalStates
    dist[solvedIdx] = 0
    q = Queue()
    q.enqueue(solvedIdx)

    while not q.isEmpty():
        cur = q.dequeue()
        nextDist = dist[cur] + 1
        for nxt in moveTable[cur]:
            if dist[nxt] == 255:
                dist[nxt] = nextDist
                q.enqueue(nxt)

    return moveTable, dist


def extractTracked3FromCubies(perm, ori, targetPieces, numSlots, oriBase):
    # Find current slot and orientation of each piece in targetPieces
    pos = [0, 0, 0]
    ors = [0, 0, 0]
    for slot in range(numSlots):
        piece = perm[slot]
        if piece == targetPieces[0]:
            pos[0] = slot
            ors[0] = ori[slot]
        elif piece == targetPieces[1]:
            pos[1] = slot
            ors[1] = ori[slot]
        elif piece == targetPieces[2]:
            pos[2] = slot
            ors[2] = ori[slot]
    return encodeTracked3(tuple(pos), tuple(ors), numSlots, oriBase)


def getDfs3Tables():
    global _DFS3_TABLES
    if _DFS3_TABLES is not None:
        return _DFS3_TABLES

    if os.path.exists(CACHE_PATH):
        try:
            with open(CACHE_PATH, "rb") as f:
                _DFS3_TABLES = pickle.load(f)
            return _DFS3_TABLES
        except Exception:
            pass

    kTables = getKociembaTables()
    cubieMoves = kTables["cubieMoves"]

    cUMove, cUPrun = buildTracked3Tables(cubieMoves, True, (0, 1, 2))
    cDMove, cDPrun = buildTracked3Tables(cubieMoves, True, (4, 5, 6))
    eUMove, eUPrun = buildTracked3Tables(cubieMoves, False, (0, 1, 2))
    eDMove, eDPrun = buildTracked3Tables(cubieMoves, False, (4, 5, 6))

    _DFS3_TABLES = {
        "cUMove": cUMove,
        "cUPrun": cUPrun,
        "cDMove": cDMove,
        "cDPrun": cDPrun,
        "eUMove": eUMove,
        "eUPrun": eUPrun,
        "eDMove": eDMove,
        "eDPrun": eDPrun,
    }

    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(CACHE_PATH, "wb") as f:
            pickle.dump(_DFS3_TABLES, f)
    except OSError:
        pass

    return _DFS3_TABLES


def addDfs3Event(events, eventType, move, depth, pathStack, inverse=None, reason=None, milestone=None, heuristic=None, bound=None, maxEvents=MAX_RECORDED_EVENTS, truncatedRef=None):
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


# Solve a 3x3 cube up to maxDepth moves using IDA* with BFS-built pruning tables
def solveDfs3x3(
    cube,
    maxDepth=DEFAULT_MAX_DEPTH,
    maxSeconds=DEFAULT_TIME_LIMIT,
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
            "method": "dfs",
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
            "method": "dfs",
            "truncated": False,
        }

    kTables = getKociembaTables()
    dTables = getDfs3Tables()

    twistMove = kTables["twistMove"]
    flipMove = kTables["flipMove"]
    sliceMove = kTables["sliceMove"]
    prunTwistSlice = kTables["prunTwistSlice"]
    prunFlipSlice = kTables["prunFlipSlice"]
    cubieMoves = kTables["cubieMoves"]

    cUMove, cUPrun = dTables["cUMove"], dTables["cUPrun"]
    cDMove, cDPrun = dTables["cDMove"], dTables["cDPrun"]
    eUMove, eUPrun = dTables["eUMove"], dTables["eUPrun"]
    eDMove, eDPrun = dTables["eDMove"], dTables["eDPrun"]

    startTwist = encodeTwist(startCo)
    startFlip = encodeFlip(startEo)
    startSlice = encodeSliceMask(startEp)
    startCU = extractTracked3FromCubies(startCp, startCo, (0, 1, 2), 8, 3)
    startCD = extractTracked3FromCubies(startCp, startCo, (4, 5, 6), 8, 3)
    startEU = extractTracked3FromCubies(startEp, startEo, (0, 1, 2), 12, 2)
    startED = extractTracked3FromCubies(startEp, startEo, (4, 5, 6), 12, 2)

    solvedCU = encodeTracked3((0, 1, 2), (0, 0, 0), 8, 3)
    solvedCD = encodeTracked3((4, 5, 6), (0, 0, 0), 8, 3)
    solvedEU = encodeTracked3((0, 1, 2), (0, 0, 0), 12, 2)
    solvedED = encodeTracked3((4, 5, 6), (0, 0, 0), 12, 2)

    # Full cubie check only when all 7 coordinates are at their solved values (extremely rare!)
    def isFullSolved(moveIdxList):
        cp, co, ep, eo = startCp, startCo, startEp, startEo
        for mi in moveIdxList:
            mcp, mco, mep, meo = cubieMoves[mi]
            cp = tuple(cp[mcp[i]] for i in range(8))
            co = tuple((co[mcp[i]] + mco[i]) % 3 for i in range(8))
            ep = tuple(ep[mep[i]] for i in range(12))
            eo = tuple((eo[mep[i]] + meo[i]) % 2 for i in range(12))
        return cp == (0, 1, 2, 3, 4, 5, 6, 7) and co == (0,) * 8 and ep == tuple(range(12)) and eo == (0,) * 12

    events = []
    truncated = [False]
    pathStack = Stack()
    moveIdxStack = []
    explored = [1]
    stopReason = [None]
    foundMoves = [None]
    deadline = startTime + maxSeconds
    depthStats = DepthStatsTracker()
    depthStats.recordGenerated(0, 1)
    sampleCounts = {}

    addDfs3Event(events, "push", None, 0, pathStack, milestone="start", maxEvents=maxEvents, truncatedRef=truncated)

    def hVal(tw, fl, sl, cu, cd, eu, ed):
        h = prunTwistSlice[tw * 495 + sl]
        h2 = prunFlipSlice[fl * 495 + sl]
        if h2 > h:
            h = h2
        h3 = cUPrun[cu]
        if h3 > h:
            h = h3
        h4 = cDPrun[cd]
        if h4 > h:
            h = h4
        h5 = eUPrun[eu]
        if h5 > h:
            h = h5
        h6 = eDPrun[ed]
        if h6 > h:
            h = h6
        return h

    def search(tw, fl, sl, cu, cd, eu, ed, depth, bound, lastMoveIdx):
        if explored[0] % 4096 == 0 and time.perf_counter() >= deadline:
            stopReason[0] = "time_limit"
            return False

        rem = bound - depth
        if rem == 0:
            if tw == 0 and fl == 0 and sl == 0 and cu == solvedCU and cd == solvedCD and eu == solvedEU and ed == solvedED:
                if isFullSolved(moveIdxStack):
                    foundMoves[0] = pathStack.toList()
                    topMove = None if pathStack.isEmpty() else pathStack.peek()
                    addDfs3Event(events, "solved", topMove, depth, pathStack, milestone="solved", maxEvents=maxEvents, truncatedRef=truncated)
                    return True
            return False

        for mi in NEXT_MOVES_18[lastMoveIdx]:
            ntw = twistMove[tw][mi]
            nfl = flipMove[fl][mi]
            nsl = sliceMove[sl][mi]
            ncu = cUMove[cu][mi]
            ncd = cDMove[cd][mi]
            neu = eUMove[eu][mi]
            ned = eDMove[ed][mi]

            explored[0] += 1
            depthStats.recordGenerated(depth + 1)
            h = hVal(ntw, nfl, nsl, ncu, ncd, neu, ned)
            if h > rem - 1:
                depthStats.recordPruned(depth + 1)
                pKey = ("prune", depth + 1)
                if sampleCounts.get(pKey, 0) < 1:
                    sampleCounts[pKey] = 1
                    addDfs3Event(events, "prune", ALL_18_MOVES[mi], depth + 1, pathStack, milestone="prune", heuristic=h, bound=bound, maxEvents=maxEvents, truncatedRef=truncated)
                continue

            moveText = ALL_18_MOVES[mi]
            pathStack.push(moveText)
            moveIdxStack.append(mi)
            dKey = ("push", depth + 1)
            cnt = sampleCounts.get(dKey, 0)
            if cnt < 2:
                sampleCounts[dKey] = cnt + 1
                addDfs3Event(events, "push", moveText, depth + 1, pathStack, milestone="new_depth" if cnt == 0 else "sample", bound=bound, maxEvents=maxEvents, truncatedRef=truncated)
            else:
                truncated[0] = True

            if search(ntw, nfl, nsl, ncu, ncd, neu, ned, depth + 1, bound, mi):
                return True

            moveIdxStack.pop()
            pathStack.pop()
            bKey = ("bt", depth)
            if sampleCounts.get(bKey, 0) < 1:
                sampleCounts[bKey] = 1
                addDfs3Event(
                    events,
                    "backtrack",
                    moveText,
                    depth,
                    pathStack,
                    inverse=getInverseMove(moveText),
                    milestone="backtrack",
                    maxEvents=maxEvents,
                    truncatedRef=truncated,
                )
            else:
                truncated[0] = True

            if stopReason[0] is not None:
                return False

        return False

    startH = hVal(startTwist, startFlip, startSlice, startCU, startCD, startEU, startED)
    for bound in range(startH, maxDepth + 1):
        if search(startTwist, startFlip, startSlice, startCU, startCD, startEU, startED, 0, bound, None):
            break
        if stopReason[0] is not None:
            break

    wasTrunc = truncated[0] or len(events) > maxEvents
    events = capKeyEvents(events, maxSteps=maxEvents)
    elapsed = round(time.perf_counter() - startTime, 6)
    if foundMoves[0] is not None:
        return {
            "moves": foundMoves[0],
            "events": events,
            "explored": explored[0],
            "seconds": elapsed,
            "status": "solved",
            "method": "dfs",
            "truncated": wasTrunc,
            "depthStats": depthStats.toList(),
        }

    status = stopReason[0] or "depth_limit"
    addDfs3Event(events, "limit", None, 0, pathStack, reason=status, maxEvents=maxEvents, truncatedRef=truncated)
    return {
        "moves": [],
        "events": events,
        "explored": explored[0],
        "seconds": elapsed,
        "status": status,
        "method": "dfs",
        "truncated": truncated[0],
        "depthStats": depthStats.toList(),
    }


if __name__ == "__main__":
    import random
    from backend.scramble import generateScramble

    t0 = time.perf_counter()
    getDfs3Tables()
    print(f"3x3 IDA* DFS tables ready in {time.perf_counter() - t0:.2f}s")

    solved = 0
    times = []
    for i in range(10):
        cube = createSolvedCube(3)
        scr = generateScramble(3, length=8, seed=42 + i)
        for mv in scr:
            applyMove(cube, mv)
        res = solveDfs3x3(cube, maxDepth=8, maxSeconds=10.0)
        assert res["status"] == "solved", f"Seed {i} failed: {res['status']}"
        for mv in res["moves"]:
            applyMove(cube, mv)
        assert isSolved(cube), f"Seed {i} did not verify!"
        solved += 1
        times.append(res["seconds"])
        print(f"Seed {i}: solved in {len(res['moves'])} moves ({res['seconds']:.3f}s, {res['explored']} states)")
    print(f"Quick 10-seed 8-move check: {solved}/10 solved, avg={sum(times)/len(times):.3f}s, worst={max(times):.3f}s")
