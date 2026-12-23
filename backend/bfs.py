import time

from backend.cube import createSolvedCube, getCubeSize
from backend.hashTable import HashTable
from backend.moves import applyMove, applyMoves
from backend.queue import Queue
from backend.scramble import getAllowedMoves
from backend.state import copyCube, getStateKey, isSolved
from backend.tree import TreeNode, rebuildPath


# Solve a cube using Breadth-First Search (BFS) with a Queue and Search Tree
def solveBfs(cube):
    startTime = time.perf_counter()
    size = getCubeSize(cube)
    workCube = copyCube(cube)

    if isSolved(workCube):
        elapsed = round(time.perf_counter() - startTime, 6)
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": elapsed,
            "status": "solved",
            "method": "bfs",
        }

    allowedMoves = getAllowedMoves(size)
    root = TreeNode(workCube)
    queue = Queue()
    queue.enqueue(root)

    # Track already-seen cube states so BFS never checks the same state twice
    visited = HashTable()
    visited.add(getStateKey(workCube))
    explored = 1

    while not queue.isEmpty():
        currentNode = queue.dequeue()

        for move in allowedMoves:
            nextCube = copyCube(currentNode.state)
            applyMove(nextCube, move)

            nextKey = getStateKey(nextCube)
            if visited.contains(nextKey):
                continue

            visited.add(nextKey)
            explored += 1
            childNode = currentNode.addChild(nextCube, move)

            if isSolved(nextCube):
                elapsed = round(time.perf_counter() - startTime, 6)
                return {
                    "moves": rebuildPath(childNode),
                    "events": [],
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "solved",
                    "method": "bfs",
                }

            queue.enqueue(childNode)

    elapsed = round(time.perf_counter() - startTime, 6)
    return {
        "moves": [],
        "events": [],
        "explored": explored,
        "seconds": elapsed,
        "status": "not_found",
        "method": "bfs",
    }


if __name__ == "__main__":
    # Already solved cube
    solved3 = createSolvedCube(3)
    res0 = solveBfs(solved3)
    assert res0["status"] == "solved"
    assert res0["moves"] == []
    assert res0["method"] == "bfs"

    # Shallow 2-move scramble on 3x3
    cube3 = createSolvedCube(3)
    applyMoves(cube3, "R U")
    res3 = solveBfs(cube3)
    assert res3["status"] == "solved"
    assert len(res3["moves"]) == 2

    check3 = copyCube(cube3)
    for move in res3["moves"]:
        applyMove(check3, move)
    assert isSolved(check3)

    # Shallow 3-move scramble on 2x2 (benefits from skipping repeated states)
    cube2 = createSolvedCube(2)
    applyMoves(cube2, "F R' U")
    res2 = solveBfs(cube2)
    assert res2["status"] == "solved"
    assert len(res2["moves"]) == 3

    check2 = copyCube(cube2)
    for move in res2["moves"]:
        applyMove(check2, move)
    assert isSolved(check2)

    print("BFS visited-state checks OK (explored:", res2["explored"], ")")
