# Standard face order agreed for CubeMaster: Up, Right, Front, Down, Left, Back
FACE_ORDER = ["U", "R", "F", "D", "L", "B"]

# Default colour letter for each face on a solved cube
FACE_COLORS = {
    "U": "W",  # White
    "R": "R",  # Red
    "F": "G",  # Green
    "D": "Y",  # Yellow
    "L": "O",  # Orange
    "B": "B",  # Blue
}


def createSolvedCube(size=3):
    """Create a solved N x N cube where each face is a 2D list of colour letters."""
    if size < 2:
        raise ValueError("Cube size must be at least 2")

    cube = {}
    for face in FACE_ORDER:
        color = FACE_COLORS[face]
        # Build an N x N 2D array filled with the face's colour
        grid = []
        for _ in range(size):
            row = [color] * size
            grid.append(row)
        cube[face] = grid

    return cube


def getCubeSize(cube):
    """Return the dimension N of an N x N cube."""
    return len(cube["U"])


def rotateFaceClockwise(face):
    """Rotate an N x N 2D face grid 90 degrees clockwise and return a new grid."""
    size = len(face)
    # Create an empty N x N grid
    rotated = [[""] * size for _ in range(size)]

    for row in range(size):
        for col in range(size):
            # Old (row, col) moves to (col, size - 1 - row)
            rotated[col][size - 1 - row] = face[row][col]

    return rotated


def rotateFaceCounterClockwise(face):
    """Rotate an N x N 2D face grid 90 degrees counter-clockwise and return a new grid."""
    size = len(face)
    # Create an empty N x N grid
    rotated = [[""] * size for _ in range(size)]

    for row in range(size):
        for col in range(size):
            # Old (row, col) moves to (size - 1 - col, row)
            rotated[size - 1 - col][row] = face[row][col]

    return rotated


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        cube = createSolvedCube(n)
        assert list(cube.keys()) == FACE_ORDER
        assert getCubeSize(cube) == n
        for face in FACE_ORDER:
            assert len(cube[face]) == n
            assert all(len(row) == n for row in cube[face])
            assert all(cell == FACE_COLORS[face] for row in cube[face] for cell in row)
        print(f"Solved {n}x{n} cube OK: U={cube['U'][0]}")

    # Check 3x3 face rotation clockwise and counter-clockwise
    sampleFace = [
        ["1", "2", "3"],
        ["4", "5", "6"],
        ["7", "8", "9"],
    ]
    cw = rotateFaceClockwise(sampleFace)
    assert cw == [
        ["7", "4", "1"],
        ["8", "5", "2"],
        ["9", "6", "3"],
    ]
    assert rotateFaceCounterClockwise(cw) == sampleFace

    # Four clockwise turns should return the original face
    turned = sampleFace
    for _ in range(4):
        turned = rotateFaceClockwise(turned)
    assert turned == sampleFace
    print("Face rotation checks OK")
