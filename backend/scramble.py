import random

from backend.cube import FACE_ORDER, createSolvedCube
from backend.moves import applyMove, getInverseMove, parseMove

# Maximum generated scramble length for each supported cube size
SCRAMBLE_LIMITS = {
    2: 20,
    3: 20,
    4: 40,
    5: 40,
}

DEFAULT_SCRAMBLE_LENGTHS = {
    2: 10,
    3: 15,
    4: 20,
    5: 25,
}

MOVE_SUFFIXES = ["", "'", "2"]


# Return the maximum allowed scramble length for a cube size
def getScrambleLimit(size):
    if size not in SCRAMBLE_LIMITS:
        raise ValueError("Cube size must be 2, 3, 4, or 5")
    return SCRAMBLE_LIMITS[size]


# Build the list of moves allowed for a given cube size
def getAllowedMoves(size):
    if size not in SCRAMBLE_LIMITS:
        raise ValueError("Cube size must be 2, 3, 4, or 5")

    moves = []
    for face in FACE_ORDER:
        for suffix in MOVE_SUFFIXES:
            moves.append(face + suffix)

    # Include second-layer inner turns for 4x4 and 5x5 cubes
    if size >= 4:
        for face in FACE_ORDER:
            for suffix in MOVE_SUFFIXES:
                moves.append("2" + face + suffix)

    return moves


# Generate a random scramble list within the size's length limit
def generateScramble(size, length=None, seed=None):
    limit = getScrambleLimit(size)

    if length is None:
        length = DEFAULT_SCRAMBLE_LENGTHS[size]

    if isinstance(length, bool) or not isinstance(length, int):
        raise ValueError("Scramble length must be an integer")
    if length < 1 or length > limit:
        raise ValueError("Scramble length must be between 1 and " + str(limit))

    rng = random.Random(seed)
    allowedMoves = getAllowedMoves(size)
    scramble = []
    lastKey = None

    while len(scramble) < length:
        move = rng.choice(allowedMoves)
        layer, face, _ = parseMove(move)
        moveKey = (layer, face)

        # Avoid turning the same layer and face twice in a row
        if moveKey == lastKey:
            continue

        scramble.append(move)
        lastKey = moveKey

    return scramble


# Create a new cube, scramble it, and return both the cube and move list
def scrambleCube(size, length=None, seed=None):
    cube = createSolvedCube(size)
    moves = generateScramble(size, length=length, seed=seed)
    for move in moves:
        applyMove(cube, move)
    return cube, moves


if __name__ == "__main__":
    for n in [2, 3, 4, 5]:
        limit = getScrambleLimit(n)
        cube, moves = scrambleCube(n, length=limit, seed=42)
        assert len(moves) == limit

        # Confirm no two consecutive moves turn the same layer and face
        for i in range(1, len(moves)):
            prevLayer, prevFace, _ = parseMove(moves[i - 1])
            currLayer, currFace, _ = parseMove(moves[i])
            assert (prevLayer, prevFace) != (currLayer, currFace)

        # Applying the inverse moves in reverse order should solve the cube
        for move in reversed(moves):
            applyMove(cube, getInverseMove(move))
        assert cube == createSolvedCube(n)

    # Confirm lengths above the limit are rejected
    for n, badLength in [(2, 21), (3, 21), (4, 41), (5, 41), (3, 0)]:
        try:
            generateScramble(n, length=badLength)
            raise AssertionError("Expected ValueError for invalid scramble length")
        except ValueError:
            pass

    print("Scramble checks OK")
