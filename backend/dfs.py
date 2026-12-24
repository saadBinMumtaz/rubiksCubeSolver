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
from backend.state import copyCube, isSolved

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
):
    isFinalEvent = eventType in ("solved", "limit")
    if len(events) >= maxEvents:
        if not isFinalEvent or maxEvents <= 0:
            return
        # Replace the last entry so the final solved/limit event is always kept
        events[-1] = {
            "step": len(events),
            "type": eventType,
            "move": move,
            "inverse": inverse,
            "depth": depth,
            "reason": reason,
            "stack": pathStack.toList(),
        }
        return

    events.append({
        "step": len(events) + 1,
        "type": eventType,
        "move": move,
        "inverse": inverse,
        "depth": depth,
        "reason": reason,
        "stack": pathStack.toList(),
    })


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
        }

    allowedMoves = getAllowedMoves(size)
    pathStack = Stack()
    events = []
    explored = [1]
    stopReason = [None]

    # Recursive helper: explores one move branch down to maxDepth, then backtracks
    def search(depth):
        # Unwind immediately once any limit (time or states) has been hit
        if stopReason[0] is not None:
            return False

        # Base case 1: current cube state is solved, pathStack holds the solution
        if isSolved(workCube):
            lastMove = None if pathStack.isEmpty() else pathStack.peek()
            addDfsEvent(events, "solved", lastMove, depth, pathStack, maxEvents=maxEvents)
            return True

        # Base case 2: reached maximum search depth, stop going deeper on this branch
        if depth >= maxDepth:
            return False

        # Look at the top of pathStack to skip redundant follow-up moves
        prevMove = None if pathStack.isEmpty() else pathStack.peek()

        for move in allowedMoves:
            if isUselessMove(prevMove, move):
                continue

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
                )
                return False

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
                )
                return False

            # Step forward: apply move in place and push it onto the path stack
            applyMove(workCube, move)
            pathStack.push(move)
            explored[0] += 1
            addDfsEvent(events, "push", move, depth + 1, pathStack, maxEvents=maxEvents)

            if search(depth + 1):
                return True

            # Backtrack: pop the failed move and apply its inverse to restore workCube
            lastMove = pathStack.pop()
            inverseMove = getInverseMove(lastMove)
            applyMove(workCube, inverseMove)
            addDfsEvent(
                events,
                "backtrack",
                lastMove,
                depth,
                pathStack,
                inverse=inverseMove,
                maxEvents=maxEvents,
            )

            if stopReason[0] is not None:
                return False

        return False

    found = search(0)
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

    # Check event recording cap keeps list bounded and preserves final event
    cappedRes = solveDfs(cube3b, maxDepth=3, maxEvents=20)
    assert cappedRes["status"] == "solved"
    assert len(cappedRes["events"]) <= 20
    assert cappedRes["events"][-1]["type"] == "solved"

    print("DFS pruning, limit, and event checks OK")
