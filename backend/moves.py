from backend.cube import createSolvedCube, rotateFaceClockwise


# Turn U face clockwise
def turnU(cube):
    cube["U"] = rotateFaceClockwise(cube["U"])

    temp = cube["F"][0][:]
    cube["F"][0] = cube["R"][0][:]
    cube["R"][0] = cube["B"][0][:]
    cube["B"][0] = cube["L"][0][:]
    cube["L"][0] = temp


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        cube = createSolvedCube(n)
        solved = createSolvedCube(n)

        turnU(cube)
        assert cube["F"][0] == ["R"] * n
        assert cube["L"][0] == ["G"] * n
        assert cube["B"][0] == ["O"] * n
        assert cube["R"][0] == ["B"] * n

        # 4 turns should return to solved
        for _ in range(3):
            turnU(cube)
        assert cube == solved

    print("U turn checks OK")
