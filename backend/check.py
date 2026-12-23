from backend.cube import createSolvedCube
from backend.dfs import solveDfs
from backend.moves import applyMove
from backend.reverse import solveReverse
from backend.scramble import getScrambleLimit, scrambleCube
from backend.state import copyCube, isSolved


# Verify that applying solution moves turns the scrambled cube back to solved
def verifySolution(scrambledCube, solutionMoves):
    testCube = copyCube(scrambledCube)
    for move in solutionMoves:
        applyMove(testCube, move)
    return isSolved(testCube)


# Test the Reverse solver across 2x2, 3x3, 4x4, and 5x5 cubes
def checkReverseAllSizes():
    sizes = [2, 3, 4, 5]

    for size in sizes:
        # 1. Already solved cube
        solved = createSolvedCube(size)
        emptyResult = solveReverse(solved, [])
        assert emptyResult["status"] == "solved"
        assert emptyResult["moves"] == []
        assert emptyResult["method"] == "reverse"

        # 2. Short, medium, and full-limit scrambles
        limit = getScrambleLimit(size)
        testLengths = [1, 5, limit]

        for length in testLengths:
            cube, scramble = scrambleCube(size, length=length, seed=size * 100 + length)
            result = solveReverse(cube, scramble)

            assert result["status"] == "solved"
            assert result["method"] == "reverse"
            assert len(result["moves"]) == length
            assert len(result["events"]) == length * 2
            assert result["events"][-1]["stack"] == []
            assert verifySolution(cube, result["moves"])

        # 3. Scramble plus extra manual moves
        cube, scramble = scrambleCube(size, length=6, seed=size * 999)
        extraMoves = ["R", "U'", "F2"] if size < 4 else ["R", "2R", "2U'", "F2"]
        fullHistory = list(scramble)
        for move in extraMoves:
            applyMove(cube, move)
            fullHistory.append(move)

        extraResult = solveReverse(cube, fullHistory)
        assert extraResult["status"] == "solved"
        assert len(extraResult["moves"]) == len(fullHistory)
        assert verifySolution(cube, extraResult["moves"])

        print(f"{size}x{size} Reverse solver OK (tested up to {limit} moves + extra turns)")

    print("All Reverse solver checks passed!")


# Test the DFS solver on short scrambles for 2x2, 3x3, 4x4, and 5x5 cubes
def checkDfsShortScrambles():
    testCases = [
        (2, [1, 2, 3]),
        (3, [1, 2, 3]),
        (4, [1, 2]),
        (5, [1, 2]),
    ]

    for size, lengths in testCases:
        for length in lengths:
            cube, scramble = scrambleCube(size, length=length, seed=size * 50 + length)
            result = solveDfs(cube, maxDepth=length)

            assert result["status"] == "solved"
            assert result["method"] == "dfs"
            assert len(result["moves"]) <= length
            assert len(result["events"]) > 0
            assert result["events"][-1]["type"] == "solved"
            assert verifySolution(cube, result["moves"])

        print(f"{size}x{size} DFS short scramble checks OK (lengths {lengths})")

    # Confirm DFS stops cleanly at the state limit on a deeper scramble
    deepCube, _ = scrambleCube(3, length=10, seed=123)
    limitResult = solveDfs(deepCube, maxDepth=4, maxStates=50)
    assert limitResult["status"] == "state_limit"
    assert limitResult["explored"] == 50

    print("All DFS short scramble checks passed!")


if __name__ == "__main__":
    checkReverseAllSizes()
    checkDfsShortScrambles()
