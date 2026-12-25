from operator import itemgetter

from backend.cube import FACE_ORDER, createSolvedCube

# Cache precomputed C-level move permutation functions per (cubeSize, moveList)
_MOVE_APPLIER_CACHE = {}


# Make an independent copy of a cube so moves do not edit the original
def copyCube(cube):
    return {face: [list(row) for row in cube[face]] for face in FACE_ORDER}


# Turn a cube state into one flat string key for hashing and visited checks
def getStateKey(cube):
    return "".join(
        color
        for face in FACE_ORDER
        for row in cube[face]
        for color in row
    )


# Flatten a cube dict into a compact immutable tuple of 6*N*N stickers
def cubeToTuple(cube):
    return tuple(
        color
        for face in FACE_ORDER
        for row in cube[face]
        for color in row
    )


# Convert a compact state tuple back to a flat string key (used for recorded events)
def tupleToStateKey(stateTuple):
    return "".join(stateTuple)


# Precompute (start, end) slice boundaries for the 6 faces of an N x N cube
def getFaceRanges(size):
    area = size * size
    return tuple((i * area, (i + 1) * area) for i in range(6))


# Fast orientation-independent solved check on a compact state tuple
def isSolvedTuple(stateTuple, faceRanges, faceArea):
    for start, end in faceRanges:
        first = stateTuple[start]
        if stateTuple[start + 1] != first:
            return False
        if faceArea > 2 and stateTuple[start:end].count(first) != faceArea:
            return False
    return True


# Precompute C-level itemgetter permutation tables for every move in `moves`
def getMoveAppliers(size, moves):
    cacheKey = (size, tuple(moves))
    cached = _MOVE_APPLIER_CACHE.get(cacheKey)
    if cached is not None:
        return cached

    from backend.moves import applyMove

    # Build a numbered cube where each sticker holds its unique index 0..6*N*N-1
    numberedCube = {}
    idx = 0
    for face in FACE_ORDER:
        grid = []
        for _ in range(size):
            row = []
            for _ in range(size):
                row.append(idx)
                idx += 1
            grid.append(row)
        numberedCube[face] = grid

    appliers = {}
    for move in moves:
        testCube = copyCube(numberedCube)
        applyMove(testCube, move)
        perm = cubeToTuple(testCube)
        appliers[move] = itemgetter(*perm)

    _MOVE_APPLIER_CACHE[cacheKey] = appliers
    return appliers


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
