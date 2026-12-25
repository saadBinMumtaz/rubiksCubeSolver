from backend.bfs import solveBfs, solveTwoWayBfs
from backend.cube import createSolvedCube, getCubeSize
from backend.dfs import solveDfs
from backend.dfs2x2 import solveDfs2x2
from backend.kociemba import solveKociemba
from backend.moves import applyMoves
from backend.reverse import solveReverse
from backend.state import copyCube, isSolved


# Display label for each solver method in comparison tables and charts
def getSolverLabel(method):
    if method == "two_way_bfs":
        return "Two-way BFS"
    if method == "full_solve":
        return "Full Solve"
    if method == "reverse":
        return "Reverse"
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


# Extract the key metrics from one solver response for tables and charts
def buildSummaryRow(result):
    return {
        "method": result["method"],
        "label": getSolverLabel(result["method"]),
        "status": result["status"],
        "moveCount": len(result["moves"]),
        "explored": result["explored"],
        "seconds": result["seconds"],
        "truncated": bool(result.get("truncated", False)),
    }


# Run BFS, DFS, and Reverse on copies of the same cube and return all results
def compareSolvers(
    cube,
    historyMoves=None,
    maxDepth=None,
    maxSeconds=10.0,
    maxStates=200000,
):
    size = getCubeSize(cube)
    movesHistory = list(historyMoves) if historyMoves is not None else []

    bfsMethodName = "two_way_bfs" if size == 2 else "bfs"

    # Skip running searches when the cube is already in the solved state
    if isSolved(cube):
        results = {
            "bfs": buildAlreadySolvedResult(bfsMethodName),
            "dfs": buildAlreadySolvedResult("dfs"),
            "reverse": buildAlreadySolvedResult("reverse"),
        }
        return {
            "size": size,
            "alreadySolved": True,
            "message": "Cube is already solved",
            "results": results,
            "summary": [
                buildSummaryRow(results["bfs"]),
                buildSummaryRow(results["dfs"]),
                buildSummaryRow(results["reverse"]),
            ],
        }

    if size == 2:
        bfsResult = solveTwoWayBfs(copyCube(cube), maxSeconds=maxSeconds, maxStates=maxStates)
        dfsResult = solveDfs2x2(copyCube(cube), maxSeconds=maxSeconds, maxStates=maxStates)
    else:
        bfsResult = solveBfs(copyCube(cube), maxSeconds=maxSeconds, maxStates=maxStates)
        dfsResult = solveDfs(
            copyCube(cube),
            maxDepth=maxDepth,
            maxSeconds=maxSeconds,
            maxStates=maxStates,
        )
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
        fullResult = solveKociemba(copyCube(cube), maxSeconds=maxSeconds)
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
    # Compare all three solvers on a short 3x3 scramble
    cube3 = createSolvedCube(3)
    scramble3 = ["R", "U"]
    applyMoves(cube3, " ".join(scramble3))

    report3 = compareSolvers(cube3, historyMoves=scramble3, maxDepth=2)
    assert report3["size"] == 3
    assert set(report3["results"].keys()) == {"bfs", "dfs", "reverse", "full_solve"}
    assert len(report3["summary"]) == 4
    assert report3["summary"][0]["label"] == "BFS"
    assert report3["summary"][3]["label"] == "Full Solve"

    for method in ["bfs", "dfs", "reverse", "full_solve"]:
        assert report3["results"][method]["status"] == "solved"

    # Compare all three solvers on a 2x2 scramble (must use Two-way BFS for the BFS row)
    cube2 = createSolvedCube(2)
    scramble2 = ["F", "R'"]
    applyMoves(cube2, " ".join(scramble2))

    report2 = compareSolvers(cube2, historyMoves=scramble2, maxDepth=2)
    assert not report2["alreadySolved"]
    assert report2["results"]["bfs"]["method"] == "two_way_bfs"
    assert report2["summary"][0]["method"] == "two_way_bfs"
    assert report2["summary"][0]["label"] == "Two-way BFS"
    for method in ["bfs", "dfs", "reverse"]:
        assert report2["results"][method]["status"] == "solved"

    # Check already-solved cube handling across all 4 sizes
    for n in [2, 3, 4, 5]:
        solvedReport = compareSolvers(createSolvedCube(n), historyMoves=["R", "R'"])
        assert solvedReport["alreadySolved"] is True
        assert solvedReport["message"] == "Cube is already solved"
        if n == 2:
            assert solvedReport["summary"][0]["label"] == "Two-way BFS"
        for method in ["bfs", "dfs", "reverse"]:
            res = solvedReport["results"][method]
            assert res["status"] == "solved"
            assert res["moves"] == []
            assert res["explored"] == 1
            assert res["alreadySolved"] is True
            assert res["truncated"] is False

    print("Compare solvers checks OK")
