# Face order: Up, Right, Front, Down, Left, Back
FACE_ORDER = ["U", "R", "F", "D", "L", "B"]

FACE_COLORS = {
    "U": "W",
    "R": "R",
    "F": "G",
    "D": "Y",
    "L": "O",
    "B": "B",
}


# Make an empty N x N grid
def makeEmptyGrid(size):
    grid = []
    for r in range(size):
        row = []
        for c in range(size):
            row.append("")
        grid.append(row)
    return grid


# Make a solved N x N cube
def createSolvedCube(size=3):
    if size < 2:
        raise ValueError("Cube size must be at least 2")

    cube = {}
    for face in FACE_ORDER:
        color = FACE_COLORS[face]
        grid = []
        for r in range(size):
            row = []
            for c in range(size):
                row.append(color)
            grid.append(row)
        cube[face] = grid

    return cube


def getCubeSize(cube):
    return len(cube["U"])


# Turn face 90 degrees clockwise
def rotateFaceClockwise(face):
    size = len(face)
    rotated = makeEmptyGrid(size)

    for row in range(size):
        for col in range(size):
            rotated[col][size - 1 - row] = face[row][col]

    return rotated


# Turn face 90 degrees counter-clockwise
def rotateFaceCounterClockwise(face):
    size = len(face)
    rotated = makeEmptyGrid(size)

    for row in range(size):
        for col in range(size):
            rotated[size - 1 - col][row] = face[row][col]

    return rotated


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        cube = createSolvedCube(n)
        assert list(cube.keys()) == FACE_ORDER
        assert getCubeSize(cube) == n
        for face in FACE_ORDER:
            assert len(cube[face]) == n
            for row in cube[face]:
                assert len(row) == n
                for cell in row:
                    assert cell == FACE_COLORS[face]
        print(f"Solved {n}x{n} cube OK: U={cube['U'][0]}")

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

    turned = sampleFace
    for step in range(4):
        turned = rotateFaceClockwise(turned)
    assert turned == sampleFace
    print("Face rotation checks OK")
