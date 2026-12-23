import time

from backend.cube import createSolvedCube, getCubeSize
from backend.hashTable import HashTable
from backend.moves import applyMove, applyMoves
from backend.queue import Queue
from backend.scramble import getAllowedMoves
from backend.state import copyCube, getStateKey, isSolved
from backend.tree import TreeNode, rebuildPath


# Default time, state, and event recording limits
DEFAULT_TIME_LIMIT = 10.0
DEFAULT_STATE_LIMIT = 200000
MAX_RECORDED_EVENTS = 250


# Append a BFS step event without letting the event list grow too large
def addBfsEvent(events, eventType, stateKey, parentKey, move, depth, queueSize, visitedSize):
    if len(events) >= MAX_RECORDED_EVENTS:
        return

    events.append({
        "step": len(events) + 1,
        "type": eventType,
        "stateKey": stateKey,
        "parentKey": parentKey,
        "move": move,
        "depth": depth,
        "queueSize": queueSize,
        "visitedSize": visitedSize,
    })


# Solve a cube using Breadth-First Search (BFS) with a Queue and Search Tree
def solveBfs(
    cube,
    maxSeconds=DEFAULT_TIME_LIMIT,
    maxStates=DEFAULT_STATE_LIMIT,
):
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
    rootKey = getStateKey(workCube)
    root = TreeNode(workCube)
    queue = Queue()
    queue.enqueue(root)

    # Track already-seen cube states so BFS never checks the same state twice
    visited = HashTable()
    visited.add(rootKey)
    events = []
    addBfsEvent(events, "enqueue", rootKey, None, None, 0, queue.getSize(), visited.getSize())
    explored = 1

    while not queue.isEmpty():
        currentNode = queue.dequeue()
        currentKey = getStateKey(currentNode.state)
        addBfsEvent(
            events,
            "dequeue",
            currentKey,
            None if currentNode.parent is None else getStateKey(currentNode.parent.state),
            currentNode.move,
            currentNode.depth,
            queue.getSize(),
            visited.getSize(),
        )

        for move in allowedMoves:
            # Stop cleanly if we hit the time or state budget
            if (time.perf_counter() - startTime) >= maxSeconds:
                elapsed = round(time.perf_counter() - startTime, 6)
                addBfsEvent(events, "limit", currentKey, None, move, currentNode.depth, queue.getSize(), visited.getSize())
                return {
                    "moves": [],
                    "events": events,
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "time_limit",
                    "method": "bfs",
                }

            if explored >= maxStates:
                elapsed = round(time.perf_counter() - startTime, 6)
                addBfsEvent(events, "limit", currentKey, None, move, currentNode.depth, queue.getSize(), visited.getSize())
                return {
                    "moves": [],
                    "events": events,
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "state_limit",
                    "method": "bfs",
                }

            nextCube = copyCube(currentNode.state)
            applyMove(nextCube, move)

            nextKey = getStateKey(nextCube)
            if visited.contains(nextKey):
                addBfsEvent(
                    events,
                    "skip",
                    nextKey,
                    currentKey,
                    move,
                    currentNode.depth + 1,
                    queue.getSize(),
                    visited.getSize(),
                )
                continue

            visited.add(nextKey)
            explored += 1
            childNode = currentNode.addChild(nextCube, move)

            if isSolved(nextCube):
                elapsed = round(time.perf_counter() - startTime, 6)
                addBfsEvent(
                    events,
                    "solved",
                    nextKey,
                    currentKey,
                    move,
                    childNode.depth,
                    queue.getSize(),
                    visited.getSize(),
                )
                return {
                    "moves": rebuildPath(childNode),
                    "events": events,
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "solved",
                    "method": "bfs",
                }

            queue.enqueue(childNode)
            addBfsEvent(
                events,
                "enqueue",
                nextKey,
                currentKey,
                move,
                childNode.depth,
                queue.getSize(),
                visited.getSize(),
            )

    elapsed = round(time.perf_counter() - startTime, 6)
    return {
        "moves": [],
        "events": events,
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

    # Check recorded events on a solved search and a limit stop
    oneMoveCube = createSolvedCube(2)
    applyMoves(oneMoveCube, "R")
    res1 = solveBfs(oneMoveCube)
    assert len(res1["events"]) > 0
    assert res1["events"][0]["type"] == "enqueue"
    assert res1["events"][-1]["type"] == "solved"
    assert len(res2["events"]) == MAX_RECORDED_EVENTS

    # State limit check on a harder scramble
    hardCube = createSolvedCube(3)
    applyMoves(hardCube, "R U F D L B")
    resStateLimit = solveBfs(hardCube, maxStates=25)
    assert resStateLimit["status"] == "state_limit"
    assert resStateLimit["moves"] == []
    assert resStateLimit["explored"] == 25
    assert resStateLimit["events"][-1]["type"] == "limit"

    # Time limit check
    resTimeLimit = solveBfs(hardCube, maxSeconds=0.0)
    assert resTimeLimit["status"] == "time_limit"
    assert resTimeLimit["moves"] == []
    assert resTimeLimit["events"][-1]["type"] == "limit"

    print("BFS solver, visited, events, and limit checks OK (events:", len(res2["events"]), ")")
