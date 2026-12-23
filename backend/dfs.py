import time

from backend.cube import createSolvedCube, getCubeSize
from backend.moves import applyMove, applyMoves, getInverseMove
from backend.scramble import getAllowedMoves
from backend.stack import Stack
from backend.state import copyCube, isSolved

# Default search depth limits by cube size (shallow scrambles)
DEFAULT_MAX_DEPTH = {
    2: 6,
    3: 4,
    4: 3,
    5: 3,
}


# Solve a cube with depth-limited DFS and backtracking
def solveDfs(cube, maxDepth=None):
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
        }

    allowedMoves = getAllowedMoves(size)
    pathStack = Stack()
    explored = [1]

    def search(depth):
        if isSolved(workCube):
            return True

        if depth >= maxDepth:
            return False

        for move in allowedMoves:
            applyMove(workCube, move)
            pathStack.push(move)
            explored[0] += 1

            if search(depth + 1):
                return True

            # Backtrack: pop the move and undo it on the cube
            lastMove = pathStack.pop()
            applyMove(workCube, getInverseMove(lastMove))

        return False

    found = search(0)
    elapsed = round(time.perf_counter() - startTime, 6)

    return {
        "moves": pathStack.toList() if found else [],
        "events": [],
        "explored": explored[0],
        "seconds": elapsed,
        "status": "solved" if found else "depth_limit",
        "method": "dfs",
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

    print("DFS depth-limit checks OK")
