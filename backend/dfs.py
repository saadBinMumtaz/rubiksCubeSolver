# Depth-First Search (DFS) solver with backtracking for shallow cube scrambles.
# How it works:
# 1. Try a move on workCube and push that move onto pathStack.
# 2. Recursively search deeper until either the cube is solved or maxDepth is reached.
# 3. If a branch fails, BACKTRACK: pop the move off pathStack and apply its inverse
#    to restore workCube in place (so memory stays O(maxDepth) instead of copying cubes).
# 4. Stop early if maxSeconds or maxStates is reached so the app can fall back to Reverse.
import time

from backend.cube import createSolvedCube, getCubeSize
from backend.moves import applyMove, applyMoves, getInverseMove, parseMove
from backend.scramble import getAllowedMoves
from backend.stack import Stack
from backend.state import (
    copyCube,
    cubeToTuple,
    getFaceRanges,
    getMoveAppliers,
    isSolved,
    isSolvedTuple,
)

# Default search depth, time, and state limits (from project plan)
DEFAULT_MAX_DEPTH = {
    2: 6,
    3: 4,
    4: 3,
    5: 3,
}

DEFAULT_TIME_LIMIT = 10.0
DEFAULT_STATE_LIMIT = 200000
MAX_RECORDED_EVENTS = 250

# Opposite face pairs that commute (keep U before D, R before L, F before B)
COMMUTING_SKIP = {
    "D": "U",
    "L": "R",
    "B": "F",
}


# Prune branches that cannot produce a new shortest path:
# 1. Turning the same layer and face twice in a row (e.g. R then R') either cancels out
#    or could be replaced by a single turn.
# 2. Opposite faces on the same layer commute (U then D == D then U), so we only allow
#    one fixed ordering (U before D, R before L, F before B) to avoid duplicate states.
def isUselessMove(prevMove, nextMove):
    if prevMove is None:
        return False

    prevLayer, prevFace, _ = parseMove(prevMove)
    nextLayer, nextFace, _ = parseMove(nextMove)

    # Turning the exact same layer and face twice in a row can be done in 1 move
    if prevLayer == nextLayer and prevFace == nextFace:
        return True

    # Skip duplicate commuting orderings on the same layer (e.g. D then U)
    if prevLayer == nextLayer and COMMUTING_SKIP.get(prevFace) == nextFace:
        return True

    return False


# Record a DFS search step without letting the event list grow past maxEvents
def addDfsEvent(
    events,
    eventType,
    move,
    depth,
    pathStack,
    inverse=None,
    reason=None,
    maxEvents=MAX_RECORDED_EVENTS,
    truncatedRef=None,
):
    isFinalEvent = eventType in ("solved", "limit")
    if len(events) >= maxEvents:
        if truncatedRef is not None:
            truncatedRef[0] = True
        if not isFinalEvent or maxEvents <= 0:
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

    if len(events) >= maxEvents:
        # Replace the last entry so the final solved/limit event is always kept
        events[-1] = entry
    else:
        events.append(entry)


# Solve a cube with depth-limited DFS, backtracking, and time/state limits
def solveDfs(
    cube,
    maxDepth=None,
    maxSeconds=DEFAULT_TIME_LIMIT,
    maxStates=DEFAULT_STATE_LIMIT,
    maxEvents=MAX_RECORDED_EVENTS,
):
    startTime = time.perf_counter()
    size = getCubeSize(cube)

    if maxDepth is None:
        maxDepth = DEFAULT_MAX_DEPTH.get(size, 3)

    workCube = copyCube(cube)

    if isSolved(workCube):
        elapsed = round(time.perf_counter() - startTime, 6)
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": elapsed,
            "status": "solved",
            "method": "dfs",
            "alreadySolved": True,
            "truncated": False,
        }

    allowedMoves = getAllowedMoves(size)
    appliers = getMoveAppliers(size, allowedMoves)
    faceRanges = getFaceRanges(size)
    faceArea = size * size
    startState = cubeToTuple(workCube)

    # Precompute valid (nextMove, applier) pairs and inverses for fast inner loops
    nextMovesMap = {
        None: [(m, appliers[m]) for m in allowedMoves],
    }
    inverseMap = {}
    for m in allowedMoves:
        inverseMap[m] = getInverseMove(m)
        nextMovesMap[m] = [
            (nxt, appliers[nxt]) for nxt in allowedMoves if not isUselessMove(m, nxt)
        ]

    pathStack = Stack()
    events = []
    truncated = [False]
    explored = [1]
    stopReason = [None]

    # Recursive helper: explores one move branch down to depthLimit, then backtracks
    def search(state, depth, depthLimit):
        # Unwind immediately once any limit (time or states) has been hit
        if stopReason[0] is not None:
            return False

        # Base case 1: current cube state is solved, pathStack holds the solution
        if isSolvedTuple(state, faceRanges, faceArea):
            lastMove = None if pathStack.isEmpty() else pathStack.peek()
            addDfsEvent(
                events,
                "solved",
                lastMove,
                depth,
                pathStack,
                maxEvents=maxEvents,
                truncatedRef=truncated,
            )
            return True

        # Base case 2: reached current depth limit, stop going deeper on this branch
        if depth >= depthLimit:
            return False

        # Look at the top of pathStack to pick only non-redundant follow-up moves
        prevMove = None if pathStack.isEmpty() else pathStack.peek()
        candidates = nextMovesMap[prevMove]

        for move, applier in candidates:
            # Guard against exponential blow-up by enforcing state and time budgets
            if explored[0] >= maxStates:
                stopReason[0] = "state_limit"
                addDfsEvent(
                    events,
                    "limit",
                    move,
                    depth,
                    pathStack,
                    reason="state_limit",
                    maxEvents=maxEvents,
                    truncatedRef=truncated,
                )
                return False

            if maxSeconds <= 0 or (explored[0] & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    stopReason[0] = "time_limit"
                    addDfsEvent(
                        events,
                        "limit",
                        move,
                        depth,
                        pathStack,
                        reason="time_limit",
                        maxEvents=maxEvents,
                        truncatedRef=truncated,
                    )
                    return False

            # Step forward: apply precomputed permutation in C and push move onto stack
            nextState = applier(state)
            pathStack.push(move)
            explored[0] += 1
            if len(events) < maxEvents:
                addDfsEvent(
                    events,
                    "push",
                    move,
                    depth + 1,
                    pathStack,
                    maxEvents=maxEvents,
                    truncatedRef=truncated,
                )
            else:
                truncated[0] = True

            if search(nextState, depth + 1, depthLimit):
                return True

            # Backtrack: pop the failed move (state tuple is immutable, so no undo mutation needed)
            lastMove = pathStack.pop()
            if len(events) < maxEvents:
                addDfsEvent(
                    events,
                    "backtrack",
                    lastMove,
                    depth,
                    pathStack,
                    inverse=inverseMap[lastMove],
                    maxEvents=maxEvents,
                    truncatedRef=truncated,
                )
            else:
                truncated[0] = True

            if stopReason[0] is not None:
                return False

        return False

    # Iterative deepening DFS (depth 1..maxDepth) finds shallow solutions fast
    # without getting stuck in deep branches while keeping O(maxDepth) stack memory
    found = False
    for depthLimit in range(1, maxDepth + 1):
        if search(startState, 0, depthLimit):
            found = True
            break
        if stopReason[0] is not None:
            break

    elapsed = round(time.perf_counter() - startTime, 6)

    if found:
        status = "solved"
    elif stopReason[0] is not None:
        status = stopReason[0]
    else:
        status = "depth_limit"

    return {
        "moves": pathStack.toList() if found else [],
        "events": events,
        "explored": explored[0],
        "seconds": elapsed,
        "status": status,
        "method": "dfs",
        "alreadySolved": False,
        "truncated": truncated[0],
    }


if __name__ == "__main__":
    # Already solved cube
    solved3 = createSolvedCube(3)
    res0 = solveDfs(solved3)
    assert res0["status"] == "solved"
    assert res0["moves"] == []
    assert res0["method"] == "dfs"

    # Shallow 2-move scramble on 3x3
    cube3 = createSolvedCube(3)
    applyMoves(cube3, "R U")
    res3 = solveDfs(cube3, maxDepth=2)
    assert res3["status"] == "solved"

    check3 = copyCube(cube3)
    for move in res3["moves"]:
        applyMove(check3, move)
    assert isSolved(check3)

    # Shallow 2-move scramble on 2x2
    cube2 = createSolvedCube(2)
    applyMoves(cube2, "F R'")
    res2 = solveDfs(cube2, maxDepth=2)
    assert res2["status"] == "solved"

    # Check useless move pruning helper
    assert isUselessMove("R", "R")
    assert isUselessMove("R", "R'")
    assert isUselessMove("R", "R2")
    assert isUselessMove("D", "U")
    assert not isUselessMove("U", "D")
    assert not isUselessMove("R", "2R")

    # Shallow 3-move scramble on 3x3
    cube3b = createSolvedCube(3)
    applyMoves(cube3b, "R U F'")
    res3b = solveDfs(cube3b, maxDepth=3)
    assert res3b["status"] == "solved"
    check3b = copyCube(cube3b)
    for move in res3b["moves"]:
        applyMove(check3b, move)
    assert isSolved(check3b)

    # Check state limit stop condition
    deepCube = createSolvedCube(3)
    applyMoves(deepCube, "R U F L D B")
    stateLimitRes = solveDfs(deepCube, maxDepth=4, maxStates=25)
    assert stateLimitRes["status"] == "state_limit"
    assert stateLimitRes["explored"] == 25
    assert any(ev["type"] == "limit" for ev in stateLimitRes["events"])

    # Check time limit stop condition
    timeLimitRes = solveDfs(deepCube, maxDepth=4, maxSeconds=0.0, maxStates=200000)
    assert timeLimitRes["status"] == "time_limit"

    # Check push, backtrack, and solved events on a solved search
    eventTypes = [ev["type"] for ev in res3["events"]]
    assert "push" in eventTypes
    assert "backtrack" in eventTypes
    assert eventTypes[-1] == "solved"

    # Check event recording cap keeps list bounded, sets truncated, and preserves final event
    cappedRes = solveDfs(cube3b, maxDepth=3, maxEvents=20)
    assert cappedRes["status"] == "solved"
    assert len(cappedRes["events"]) <= 20
    assert cappedRes["events"][-1]["type"] == "solved"
    assert cappedRes["truncated"] is True

    oneMove3 = createSolvedCube(3)
    applyMoves(oneMove3, "U")
    uncappedRes = solveDfs(oneMove3, maxDepth=1)
    assert uncappedRes["status"] == "solved"
    assert uncappedRes["truncated"] is False

    print("DFS pruning, limit, and event checks OK")
