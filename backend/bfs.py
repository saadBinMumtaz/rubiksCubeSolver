import time

from backend.cube import FACE_ORDER, createSolvedCube, getCubeSize
from backend.hashTable import HashTable
from backend.moves import applyMove, applyMoves, getInverseMove, parseMove
from backend.queue import Queue
from backend.replay import DepthStatsTracker, MAX_KEY_STEPS, capKeyEvents
from backend.scramble import getAllowedMoves
from backend.state import (
    copyCube,
    cubeToTuple,
    getFaceRanges,
    getMoveAppliers,
    getStateKey,
    isSolved,
    isSolvedTuple,
    tupleToStateKey,
)
from backend.tree import TreeNode, rebuildPath
from backend.validate import validate2x2Cube


# Default time, state, and guided key-step recording limits
DEFAULT_TIME_LIMIT = 10.0
DEFAULT_STATE_LIMIT = 200000
MAX_RECORDED_EVENTS = MAX_KEY_STEPS

# Opposite face colors on a standard Rubik's cube
OPPOSITE_COLOR = {
    "W": "Y",
    "Y": "W",
    "R": "O",
    "O": "R",
    "G": "B",
    "B": "G",
}

# Two-way BFS on 2x2 only uses U, R, and F turns so the back-bottom-left corner stays fixed
TWO_WAY_2X2_MOVES = ["U", "U'", "U2", "R", "R'", "R2", "F", "F'", "F2"]


# Build the solved 2x2 goal state from the fixed back-bottom-left corner (D[1][0], B[1][1], L[1][0])
def build2x2GoalFromFixedCorner(cube):
    if getCubeSize(cube) != 2:
        raise ValueError("Fixed-corner goal is only for 2x2 cubes")

    downColor = cube["D"][1][0]
    backColor = cube["B"][1][1]
    leftColor = cube["L"][1][0]

    faceColors = {
        "D": downColor,
        "U": OPPOSITE_COLOR[downColor],
        "B": backColor,
        "F": OPPOSITE_COLOR[backColor],
        "L": leftColor,
        "R": OPPOSITE_COLOR[leftColor],
    }

    goal = {}
    for face, color in faceColors.items():
        goal[face] = [[color, color], [color, color]]

    return goal


# Join the forward path (start -> meet) with the inverted backward path (meet -> goal)
def joinMeetingPaths(fwdNode, bwdNode):
    forwardMoves = rebuildPath(fwdNode)
    backwardMoves = []

    current = bwdNode
    while current is not None and current.parent is not None:
        backwardMoves.append(getInverseMove(current.move))
        current = current.parent

    return forwardMoves + backwardMoves


# Build a map from previous move -> list of (nextMove, applier) skipping same layer+face
def buildBfsMoveTable(size, moves):
    appliers = getMoveAppliers(size, moves)
    allPairs = [(m, appliers[m]) for m in moves]
    parsed = {m: parseMove(m)[:2] for m in moves}

    table = {None: allPairs}
    for m in moves:
        prevKey = parsed[m]
        table[m] = [(nxt, appliers[nxt]) for nxt in moves if parsed[nxt] != prevKey]
    return table


# Expand one full BFS depth level using compact tuple states and permutation tables
def expandTwoWayLevel(
    queue,
    ownVisited,
    otherVisited,
    explored,
    startTime,
    maxSeconds,
    maxStates,
    moveTable,
    events=None,
    side=None,
    truncatedRef=None,
    depthStats=None,
    sampleCounts=None,
    otherQueueSize=0,
):
    levelCount = queue.getSize()
    seenDepth = False

    for _ in range(levelCount):
        currentNode = queue.dequeue()
        currState = currentNode.state
        childDepth = currentNode.depth + 1
        cKey = (side, childDepth)
        currentKey = None

        if events is not None and not seenDepth:
            seenDepth = True
            currentKey = tupleToStateKey(currState)
            parentKey = None if currentNode.parent is None else tupleToStateKey(currentNode.parent.state)
            addBfsEvent(
                events,
                "dequeue",
                currentKey,
                parentKey,
                currentNode.move,
                currentNode.depth,
                queue.getSize() + otherQueueSize,
                ownVisited.getSize() + otherVisited.getSize(),
                side=side,
                milestone="new_depth",
                truncatedRef=truncatedRef,
            )

        for move, applier in moveTable[currentNode.move]:
            if maxSeconds <= 0 or (explored & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    return None, None, "time_limit", explored

            if explored >= maxStates:
                return None, None, "state_limit", explored

            nextState = applier(currState)

            if ownVisited.contains(nextState):
                if depthStats is not None:
                    depthStats.recordDuplicate(childDepth)
                if events is not None and sampleCounts is not None:
                    dupKey = ("dup", side, childDepth)
                    if sampleCounts.get(dupKey, 0) < 1:
                        sampleCounts[dupKey] = 1
                        if currentKey is None:
                            currentKey = tupleToStateKey(currState)
                        addBfsEvent(
                            events,
                            "skip",
                            tupleToStateKey(nextState),
                            currentKey,
                            move,
                            childDepth,
                            queue.getSize() + otherQueueSize,
                            ownVisited.getSize() + otherVisited.getSize(),
                            side=side,
                            milestone="duplicate",
                            truncatedRef=truncatedRef,
                        )
                    elif truncatedRef is not None:
                        truncatedRef[0] = True
                continue

            explored += 1
            if depthStats is not None:
                depthStats.recordGenerated(childDepth)
            childNode = currentNode.addChild(nextState, move)
            ownVisited.add(nextState, childNode)

            otherNode = otherVisited.get(nextState)
            if otherNode is not None:
                if events is not None:
                    if currentKey is None:
                        currentKey = tupleToStateKey(currState)
                    addBfsEvent(
                        events,
                        "meet",
                        tupleToStateKey(nextState),
                        currentKey,
                        move,
                        childDepth,
                        queue.getSize() + otherQueueSize,
                        ownVisited.getSize() + otherVisited.getSize(),
                        side=side,
                        milestone="meet",
                        force=True,
                        truncatedRef=truncatedRef,
                    )
                return childNode, otherNode, None, explored

            queue.enqueue(childNode)
            if events is not None and sampleCounts is not None:
                sampleLimit = 5 if childDepth == 1 else 2
                if sampleCounts.get(cKey, 0) < sampleLimit:
                    sampleCounts[cKey] = sampleCounts.get(cKey, 0) + 1
                    if currentKey is None:
                        currentKey = tupleToStateKey(currState)
                    addBfsEvent(
                        events,
                        "enqueue",
                        tupleToStateKey(nextState),
                        currentKey,
                        move,
                        childNode.depth,
                        queue.getSize() + otherQueueSize,
                        ownVisited.getSize() + otherVisited.getSize(),
                        side=side,
                        milestone="sample",
                        truncatedRef=truncatedRef,
                    )
                elif truncatedRef is not None:
                    truncatedRef[0] = True

    return None, None, None, explored


# Build the solved 3x3 cube matching the input cube's 6 center stickers (handles inner-layer turns)
def build3x3GoalFromCenters(cube):
    return {
        face: [[cube[face][1][1] for _ in range(3)] for _ in range(3)]
        for face in FACE_ORDER
    }


# Solve any valid 2x2 or shallow 3x3 cube using Two-Way BFS (forward from start, backward from goal)
def solveTwoWayBfs(
    cube,
    maxSeconds=DEFAULT_TIME_LIMIT,
    maxStates=None,
):
    startTime = time.perf_counter()
    workCube = copyCube(cube)
    size = getCubeSize(workCube)

    if maxStates is None:
        maxStates = 250000 if size == 3 else DEFAULT_STATE_LIMIT

    if size == 2:
        ok, _ = validate2x2Cube(workCube)
        if not ok:
            elapsed = round(time.perf_counter() - startTime, 6)
            return {
                "moves": [],
                "events": [],
                "explored": 0,
                "seconds": elapsed,
                "status": "invalid",
                "method": "two_way_bfs",
                "truncated": False,
            }

    if isSolved(workCube):
        elapsed = round(time.perf_counter() - startTime, 6)
        return {
            "moves": [],
            "events": [],
            "explored": 1,
            "seconds": elapsed,
            "status": "solved",
            "method": "two_way_bfs",
            "truncated": False,
        }

    if size == 2:
        goalCube = build2x2GoalFromFixedCorner(workCube)
        allowedMoves = TWO_WAY_2X2_MOVES
        tableCap = 4096
    elif size == 3:
        goalCube = build3x3GoalFromCenters(workCube)
        allowedMoves = getAllowedMoves(3)
        tableCap = 32768
    else:
        elapsed = round(time.perf_counter() - startTime, 6)
        return {
            "moves": [],
            "events": [],
            "explored": 0,
            "seconds": elapsed,
            "status": "unsupported",
            "method": "two_way_bfs",
            "truncated": False,
        }

    startState = cubeToTuple(workCube)
    goalState = cubeToTuple(goalCube)
    moveTable = buildBfsMoveTable(size, allowedMoves)

    fwdRoot = TreeNode(startState)
    bwdRoot = TreeNode(goalState)

    fwdQueue = Queue()
    bwdQueue = Queue()
    fwdQueue.enqueue(fwdRoot)
    bwdQueue.enqueue(bwdRoot)

    fwdVisited = HashTable(capacity=tableCap)
    bwdVisited = HashTable(capacity=tableCap)
    fwdVisited.add(startState, fwdRoot)
    bwdVisited.add(goalState, bwdRoot)

    events = []
    truncated = [False]
    depthStats = DepthStatsTracker()
    depthStats.recordGenerated(0, 2)
    sampleCounts = {}

    addBfsEvent(
        events,
        "enqueue",
        tupleToStateKey(startState),
        None,
        None,
        0,
        1,
        1,
        side="forward",
        milestone="start",
        truncatedRef=truncated,
    )
    addBfsEvent(
        events,
        "enqueue",
        tupleToStateKey(goalState),
        None,
        None,
        0,
        2,
        2,
        side="backward",
        milestone="start",
        truncatedRef=truncated,
    )
    explored = 2

    while not fwdQueue.isEmpty() and not bwdQueue.isEmpty():
        # Always expand the smaller frontier next to keep both sides balanced
        if fwdQueue.getSize() <= bwdQueue.getSize():
            meetFwd, meetBwd, stopReason, explored = expandTwoWayLevel(
                fwdQueue,
                fwdVisited,
                bwdVisited,
                explored,
                startTime,
                maxSeconds,
                maxStates,
                moveTable,
                events=events,
                side="forward",
                truncatedRef=truncated,
                depthStats=depthStats,
                sampleCounts=sampleCounts,
                otherQueueSize=bwdQueue.getSize(),
            )
        else:
            meetBwd, meetFwd, stopReason, explored = expandTwoWayLevel(
                bwdQueue,
                bwdVisited,
                fwdVisited,
                explored,
                startTime,
                maxSeconds,
                maxStates,
                moveTable,
                events=events,
                side="backward",
                truncatedRef=truncated,
                depthStats=depthStats,
                sampleCounts=sampleCounts,
                otherQueueSize=fwdQueue.getSize(),
            )

        if stopReason is not None:
            elapsed = round(time.perf_counter() - startTime, 6)
            wasTrunc = truncated[0] or len(events) > MAX_RECORDED_EVENTS
            return {
                "moves": [],
                "events": capKeyEvents(events, MAX_RECORDED_EVENTS),
                "explored": explored,
                "seconds": elapsed,
                "status": stopReason,
                "method": "two_way_bfs",
                "truncated": wasTrunc,
                "depthStats": depthStats.toList(),
            }

        if meetFwd is not None and meetBwd is not None:
            solutionMoves = joinMeetingPaths(meetFwd, meetBwd)
            appendSolutionPathEvents(
                events,
                workCube,
                solutionMoves,
                fwdQueue.getSize() + bwdQueue.getSize(),
                fwdVisited.getSize() + bwdVisited.getSize(),
                side="forward",
                truncatedRef=truncated,
            )
            wasTrunc = truncated[0] or len(events) > MAX_RECORDED_EVENTS
            events = capKeyEvents(events, MAX_RECORDED_EVENTS)
            elapsed = round(time.perf_counter() - startTime, 6)
            return {
                "moves": solutionMoves,
                "events": events,
                "explored": explored,
                "seconds": elapsed,
                "status": "solved",
                "method": "two_way_bfs",
                "truncated": wasTrunc,
                "depthStats": depthStats.toList(),
            }

    elapsed = round(time.perf_counter() - startTime, 6)
    return {
        "moves": [],
        "events": capKeyEvents(events, MAX_RECORDED_EVENTS),
        "explored": explored,
        "seconds": elapsed,
        "status": "not_found",
        "method": "two_way_bfs",
        "truncated": truncated[0],
        "depthStats": depthStats.toList(),
    }


# Append a BFS step event without letting the event list grow too large
def addBfsEvent(
    events,
    eventType,
    stateKey,
    parentKey,
    move,
    depth,
    queueSize,
    visitedSize,
    side=None,
    milestone=None,
    force=False,
    truncatedRef=None,
):
    if not force and len(events) >= MAX_RECORDED_EVENTS:
        if truncatedRef is not None:
            truncatedRef[0] = True
        return

    entry = {
        "step": len(events) + 1,
        "type": eventType,
        "stateKey": stateKey,
        "parentKey": parentKey,
        "move": move,
        "depth": depth,
        "queueSize": queueSize,
        "visitedSize": visitedSize,
    }
    if side is not None:
        entry["side"] = side
    if milestone is not None:
        entry["milestone"] = milestone

    events.append(entry)


# Ensure the complete root -> goal solution path is always present in events for TreeView
def appendSolutionPathEvents(
    events,
    startCube,
    solutionMoves,
    queueSize,
    visitedSize,
    side=None,
    truncatedRef=None,
):
    recordedKeys = set()
    for ev in events:
        if ev.get("type") in ("enqueue", "solved") and ev.get("stateKey"):
            recordedKeys.add(ev["stateKey"])

    toAdd = []
    walkCube = copyCube(startCube)
    parentKey = getStateKey(walkCube)
    if parentKey not in recordedKeys:
        toAdd.append(("enqueue", parentKey, None, None, 0))
        recordedKeys.add(parentKey)

    total = len(solutionMoves)
    for idx, move in enumerate(solutionMoves):
        applyMove(walkCube, move)
        currKey = getStateKey(walkCube)
        isGoal = idx == total - 1
        if isGoal:
            toAdd.append(("solved", currKey, parentKey, move, idx + 1))
        elif currKey not in recordedKeys:
            toAdd.append(("enqueue", currKey, parentKey, move, idx + 1))
            recordedKeys.add(currKey)
        parentKey = currKey

    # Keep total event count within MAX_RECORDED_EVENTS while preserving the winning path
    overflow = len(events) + len(toAdd) - MAX_RECORDED_EVENTS
    if overflow > 0:
        if truncatedRef is not None:
            truncatedRef[0] = True
        del events[max(1, len(events) - overflow):]

    for evType, stateKey, pKey, move, depth in toAdd:
        addBfsEvent(
            events,
            evType,
            stateKey,
            pKey,
            move,
            depth,
            queueSize,
            visitedSize,
            side=side,
            force=True,
            truncatedRef=truncatedRef,
        )


# Solve a cube using Breadth-First Search (BFS) with Queue, HashTable, and Search Tree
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
            "truncated": False,
        }

    allowedMoves = getAllowedMoves(size)
    moveTable = buildBfsMoveTable(size, allowedMoves)
    faceRanges = getFaceRanges(size)
    faceArea = size * size

    rootState = cubeToTuple(workCube)
    rootKey = tupleToStateKey(rootState)
    root = TreeNode(rootState)
    queue = Queue()
    queue.enqueue(root)

    # Track already-seen cube states in our custom HashTable
    visited = HashTable(capacity=4096)
    visited.add(rootState)
    events = []
    truncated = [False]
    addBfsEvent(events, "enqueue", rootKey, None, None, 0, queue.getSize(), visited.getSize(), truncatedRef=truncated)
    explored = 1

    while not queue.isEmpty():
        currentNode = queue.dequeue()
        currState = currentNode.state
        recordEvents = len(events) < MAX_RECORDED_EVENTS
        currentKey = tupleToStateKey(currState) if recordEvents else None

        if recordEvents:
            parentKey = None if currentNode.parent is None else tupleToStateKey(currentNode.parent.state)
            addBfsEvent(
                events,
                "dequeue",
                currentKey,
                parentKey,
                currentNode.move,
                currentNode.depth,
                queue.getSize(),
                visited.getSize(),
                truncatedRef=truncated,
            )
        else:
            truncated[0] = True

        for move, applier in moveTable[currentNode.move]:
            # Stop cleanly if we hit the time or state budget
            if maxSeconds <= 0 or (explored & 255) == 0:
                if (time.perf_counter() - startTime) >= maxSeconds:
                    elapsed = round(time.perf_counter() - startTime, 6)
                    if currentKey is None:
                        currentKey = tupleToStateKey(currState)
                    addBfsEvent(events, "limit", currentKey, None, move, currentNode.depth, queue.getSize(), visited.getSize(), truncatedRef=truncated)
                    return {
                        "moves": [],
                        "events": events,
                        "explored": explored,
                        "seconds": elapsed,
                        "status": "time_limit",
                        "method": "bfs",
                        "truncated": truncated[0],
                    }

            if explored >= maxStates:
                elapsed = round(time.perf_counter() - startTime, 6)
                if currentKey is None:
                    currentKey = tupleToStateKey(currState)
                addBfsEvent(events, "limit", currentKey, None, move, currentNode.depth, queue.getSize(), visited.getSize(), truncatedRef=truncated)
                return {
                    "moves": [],
                    "events": events,
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "state_limit",
                    "method": "bfs",
                    "truncated": truncated[0],
                }

            nextState = applier(currState)

            if visited.contains(nextState):
                if len(events) < MAX_RECORDED_EVENTS:
                    if currentKey is None:
                        currentKey = tupleToStateKey(currState)
                    addBfsEvent(
                        events,
                        "skip",
                        tupleToStateKey(nextState),
                        currentKey,
                        move,
                        currentNode.depth + 1,
                        queue.getSize(),
                        visited.getSize(),
                        truncatedRef=truncated,
                    )
                else:
                    truncated[0] = True
                continue

            visited.add(nextState)
            explored += 1
            childNode = currentNode.addChild(nextState, move)

            if isSolvedTuple(nextState, faceRanges, faceArea):
                solutionMoves = rebuildPath(childNode)
                appendSolutionPathEvents(
                    events,
                    workCube,
                    solutionMoves,
                    queue.getSize(),
                    visited.getSize(),
                    truncatedRef=truncated,
                )
                elapsed = round(time.perf_counter() - startTime, 6)
                return {
                    "moves": solutionMoves,
                    "events": events,
                    "explored": explored,
                    "seconds": elapsed,
                    "status": "solved",
                    "method": "bfs",
                    "truncated": truncated[0],
                }

            queue.enqueue(childNode)
            if len(events) < MAX_RECORDED_EVENTS:
                if currentKey is None:
                    currentKey = tupleToStateKey(currState)
                addBfsEvent(
                    events,
                    "enqueue",
                    tupleToStateKey(nextState),
                    currentKey,
                    move,
                    childNode.depth,
                    queue.getSize(),
                    visited.getSize(),
                    truncatedRef=truncated,
                )
            else:
                truncated[0] = True

    elapsed = round(time.perf_counter() - startTime, 6)
    return {
        "moves": [],
        "events": events,
        "explored": explored,
        "seconds": elapsed,
        "status": "not_found",
        "method": "bfs",
        "truncated": truncated[0],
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
    assert res1["truncated"] is False
    assert len(res2["events"]) == MAX_RECORDED_EVENTS
    assert res2["truncated"] is True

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

    # Fixed-corner 2x2 goal check (standard solved, U/R/F scrambled, and whole-cube rotated)
    standard2 = createSolvedCube(2)
    assert build2x2GoalFromFixedCorner(standard2) == standard2

    urfScrambled = copyCube(standard2)
    applyMoves(urfScrambled, "U R F' U2 R'")
    assert build2x2GoalFromFixedCorner(urfScrambled) == standard2

    # Turning D changes the back-bottom-left corner, so the goal rotates to match it
    rotated2 = createSolvedCube(2)
    applyMoves(rotated2, "D U'")
    expectedGoal = build2x2GoalFromFixedCorner(rotated2)
    assert isSolved(expectedGoal)
    assert expectedGoal["D"][1][0] == rotated2["D"][1][0]
    assert expectedGoal["B"][1][1] == rotated2["B"][1][1]
    assert expectedGoal["L"][1][0] == rotated2["L"][1][0]

    # Two-way BFS meeting + joined path check on a 6-move and full 20-move 2x2 scramble
    deep2 = createSolvedCube(2)
    applyMoves(deep2, "R U F' R' U2 F")
    twoWayRes = solveTwoWayBfs(deep2)
    assert twoWayRes["status"] == "solved"
    assert twoWayRes["method"] == "two_way_bfs"
    assert len(twoWayRes["moves"]) > 0
    checkDeep = copyCube(deep2)
    for move in twoWayRes["moves"]:
        applyMove(checkDeep, move)
    assert isSolved(checkDeep)

    # Full 20-move scramble using all faces (fixed-corner goal handles rotated DBL corner)
    from backend.scramble import scrambleCube

    fullScrambleCube, _ = scrambleCube(2, length=20, seed=7)
    fullRes = solveTwoWayBfs(fullScrambleCube)
    assert fullRes["status"] == "solved"
    checkFull = copyCube(fullScrambleCube)
    for move in fullRes["moves"]:
        applyMove(checkFull, move)
    assert isSolved(checkFull)
    fullSides = {ev.get("side") for ev in fullRes["events"] if ev.get("side")}
    assert fullSides == {"forward", "backward"}
    assert fullRes["truncated"] is True

    shortTwoWay = solveTwoWayBfs(oneMoveCube)
    assert shortTwoWay["status"] == "solved"
    assert shortTwoWay["truncated"] is False
    shortSides = {ev.get("side") for ev in shortTwoWay["events"] if ev.get("side")}
    assert shortSides == {"forward", "backward"}

    print(
        "BFS and Two-Way BFS joined-path checks OK (20-move solve:",
        len(fullRes["moves"]),
        "moves, explored:",
        fullRes["explored"],
        ")",
    )
