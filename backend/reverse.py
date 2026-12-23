import time

from backend.cube import createSolvedCube
from backend.moves import applyMove, getInverseMove
from backend.scramble import scrambleCube
from backend.stack import Stack
from backend.state import copyCube, isSolved


# Solve a cube by pushing its move history onto a Stack and popping inverses
def solveReverse(cube, historyMoves):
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
        }

    # Push all moves from the scramble / history onto our custom Stack
    moveStack = Stack()
    for move in historyMoves:
        moveStack.push(move)

    solutionMoves = []
    explored = 1

    # Pop each move in reverse (LIFO) order and apply its inverse
    while not moveStack.isEmpty():
        lastMove = moveStack.pop()
        inverseMove = getInverseMove(lastMove)
        applyMove(workCube, inverseMove)
        solutionMoves.append(inverseMove)
        explored += 1

    elapsed = round(time.perf_counter() - startTime, 6)
    status = "solved" if isSolved(workCube) else "failed"

    return {
        "moves": solutionMoves,
        "events": [],
        "explored": explored,
        "seconds": elapsed,
        "status": status,
        "method": "reverse",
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

    print("Reverse solver checks OK")
