from backend.bfs import solveBfs
from backend.moves import applyMove
from backend.scramble import scrambleCube
from backend.state import copyCube, isSolved


# Run BFS on short scrambles for 2x2, 3x3, 4x4, and 5x5 cubes
def runShortScrambleChecks():
    cases = [
        (2, 3),
        (3, 3),
        (4, 2),
        (5, 2),
    ]

    for size, length in cases:
        cube, scramble = scrambleCube(size, length=length, seed=42)
        result = solveBfs(cube)

        assert result["method"] == "bfs"
        assert result["status"] == "solved", f"Expected solved for {size}x{size}, got {result['status']}"
        assert len(result["moves"]) <= length

        checkCube = copyCube(cube)
        for move in result["moves"]:
            applyMove(checkCube, move)
        assert isSolved(checkCube), f"Moves did not solve {size}x{size} cube"

        print(
            f"{size}x{size} (scramble={length}): solved in {len(result['moves'])} moves, "
            f"explored={result['explored']}, time={result['seconds']}s"
        )

    # Confirm BFS stops cleanly at a small state limit on a deeper 3x3 scramble
    hardCube, _ = scrambleCube(3, length=10, seed=99)
    limitResult = solveBfs(hardCube, maxStates=40)
    assert limitResult["status"] == "state_limit"
    assert limitResult["moves"] == []
    print(f"Limit check OK: status={limitResult['status']}, explored={limitResult['explored']}")


if __name__ == "__main__":
    runShortScrambleChecks()
    print("All BFS short scramble checks OK")
