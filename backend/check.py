from backend.cube import createSolvedCube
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


if __name__ == "__main__":
    checkReverseAllSizes()
