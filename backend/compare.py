from backend.bfs import solveTwoWayBfs
from backend.cube import createSolvedCube, getCubeSize
from backend.dfs2x2 import solveDfs2x2
from backend.dfs3x3 import solveDfs3x3
from backend.kociemba import solveKociemba
from backend.moves import applyMoves
from backend.reverse import solveReverse
from backend.state import copyCube, isSolved

# Maximum scramble + manual moves for 3x3 Two-Way BFS and 3x3 IDA* DFS (100/100 verified <= 10s)
LEARN_3X3_MAX_MOVES = 8


# Display label for each solver method in comparison tables and charts
def getSolverLabel(method):
    if method == "two_way_bfs":
        return "Two-way BFS"
    if method == "full_solve":
        return "Full Solve"
    if method == "reverse":
        return "Undo scramble (not a search)"
    if method == "dfs":
        return "DFS (IDA*)"
    return method.upper()


# Build a clean zero-move solved response when the cube is already solved
def buildAlreadySolvedResult(method):
    return {
        "moves": [],
        "events": [],
        "explored": 1,
        "seconds": 0.0,
        "status": "solved",
        "method": method,
        "alreadySolved": True,
        "truncated": False,
    }


# Build a skipped row for solvers that should not run on an over-limit or unsupported cube
def buildSkippedResult(method, message):
    return {
        "moves": [],
        "events": [],
        "explored": 0,
        "seconds": 0.0,
        "status": "skipped",
        "message": message,
        "method": method,
        "truncated": False,
    }


# Extract the key metrics from one solver response for tables and charts
def buildSummaryRow(result):
    isSkipped = result.get("status") == "skipped"
    return {
        "method": result["method"],
        "label": getSolverLabel(result["method"]),
        "status": result["status"],
        "message": result.get("message", ""),
        "moveCount": None if isSkipped else len(result["moves"]),
        "explored": None if isSkipped else result["explored"],
        "seconds": None if isSkipped else result["seconds"],
        "truncated": bool(result.get("truncated", False)),
    }


# Run only capable solvers on copies of the same cube; mark over-limit solvers as skipped
def compareSolvers(
    cube,
    historyMoves=None,
    maxDepth=None,
    maxSeconds=10.0,
    maxStates=250000,
):
    size = getCubeSize(cube)
    movesHistory = list(historyMoves) if historyMoves is not None else []
    bfsMethodName = "two_way_bfs" if size in (2, 3) else "bfs"

    # Skip running searches when the cube is already in the solved state
    if isSolved(cube):
        results = {
            "bfs": buildAlreadySolvedResult(bfsMethodName),
            "dfs": buildAlreadySolvedResult("dfs"),
            "reverse": buildAlreadySolvedResult("reverse"),
        }
        summary = [
            buildSummaryRow(results["bfs"]),
            buildSummaryRow(results["dfs"]),
            buildSummaryRow(results["reverse"]),
        ]
        if size == 3:
            results["full_solve"] = buildAlreadySolvedResult("full_solve")
            summary.append(buildSummaryRow(results["full_solve"]))
        return {
            "size": size,
            "alreadySolved": True,
            "message": "Cube is already solved",
            "results": results,
            "summary": summary,
        }

    if size == 2:
        bfsResult = solveTwoWayBfs(copyCube(cube), maxSeconds=max(maxSeconds, 10.0), maxStates=maxStates)
        dfsResult = solveDfs2x2(copyCube(cube), maxSeconds=max(maxSeconds, 10.0))
    elif size == 3:
        overLimit = len(movesHistory) > LEARN_3X3_MAX_MOVES
        if overLimit:
            skipMsg = f"Not run: over {LEARN_3X3_MAX_MOVES} moves"
            bfsResult = buildSkippedResult("two_way_bfs", skipMsg)
            dfsResult = buildSkippedResult("dfs", skipMsg)
        else:
            depthCap = maxDepth if maxDepth is not None else LEARN_3X3_MAX_MOVES
            bfsResult = solveTwoWayBfs(
                copyCube(cube),
                maxSeconds=max(maxSeconds, 10.0),
                maxStates=maxStates,
            )
            dfsResult = solveDfs3x3(
                copyCube(cube),
                maxDepth=depthCap,
                maxSeconds=max(maxSeconds, 10.0),
            )
    else:
        skipMsg = f"Not supported on {size}x{size}"
        bfsResult = buildSkippedResult("bfs", skipMsg)
        dfsResult = buildSkippedResult("dfs", skipMsg)

    reverseResult = solveReverse(copyCube(cube), movesHistory)

    results = {
        "bfs": bfsResult,
        "dfs": dfsResult,
        "reverse": reverseResult,
    }

    summary = [
        buildSummaryRow(bfsResult),
        buildSummaryRow(dfsResult),
        buildSummaryRow(reverseResult),
    ]

    if size == 3:
        fullResult = solveKociemba(copyCube(cube), maxSeconds=max(maxSeconds, 10.0))
        results["full_solve"] = fullResult
        summary.append(buildSummaryRow(fullResult))

    return {
        "size": size,
        "alreadySolved": False,
        "message": "",
        "results": results,
        "summary": summary,
    }


if __name__ == "__main__":
    # 1. Short 3x3 scramble (<= 8 moves): all 4 solvers must solve
    cube3 = createSolvedCube(3)
    scramble3 = ["R", "U", "F'", "L2", "D", "B"]
    applyMoves(cube3, " ".join(scramble3))

    report3 = compareSolvers(cube3, historyMoves=scramble3)
    assert report3["size"] == 3
    assert set(report3["results"].keys()) == {"bfs", "dfs", "reverse", "full_solve"}
    assert len(report3["summary"]) == 4
    assert report3["summary"][0]["label"] == "Two-way BFS"
    assert report3["summary"][1]["label"] == "DFS (IDA*)"
    assert report3["summary"][3]["label"] == "Full Solve"
    for method in ["bfs", "dfs", "reverse", "full_solve"]:
        assert report3["results"][method]["status"] == "solved"

    # 2. 10-move 3x3 scramble (> 8 moves): BFS & DFS must be skipped cleanly, Full Solve & Reverse solved
    cube3Long = createSolvedCube(3)
    scramble3Long = ["R", "U", "F'", "L2", "D", "B", "R'", "U2", "F", "L"]
    applyMoves(cube3Long, " ".join(scramble3Long))
    report3Long = compareSolvers(cube3Long, historyMoves=scramble3Long)
    assert report3Long["results"]["bfs"]["status"] == "skipped"
    assert report3Long["results"]["bfs"]["message"] == f"Not run: over {LEARN_3X3_MAX_MOVES} moves"
    assert report3Long["results"]["dfs"]["status"] == "skipped"
    assert report3Long["results"]["dfs"]["message"] == f"Not run: over {LEARN_3X3_MAX_MOVES} moves"
    assert report3Long["results"]["full_solve"]["status"] == "solved"
    assert report3Long["results"]["reverse"]["status"] == "solved"

    # 3. 2x2 scramble: all 3 solvers solve
    cube2 = createSolvedCube(2)
    scramble2 = ["F", "R'", "U2", "F'", "R"]
    applyMoves(cube2, " ".join(scramble2))
    report2 = compareSolvers(cube2, historyMoves=scramble2)
    assert report2["results"]["bfs"]["method"] == "two_way_bfs"
    for method in ["bfs", "dfs", "reverse"]:
        assert report2["results"][method]["status"] == "solved"

    # 4. Already solved across all 4 sizes
    for n in [2, 3, 4, 5]:
        solvedReport = compareSolvers(createSolvedCube(n), historyMoves=["R", "R'"])
        assert solvedReport["alreadySolved"] is True
        for method in ["bfs", "dfs", "reverse"]:
            assert solvedReport["results"][method]["status"] == "solved"

    print("Compare solvers checks OK")
