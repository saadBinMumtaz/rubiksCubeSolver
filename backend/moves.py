from backend.cube import createSolvedCube, getCubeSize, rotateFaceClockwise


# Helper functions to read and write rows and columns
def getRow(face, rowIndex):
    row = []
    for col in range(len(face)):
        row.append(face[rowIndex][col])
    return row


def setRow(face, rowIndex, values):
    for col in range(len(face)):
        face[rowIndex][col] = values[col]


def getCol(face, colIndex):
    col = []
    for row in range(len(face)):
        col.append(face[row][colIndex])
    return col


def setCol(face, colIndex, values):
    for row in range(len(face)):
        face[row][colIndex] = values[row]


def reverseList(items):
    result = []
    for i in range(len(items) - 1, -1, -1):
        result.append(items[i])
    return result


# Turn U face clockwise
def turnU(cube):
    cube["U"] = rotateFaceClockwise(cube["U"])

    topF = getRow(cube["F"], 0)
    topR = getRow(cube["R"], 0)
    topB = getRow(cube["B"], 0)
    topL = getRow(cube["L"], 0)

    setRow(cube["F"], 0, topR)
    setRow(cube["R"], 0, topB)
    setRow(cube["B"], 0, topL)
    setRow(cube["L"], 0, topF)


# Turn R face clockwise
def turnR(cube):
    last = getCubeSize(cube) - 1
    cube["R"] = rotateFaceClockwise(cube["R"])

    rightF = getCol(cube["F"], last)
    rightU = getCol(cube["U"], last)
    leftB = getCol(cube["B"], 0)
    rightD = getCol(cube["D"], last)

    setCol(cube["U"], last, rightF)
    setCol(cube["B"], 0, reverseList(rightU))
    setCol(cube["D"], last, reverseList(leftB))
    setCol(cube["F"], last, rightD)


# Turn F face clockwise
def turnF(cube):
    last = getCubeSize(cube) - 1
    cube["F"] = rotateFaceClockwise(cube["F"])

    bottomU = getRow(cube["U"], last)
    leftR = getCol(cube["R"], 0)
    topD = getRow(cube["D"], 0)
    rightL = getCol(cube["L"], last)

    setCol(cube["R"], 0, bottomU)
    setRow(cube["D"], 0, reverseList(leftR))
    setCol(cube["L"], last, topD)
    setRow(cube["U"], last, reverseList(rightL))


# Turn D face clockwise
def turnD(cube):
    last = getCubeSize(cube) - 1
    cube["D"] = rotateFaceClockwise(cube["D"])

    bottomF = getRow(cube["F"], last)
    bottomR = getRow(cube["R"], last)
    bottomB = getRow(cube["B"], last)
    bottomL = getRow(cube["L"], last)

    setRow(cube["R"], last, bottomF)
    setRow(cube["B"], last, bottomR)
    setRow(cube["L"], last, bottomB)
    setRow(cube["F"], last, bottomL)


# Turn L face clockwise
def turnL(cube):
    last = getCubeSize(cube) - 1
    cube["L"] = rotateFaceClockwise(cube["L"])

    leftU = getCol(cube["U"], 0)
    leftF = getCol(cube["F"], 0)
    leftD = getCol(cube["D"], 0)
    rightB = getCol(cube["B"], last)

    setCol(cube["F"], 0, leftU)
    setCol(cube["D"], 0, leftF)
    setCol(cube["B"], last, reverseList(leftD))
    setCol(cube["U"], 0, reverseList(rightB))


# Turn B face clockwise
def turnB(cube):
    last = getCubeSize(cube) - 1
    cube["B"] = rotateFaceClockwise(cube["B"])

    topU = getRow(cube["U"], 0)
    rightR = getCol(cube["R"], last)
    bottomD = getRow(cube["D"], last)
    leftL = getCol(cube["L"], 0)

    setRow(cube["U"], 0, rightR)
    setCol(cube["R"], last, reverseList(bottomD))
    setRow(cube["D"], last, leftL)
    setCol(cube["L"], 0, reverseList(topU))


OUTER_TURNS = {
    "U": turnU,
    "R": turnR,
    "F": turnF,
    "D": turnD,
    "L": turnL,
    "B": turnB,
}


# Apply an outer turn: "" for normal, "'" for prime, "2" for half turn
def applyOuterTurn(cube, face, suffix=""):
    if face not in OUTER_TURNS:
        raise ValueError("Invalid face: " + face)

    times = getTurnTimes(suffix)
    turnFn = OUTER_TURNS[face]
    for step in range(times):
        turnFn(cube)


def getTurnTimes(suffix):
    if suffix == "":
        return 1
    elif suffix == "2":
        return 2
    elif suffix == "'":
        return 3
    else:
        raise ValueError("Invalid suffix: " + suffix)


# Turn one inner slice clockwise (layer 2 is the second layer from that face)
def turnInnerSliceOnce(cube, face, layer):
    n = getCubeSize(cube)
    depth = layer - 1
    opp = n - 1 - depth

    if face == "U":
        rowF = getRow(cube["F"], depth)
        rowR = getRow(cube["R"], depth)
        rowB = getRow(cube["B"], depth)
        rowL = getRow(cube["L"], depth)

        setRow(cube["F"], depth, rowR)
        setRow(cube["R"], depth, rowB)
        setRow(cube["B"], depth, rowL)
        setRow(cube["L"], depth, rowF)

    elif face == "D":
        rowF = getRow(cube["F"], opp)
        rowR = getRow(cube["R"], opp)
        rowB = getRow(cube["B"], opp)
        rowL = getRow(cube["L"], opp)

        setRow(cube["R"], opp, rowF)
        setRow(cube["B"], opp, rowR)
        setRow(cube["L"], opp, rowB)
        setRow(cube["F"], opp, rowL)

    elif face == "R":
        colF = getCol(cube["F"], opp)
        colU = getCol(cube["U"], opp)
        colB = getCol(cube["B"], depth)
        colD = getCol(cube["D"], opp)

        setCol(cube["U"], opp, colF)
        setCol(cube["B"], depth, reverseList(colU))
        setCol(cube["D"], opp, reverseList(colB))
        setCol(cube["F"], opp, colD)

    elif face == "L":
        colU = getCol(cube["U"], depth)
        colF = getCol(cube["F"], depth)
        colD = getCol(cube["D"], depth)
        colB = getCol(cube["B"], opp)

        setCol(cube["F"], depth, colU)
        setCol(cube["D"], depth, colF)
        setCol(cube["B"], opp, reverseList(colD))
        setCol(cube["U"], depth, reverseList(colB))

    elif face == "F":
        rowU = getRow(cube["U"], opp)
        colR = getCol(cube["R"], depth)
        rowD = getRow(cube["D"], depth)
        colL = getCol(cube["L"], opp)

        setCol(cube["R"], depth, rowU)
        setRow(cube["D"], depth, reverseList(colR))
        setCol(cube["L"], opp, rowD)
        setRow(cube["U"], opp, reverseList(colL))

    elif face == "B":
        rowU = getRow(cube["U"], depth)
        colR = getCol(cube["R"], opp)
        rowD = getRow(cube["D"], opp)
        colL = getCol(cube["L"], depth)

        setRow(cube["U"], depth, colR)
        setCol(cube["R"], opp, reverseList(rowD))
        setRow(cube["D"], opp, colL)
        setCol(cube["L"], depth, reverseList(rowU))


# Apply an inner layer turn like 2R, 2R', 2R2
def applyInnerTurn(cube, face, layer=2, suffix=""):
    n = getCubeSize(cube)
    if face not in OUTER_TURNS:
        raise ValueError("Invalid face: " + face)
    if layer < 2 or layer > n - 1:
        raise ValueError("Invalid inner layer for this cube size")

    times = getTurnTimes(suffix)
    for step in range(times):
        turnInnerSliceOnce(cube, face, layer)


# Read a move string like "R", "R'", "R2", or "2R"
def parseMove(moveText):
    text = moveText.strip()
    if text == "":
        raise ValueError("Empty move")

    if text[0].isdigit():
        layer = int(text[0])
        rest = text[1:]
    else:
        layer = 1
        rest = text

    if len(rest) == 0:
        raise ValueError("Invalid move: " + moveText)

    face = rest[0]
    suffix = rest[1:]

    if face not in OUTER_TURNS:
        raise ValueError("Invalid face in move: " + moveText)
    if suffix not in ["", "'", "2"]:
        raise ValueError("Invalid suffix in move: " + moveText)

    return layer, face, suffix


# Return the inverse of a move string (e.g. "R" -> "R'", "R'" -> "R", "R2" -> "R2")
def getInverseMove(moveText):
    layer, face, suffix = parseMove(moveText)
    prefix = "" if layer == 1 else str(layer)

    if suffix == "":
        newSuffix = "'"
    elif suffix == "'":
        newSuffix = ""
    else:
        newSuffix = "2"

    return prefix + face + newSuffix


# Apply one move string to the cube
def applyMove(cube, moveText):
    layer, face, suffix = parseMove(moveText)
    if layer == 1:
        applyOuterTurn(cube, face, suffix)
    else:
        applyInnerTurn(cube, face, layer, suffix)


# Apply a space-separated list of moves like "R U R' U'"
def applyMoves(cube, movesText):
    moveList = movesText.split()
    for move in moveList:
        applyMove(cube, move)


if __name__ == "__main__":
    allTurns = [turnU, turnR, turnF, turnD, turnL, turnB]

    for n in [2, 3, 4, 5]:
        for turnFn in allTurns:
            cube = createSolvedCube(n)
            solved = createSolvedCube(n)
            for step in range(4):
                turnFn(cube)
            assert cube == solved

    for face in OUTER_TURNS:
        cube = createSolvedCube(3)
        solved = createSolvedCube(3)

        applyOuterTurn(cube, face, "")
        applyOuterTurn(cube, face, "'")
        assert cube == solved

        applyOuterTurn(cube, face, "2")
        applyOuterTurn(cube, face, "2")
        assert cube == solved

    for n in [4, 5]:
        for face in OUTER_TURNS:
            cube = createSolvedCube(n)
            solved = createSolvedCube(n)

            applyInnerTurn(cube, face, 2, "")
            assert cube[face] == solved[face]
            applyInnerTurn(cube, face, 2, "'")
            assert cube == solved

            applyInnerTurn(cube, face, 2, "2")
            applyInnerTurn(cube, face, 2, "2")
            assert cube == solved

    # Check move parser on outer and inner moves
    assert parseMove("R") == (1, "R", "")
    assert parseMove("R'") == (1, "R", "'")
    assert parseMove("R2") == (1, "R", "2")
    assert parseMove("2R") == (2, "R", "")
    assert parseMove("2U'") == (2, "U", "'")

    cube3 = createSolvedCube(3)
    solved3 = createSolvedCube(3)
    for step in range(6):
        applyMoves(cube3, "R U R' U'")
    assert cube3 == solved3

    cube4 = createSolvedCube(4)
    solved4 = createSolvedCube(4)
    applyMoves(cube4, "R 2R U2 2U' 2U U2 2R' R'")
    assert cube4 == solved4

    # Check move inverse for outer and inner moves
    assert getInverseMove("R") == "R'"
    assert getInverseMove("R'") == "R"
    assert getInverseMove("R2") == "R2"
    assert getInverseMove("2U") == "2U'"
    assert getInverseMove("2U'") == "2U"
    assert getInverseMove("2F2") == "2F2"

    for testMove in ["U", "R'", "F2", "2R", "2D'", "2L2"]:
        cubeCheck = createSolvedCube(4)
        applyMove(cubeCheck, testMove)
        applyMove(cubeCheck, getInverseMove(testMove))
        assert cubeCheck == solved4

    print("All moves and parser checks OK")
