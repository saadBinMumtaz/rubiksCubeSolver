import time

from backend.cube import createSolvedCube
from backend.moves import applyMove, getInverseMove
from backend.replay import DepthStatsTracker, MAX_KEY_STEPS, capKeyEvents
from backend.scramble import scrambleCube
from backend.stack import Stack
from backend.state import copyCube, isSolved

MAX_RECORDED_EVENTS = MAX_KEY_STEPS


# Solve a cube by pushing its move history onto a Stack and popping inverses (not a search)
def solveReverse(cube, historyMoves, maxEvents=MAX_RECORDED_EVENTS):
    startTime = time.perf_counter()
    workCube = copyCube(cube)
    stats = DepthStatsTracker()
    stats.recordGenerated(0, 1)

    # If the cube is already solved, no moves are needed
    if isSolved(workCube):
        elapsed = round(time.perf_counter() - startTime, 6)
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": elapsed,
            "status": "solved",
            "method": "reverse",
            "alreadySolved": True,
            "truncated": False,
            "depthStats": stats.toList(),
        }

    # Push all moves from the scramble / history onto our custom Stack
    moveStack = Stack()
    events = []
    for idx, move in enumerate(historyMoves):
        moveStack.push(move)
        events.append({
            "step": len(events) + 1,
            "type": "push",
            "milestone": "start" if idx == 0 else "sample",
            "move": move,
            "inverse": None,
            "depth": idx + 1,
            "stack": moveStack.toList(),
        })

    solutionMoves = []
    explored = 1

    # Pop each move in reverse (LIFO) order and apply its inverse
    stepIdx = 0
    while not moveStack.isEmpty():
        lastMove = moveStack.pop()
        inverseMove = getInverseMove(lastMove)
        applyMove(workCube, inverseMove)
        solutionMoves.append(inverseMove)
        explored += 1
        stepIdx += 1
        stats.recordGenerated(stepIdx, 1)
        events.append({
            "step": len(events) + 1,
            "type": "pop",
            "milestone": "sample",
            "move": lastMove,
            "inverse": inverseMove,
            "depth": stepIdx,
            "stack": moveStack.toList(),
        })

    elapsed = round(time.perf_counter() - startTime, 6)
    status = "solved" if isSolved(workCube) else "failed"

    if status == "solved":
        events.append({
            "step": len(events) + 1,
            "type": "solved",
            "milestone": "solved",
            "move": solutionMoves[-1] if solutionMoves else None,
            "inverse": solutionMoves[-1] if solutionMoves else None,
            "depth": len(solutionMoves),
            "stack": [],
        })

    wasTruncated = len(events) > maxEvents
    events = capKeyEvents(events, maxSteps=maxEvents)

    return {
        "moves": solutionMoves,
        "events": events,
        "explored": explored,
        "seconds": elapsed,
        "status": status,
        "method": "reverse",
        "alreadySolved": False,
        "truncated": wasTruncated,
        "depthStats": stats.toList(),
    }


if __name__ == "__main__":
    # Check already solved cube
    solved3 = createSolvedCube(3)
    res0 = solveReverse(solved3, [])
    assert res0["status"] == "solved"
    assert res0["moves"] == []
    assert res0["method"] == "reverse"

    # Check scrambled cubes on all 4 sizes
    for n in [2, 3, 4, 5]:
        cube, scramble = scrambleCube(n, length=10, seed=7)
        result = solveReverse(cube, scramble)
        assert result["status"] == "solved"
        assert len(result["moves"]) == len(scramble)
        assert result["method"] == "reverse"
        assert result["explored"] == len(scramble) + 1
        assert sum(r["generated"] for r in result["depthStats"]) == result["explored"]
        assert result["events"][-1]["type"] == "solved"

        checkCube = copyCube(cube)
        for move in result["moves"]:
            applyMove(checkCube, move)
        assert isSolved(checkCube)

    # Confirm key-step cap works when history exceeds maxEvents
    cubeCap, scrambleCap = scrambleCube(3, length=10, seed=9)
    capped = solveReverse(cubeCap, scrambleCap, maxEvents=8)
    assert capped["status"] == "solved"
    assert len(capped["events"]) <= 8
    assert capped["events"][-1]["type"] == "solved"
    assert capped["truncated"] is True

    print("Reverse solver checks OK")
