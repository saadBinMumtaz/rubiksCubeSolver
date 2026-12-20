from backend.cube import FACE_ORDER, createSolvedCube


# Make an independent copy of a cube so moves do not edit the original
def copyCube(cube):
    newCube = {}

    for face in FACE_ORDER:
        newGrid = []
        for row in cube[face]:
            # Copy each row list so changing one cell will not affect the source
            newGrid.append(list(row))
        newCube[face] = newGrid

    return newCube


# Turn a cube state into one flat string key for hashing and visited checks
def getStateKey(cube):
    parts = []

    for face in FACE_ORDER:
        for row in cube[face]:
            for color in row:
                parts.append(color)

    return "".join(parts)


# Check if every face has only one matching color across all its stickers
def isSolved(cube):
    for face in FACE_ORDER:
        grid = cube[face]
        target = grid[0][0]
        for row in grid:
            for color in row:
                if color != target:
                    return False

    return True


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        cube = createSolvedCube(n)
        copied = copyCube(cube)

        assert copied == cube
        assert copied is not cube
        assert copied["U"] is not cube["U"]
        assert copied["U"][0] is not cube["U"][0]

        # Changing the copy must not change the original cube
        copied["U"][0][0] = "X"
        assert cube["U"][0][0] == "W"
        assert getStateKey(copied) != getStateKey(cube)

        key = getStateKey(cube)
        assert len(key) == 6 * n * n
        assert key == getStateKey(createSolvedCube(n))

    # Quick check with real face turns from backend.moves
    from backend.moves import turnR, turnU

    testCube = createSolvedCube(3)
    solvedKey = getStateKey(testCube)
    assert isSolved(testCube) is True
    turnU(testCube)
    assert getStateKey(testCube) != solvedKey
    assert isSolved(testCube) is False
    for step in range(3):
        turnU(testCube)
    assert getStateKey(testCube) == solvedKey
    assert isSolved(testCube) is True

    # Check solved detection across sizes and with a single wrong sticker
    for n in [2, 3, 4, 5]:
        solvedCube = createSolvedCube(n)
        assert isSolved(solvedCube) is True
        broken = copyCube(solvedCube)
        broken["F"][0][0] = "Z"
        assert isSolved(broken) is False

    turnCube = createSolvedCube(3)
    turnR(turnCube)
    assert isSolved(turnCube) is False
    for step in range(3):
        turnR(turnCube)
    assert isSolved(turnCube) is True

    print("Cube copy, state key, and solved checks OK")
