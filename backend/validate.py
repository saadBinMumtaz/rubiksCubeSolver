from backend.cube import FACE_COLORS, FACE_ORDER, createSolvedCube
from backend.moves import applyMoves
from backend.scramble import scrambleCube
from backend.state import copyCube

VALID_COLORS = list(FACE_COLORS.values())

# Sticker coordinates (face, row, col) for each 2x2 corner in clockwise order
CORNER_POSITIONS = [
    (("U", 1, 1), ("R", 0, 0), ("F", 0, 1)),  # URF
    (("U", 1, 0), ("F", 0, 0), ("L", 0, 1)),  # UFL
    (("U", 0, 0), ("L", 0, 0), ("B", 0, 1)),  # ULB
    (("U", 0, 1), ("B", 0, 0), ("R", 0, 1)),  # UBR
    (("D", 0, 1), ("F", 1, 1), ("R", 1, 0)),  # DFR
    (("D", 0, 0), ("L", 1, 1), ("F", 1, 0)),  # DLF
    (("D", 1, 0), ("B", 1, 1), ("L", 1, 0)),  # DBL
    (("D", 1, 1), ("R", 1, 1), ("B", 1, 0)),  # DRB
]

# The 8 unique corner color sets on a standard solved 2x2 cube
EXPECTED_CORNERS = {
    frozenset(("W", "R", "G")),
    frozenset(("W", "G", "O")),
    frozenset(("W", "O", "B")),
    frozenset(("W", "B", "R")),
    frozenset(("Y", "G", "R")),
    frozenset(("Y", "O", "G")),
    frozenset(("Y", "B", "O")),
    frozenset(("Y", "R", "B")),
}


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


# Read the 3 sticker colors at each of the 8 corners of a 2x2 cube
def get2x2CornerColors(cube):
    corners = []
    for corner in CORNER_POSITIONS:
        triple = []
        for face, row, col in corner:
            triple.append(cube[face][row][col])
        corners.append(triple)
    return corners


# Check that a 2x2 cube has the exact 8 valid corner pieces with no duplicates
def check2x2CornerPieces(cube):
    ok, message = checkColorCounts(cube)
    if not ok:
        return False, message

    if len(cube["U"]) != 2:
        return False, "Corner piece check is only for 2x2 cubes"

    seen = set()
    for triple in get2x2CornerColors(cube):
        pieceSet = frozenset(triple)
        if len(pieceSet) != 3 or pieceSet not in EXPECTED_CORNERS:
            return False, f"Invalid corner piece colors: {''.join(triple)}"
        if pieceSet in seen:
            return False, f"Duplicate corner piece: {''.join(triple)}"
        seen.add(pieceSet)

    return True, "OK"


# Check that the sum of all 8 corner twists is a multiple of 3
def check2x2CornerTwist(cube):
    ok, message = check2x2CornerPieces(cube)
    if not ok:
        return False, message

    totalTwist = 0
    for triple in get2x2CornerColors(cube):
        twist = -1
        for i in range(3):
            if triple[i] in ("W", "Y"):
                twist = i
                break

        if twist == -1:
            return False, "Corner is missing a top/bottom color"

        totalTwist += twist

    if totalTwist % 3 != 0:
        return False, "2x2 corners have an invalid twist (unsolvable)"

    return True, "OK"


# Run all 2x2 validation checks (colors, corner pieces, and corner twist)
def validate2x2Cube(cube):
    return check2x2CornerTwist(cube)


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


# Read the 3 sticker colors at each of the 8 corners of a 2x2 cube
def get2x2CornerColors(cube):
    corners = []
    for corner in CORNER_POSITIONS:
        triple = []
        for face, row, col in corner:
            triple.append(cube[face][row][col])
        corners.append(triple)
    return corners


# Check that a 2x2 cube has the exact 8 valid corner pieces with no duplicates
def check2x2CornerPieces(cube):
    ok, message = checkColorCounts(cube)
    if not ok:
        return False, message

    if len(cube["U"]) != 2:
        return False, "Corner piece check is only for 2x2 cubes"

    seen = set()
    for triple in get2x2CornerColors(cube):
        pieceSet = frozenset(triple)
        if len(pieceSet) != 3 or pieceSet not in EXPECTED_CORNERS:
            return False, f"Invalid corner piece colors: {''.join(triple)}"
        if pieceSet in seen:
            return False, f"Duplicate corner piece: {''.join(triple)}"
        seen.add(pieceSet)

    return True, "OK"


# Check that the sum of all 8 corner twists is a multiple of 3
def check2x2CornerTwist(cube):
    ok, message = check2x2CornerPieces(cube)
    if not ok:
        return False, message

    totalTwist = 0
    for triple in get2x2CornerColors(cube):
        twist = -1
        for i in range(3):
            if triple[i] in ("W", "Y"):
                twist = i
                break

        if twist == -1:
            return False, "Corner is missing a top/bottom color"

        totalTwist += twist

    if totalTwist % 3 != 0:
        return False, "2x2 corners have an invalid twist (unsolvable)"

    return True, "OK"


# Run all 2x2 validation checks (colors, corner pieces, and corner twist)
def validate2x2Cube(cube):
    return check2x2CornerTwist(cube)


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

    # Check 2x2 corner pieces and twist across 50 random scrambles
    for seed in range(50):
        c2, _ = scrambleCube(2, length=20, seed=seed)
        ok, msg = validate2x2Cube(c2)
        assert ok, msg

    # Swapping two stickers from different corners keeps color counts valid but breaks corner pieces
    badPiece = createSolvedCube(2)
    badPiece["U"][1][1], badPiece["B"][0][1] = badPiece["B"][0][1], badPiece["U"][1][1]
    assert checkColorCounts(badPiece)[0] is True
    ok, msg = check2x2CornerPieces(badPiece)
    assert not ok and "Invalid corner piece" in msg

    # Twisting one corner in place keeps color counts and pieces valid, but fails twist check
    twisted = createSolvedCube(2)
    twisted["U"][1][1], twisted["R"][0][0], twisted["F"][0][1] = (
        twisted["F"][0][1],
        twisted["U"][1][1],
        twisted["R"][0][0],
    )
    assert checkColorCounts(twisted)[0] is True
    assert check2x2CornerPieces(twisted)[0] is True
    ok, msg = validate2x2Cube(twisted)
    assert not ok and "twist" in msg

    print("Color count, 2x2 corner piece, and twist checks OK")
