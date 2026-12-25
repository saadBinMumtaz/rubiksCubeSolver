import time

from backend.cube import createSolvedCube
from backend.moves import applyMove, getInverseMove
from backend.scramble import scrambleCube
from backend.stack import Stack
from backend.state import copyCube, isSolved

# Cap recorded stack events so very long manual histories stay lightweight
MAX_RECORDED_EVENTS = 250


def addReverseEvent(
    events,
    eventType,
    move,
    inverse,
    moveStack,
    maxEvents,
    forceKeep=False,
    truncatedRef=None,
):
    if len(events) >= maxEvents:
        if truncatedRef is not None:
            truncatedRef[0] = True
        if not forceKeep or maxEvents <= 0:
            return

    entry = {
        "step": len(events) if len(events) >= maxEvents else len(events) + 1,
        "type": eventType,
        "move": move,
        "inverse": inverse,
        "stack": moveStack.toList(),
    }

    if len(events) >= maxEvents:
        events[-1] = entry
    else:
        events.append(entry)


# Solve a cube by pushing its move history onto a Stack and popping inverses
def solveReverse(cube, historyMoves, maxEvents=MAX_RECORDED_EVENTS):
    startTime = time.perf_counter()
    workCube = copyCube(cube)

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
        }

    # Push all moves from the scramble / history onto our custom Stack
    moveStack = Stack()
    events = []
    truncated = [False]
    for move in historyMoves:
        moveStack.push(move)
        addReverseEvent(events, "push", move, None, moveStack, maxEvents, truncatedRef=truncated)

    solutionMoves = []
    explored = 1

    # Pop each move in reverse (LIFO) order and apply its inverse
    while not moveStack.isEmpty():
        lastMove = moveStack.pop()
        inverseMove = getInverseMove(lastMove)
        applyMove(workCube, inverseMove)
        solutionMoves.append(inverseMove)
        explored += 1
        addReverseEvent(
            events,
            "pop",
            lastMove,
            inverseMove,
            moveStack,
            maxEvents,
            forceKeep=moveStack.isEmpty(),
            truncatedRef=truncated,
        )

    elapsed = round(time.perf_counter() - startTime, 6)
    status = "solved" if isSolved(workCube) else "failed"

    return {
        "moves": solutionMoves,
        "events": events,
        "explored": explored,
        "seconds": elapsed,
        "status": status,
        "method": "reverse",
        "alreadySolved": False,
        "truncated": truncated[0],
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

        # Confirm applying the returned solution moves solves the original cube
        checkCube = copyCube(cube)
        for move in result["moves"]:
            applyMove(checkCube, move)
        assert isSolved(checkCube)

        # Confirm push and pop events were recorded properly
        events = result["events"]
        assert len(events) == len(scramble) * 2
        assert events[0]["type"] == "push"
        assert events[0]["move"] == scramble[0]
        assert events[len(scramble) - 1]["stack"] == scramble
        assert events[len(scramble)]["type"] == "pop"
        assert events[len(scramble)]["move"] == scramble[-1]
        assert events[len(scramble)]["inverse"] == getInverseMove(scramble[-1])
        assert events[-1]["stack"] == []
        assert result["truncated"] is False

    # Confirm event cap works when history exceeds maxEvents
    cubeCap, scrambleCap = scrambleCube(3, length=10, seed=9)
    capped = solveReverse(cubeCap, scrambleCap, maxEvents=8)
    assert capped["status"] == "solved"
    assert len(capped["events"]) == 8
    assert capped["events"][-1]["stack"] == []
    assert capped["truncated"] is True

    print("Reverse solver checks OK")
