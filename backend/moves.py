from backend.cube import createSolvedCube, getCubeSize, rotateFaceClockwise


# Turn U face clockwise
def turnU(cube):
    cube["U"] = rotateFaceClockwise(cube["U"])

    temp = cube["F"][0][:]
    cube["F"][0] = cube["R"][0][:]
    cube["R"][0] = cube["B"][0][:]
    cube["B"][0] = cube["L"][0][:]
    cube["L"][0] = temp


# Turn R face clockwise
def turnR(cube):
    n = getCubeSize(cube)
    last = n - 1
    cube["R"] = rotateFaceClockwise(cube["R"])

    temp = [cube["F"][i][last] for i in range(n)]
    for i in range(n):
        cube["F"][i][last] = cube["D"][i][last]
    for i in range(n):
        cube["D"][last - i][last] = cube["B"][i][0]
    for i in range(n):
        cube["B"][last - i][0] = cube["U"][i][last]
    for i in range(n):
        cube["U"][i][last] = temp[i]


# Turn F face clockwise
def turnF(cube):
    n = getCubeSize(cube)
    last = n - 1
    cube["F"] = rotateFaceClockwise(cube["F"])

    temp = cube["U"][last][:]
    for i in range(n):
        cube["U"][last][last - i] = cube["L"][i][last]
    for i in range(n):
        cube["L"][i][last] = cube["D"][0][i]
    for i in range(n):
        cube["D"][0][last - i] = cube["R"][i][0]
    for i in range(n):
        cube["R"][i][0] = temp[i]


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        for turnFn in [turnU, turnR, turnF]:
            cube = createSolvedCube(n)
            solved = createSolvedCube(n)
            for _ in range(4):
                turnFn(cube)
            assert cube == solved

    # (R U R' U') x 6 returns 3x3 to solved
    cube = createSolvedCube(3)
    solved = createSolvedCube(3)
    for _ in range(6):
        turnR(cube)
        turnU(cube)
        for _ in range(3):
            turnR(cube)
        for _ in range(3):
            turnU(cube)
    assert cube == solved

    # (F R) x 105 returns 3x3 to solved
    for _ in range(105):
        turnF(cube)
        turnR(cube)
    assert cube == solved

    print("U, R, F turn checks OK")
