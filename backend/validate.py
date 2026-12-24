from backend.cube import FACE_COLORS, FACE_ORDER, createSolvedCube
from backend.moves import applyMoves
from backend.state import copyCube

VALID_COLORS = list(FACE_COLORS.values())


# Check that cube is a dict with all 6 faces of matching N x N grids
def checkCubeShape(cube):
    if not isinstance(cube, dict):
        return False, "Cube must be an object"

    for face in FACE_ORDER:
        if face not in cube or not isinstance(cube[face], list):
            return False, f"Missing face {face}"

    size = len(cube["U"])
    if size < 2:
        return False, "Cube size must be at least 2"

    for face in FACE_ORDER:
        grid = cube[face]
        if len(grid) != size:
            return False, f"Face {face} has wrong row count"
        for row in grid:
            if not isinstance(row, list) or len(row) != size:
                return False, f"Face {face} has wrong column count"

    return True, "OK"


# Check that only valid colors are used and each color appears N*N times
def checkColorCounts(cube):
    ok, message = checkCubeShape(cube)
    if not ok:
        return False, message

    size = len(cube["U"])
    expectedCount = size * size
    counts = {}
    for color in VALID_COLORS:
        counts[color] = 0

    for face in FACE_ORDER:
        for row in cube[face]:
            for color in row:
                if color not in counts:
                    return False, f"Unknown sticker color: {color}"
                counts[color] += 1

    for color in VALID_COLORS:
        if counts[color] != expectedCount:
            return (
                False,
                f"Color {color} appears {counts[color]} times (expected {expectedCount})",
            )

    return True, "OK"


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        cube = createSolvedCube(n)
        ok, msg = checkColorCounts(cube)
        assert ok, msg

    scrambled = createSolvedCube(2)
    applyMoves(scrambled, "R U F' R2")
    ok, msg = checkColorCounts(scrambled)
    assert ok, msg

    badCount = copyCube(scrambled)
    badCount["U"][0][0] = "R"
    ok, msg = checkColorCounts(badCount)
    assert not ok and "expected 4" in msg

    badColor = copyCube(scrambled)
    badColor["F"][1][1] = "Z"
    ok, msg = checkColorCounts(badColor)
    assert not ok and "Unknown sticker color" in msg

    print("Color count validation checks OK")
