from flask import Flask, jsonify, request

from backend.bfs import solveBfs, solveTwoWayBfs
from backend.compare import LEARN_3X3_MAX_MOVES, compareSolvers
from backend.cube import FACE_ORDER, createSolvedCube
from backend.dfs import solveDfs
from backend.dfs2x2 import solveDfs2x2
from backend.dfs3x3 import solveDfs3x3
from backend.kociemba import solveKociemba
from backend.moves import applyMove, applyMoves
from backend.reverse import solveReverse
from backend.scramble import SCRAMBLE_LIMITS, generateScramble
from backend.state import copyCube, getStateKey, isSolved
from backend.validate import checkColorCounts, validate2x2Cube

# Supported cube sizes and solver methods in CubeMaster
ALLOWED_SIZES = [2, 3, 4, 5]
ALLOWED_SOLVERS = ["bfs", "dfs", "reverse", "full_solve"]
DEFAULT_INTERACTIVE_SECONDS = 4.0

# Create the Flask web server for CubeMaster
app = Flask(__name__)


# Read an optional timeout in seconds and clamp it to a safe interactive range
def parseMaxSeconds(data, defaultSeconds=DEFAULT_INTERACTIVE_SECONDS):
    raw = data.get("maxSeconds", defaultSeconds)
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        return defaultSeconds
    return max(0.5, min(float(raw), 15.0))


# Allow the React frontend (different port) to call this Flask API
@app.after_request
def addCorsHeaders(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


# Simple route to confirm the backend server is running
@app.route("/health", methods=["GET"])
def healthCheck():
    return jsonify({"status": "ok", "app": "CubeMaster"}), 200


# Create and return a solved cube of the requested size (2x2 to 5x5)
@app.route("/cube/new", methods=["POST"])
def createNewCube():
    data = request.get_json(silent=True) or {}
    size = data.get("size", 3)

    # Reject booleans (True/False count as ints in Python) and unsupported sizes
    if isinstance(size, bool) or not isinstance(size, int) or size not in ALLOWED_SIZES:
        return jsonify({"error": "Cube size must be 2, 3, 4, or 5"}), 400

    cube = createSolvedCube(size)
    return jsonify({
        "size": size,
        "cube": cube,
        "stateKey": getStateKey(cube),
        "solved": isSolved(cube),
    }), 200


# Check that a cube payload has all 6 faces with matching N x N grids
def isValidCubeShape(cube):
    if not isinstance(cube, dict):
        return False

    for face in FACE_ORDER:
        if face not in cube or not isinstance(cube[face], list):
            return False

    size = len(cube["U"])
    if size not in ALLOWED_SIZES:
        return False

    for face in FACE_ORDER:
        grid = cube[face]
        if len(grid) != size:
            return False
        for row in grid:
            if not isinstance(row, list) or len(row) != size:
                return False
            for color in row:
                if not isinstance(color, str):
                    return False

    return True


# Apply one move string or a list/text of moves to a cube state
@app.route("/cube/move", methods=["POST"])
def moveCube():
    data = request.get_json(silent=True) or {}
    cube = data.get("cube")

    if not isValidCubeShape(cube):
        return jsonify({"error": "Valid cube state is required"}), 400

    singleMove = data.get("move")
    manyMoves = data.get("moves")
    if singleMove is None and manyMoves is None:
        return jsonify({"error": "Provide 'move' or 'moves'"}), 400

    nextCube = copyCube(cube)

    try:
        if singleMove is not None:
            if not isinstance(singleMove, str):
                raise ValueError("Move must be a string")
            applyMove(nextCube, singleMove)
        elif isinstance(manyMoves, list):
            for move in manyMoves:
                if not isinstance(move, str):
                    raise ValueError("Each move must be a string")
                applyMove(nextCube, move)
        elif isinstance(manyMoves, str):
            applyMoves(nextCube, manyMoves)
        else:
            raise ValueError("Moves must be a string or list of strings")
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    return jsonify({
        "size": len(nextCube["U"]),
        "cube": nextCube,
        "stateKey": getStateKey(nextCube),
        "solved": isSolved(nextCube),
    }), 200


# Create a scrambled cube within the allowed scramble limit for its size
@app.route("/cube/scramble", methods=["POST"])
def scrambleCubeRoute():
    data = request.get_json(silent=True) or {}
    size = data.get("size", 3)

    if isinstance(size, bool) or not isinstance(size, int) or size not in ALLOWED_SIZES:
        return jsonify({"error": "Cube size must be 2, 3, 4, or 5"}), 400

    limit = SCRAMBLE_LIMITS[size]
    length = data.get("length", limit)

    if isinstance(length, bool) or not isinstance(length, int) or length < 1 or length > limit:
        return jsonify({"error": f"Scramble length for {size}x{size} must be 1 to {limit}"}), 400

    cube = createSolvedCube(size)
    moves = generateScramble(size, length=length)
    for move in moves:
        applyMove(cube, move)

    return jsonify({
        "size": size,
        "cube": cube,
        "moves": moves,
        "length": len(moves),
        "limit": limit,
        "stateKey": getStateKey(cube),
        "solved": isSolved(cube),
    }), 200


# Solve a cube using the requested solver (strict per-size rules, never silent fallback)
@app.route("/cube/solve", methods=["POST"])
def solveCubeRoute():
    data = request.get_json(silent=True) or {}
    cube = data.get("cube")

    if not isValidCubeShape(cube):
        return jsonify({"error": "Valid cube state is required"}), 400

    method = data.get("method", "bfs")
    if not isinstance(method, str) or method not in ALLOWED_SOLVERS:
        return jsonify({"error": "Method must be 'bfs', 'dfs', 'full_solve', or 'reverse'"}), 400

    historyMoves = data.get("historyMoves", [])
    if not isinstance(historyMoves, list) or any(not isinstance(m, str) for m in historyMoves):
        return jsonify({"error": "historyMoves must be a list of move strings"}), 400

    maxSeconds = parseMaxSeconds(data)
    size = len(cube["U"])

    # 4x4 and 5x5 support Reverse only
    if size >= 4 and method != "reverse":
        return jsonify({"error": f"Only Reverse is supported for {size}x{size} cubes"}), 400

    # 3x3 Two-Way BFS and IDA* DFS are capped at LEARN_3X3_MAX_MOVES (8) moves so they never time out
    if size == 3 and method in ("bfs", "dfs") and len(historyMoves) > LEARN_3X3_MAX_MOVES:
        return jsonify({
            "error": (
                f"3x3 {method.upper()} supports up to {LEARN_3X3_MAX_MOVES} moves "
                f"(cube has {len(historyMoves)}). Use Full Solve or a shorter scramble."
            )
        }), 400

    # Full Solve (Kociemba Two-Phase) is for 3x3 only
    if method == "full_solve":
        if size != 3:
            return jsonify({"error": "Full Solve is only available for 3x3 cubes"}), 400
        result = solveKociemba(cube, maxSeconds=max(maxSeconds, 10.0))
        return jsonify(result), 200

    if method == "bfs":
        if size == 2:
            result = solveTwoWayBfs(cube, maxSeconds=max(maxSeconds, 10.0))
        else:
            result = solveTwoWayBfs(cube, maxSeconds=max(maxSeconds, 10.0), maxStates=250000)
    elif method == "dfs":
        if size == 2:
            result = solveDfs2x2(cube, maxSeconds=max(maxSeconds, 10.0))
        else:
            result = solveDfs3x3(cube, maxDepth=LEARN_3X3_MAX_MOVES, maxSeconds=max(maxSeconds, 10.0))
    else:
        result = solveReverse(cube, historyMoves)

    return jsonify(result), 200


# Validate sticker counts (and corner pieces/twist for 2x2 cubes)
@app.route("/cube/validate", methods=["POST"])
def validateCubeRoute():
    data = request.get_json(silent=True) or {}
    cube = data.get("cube")

    if not isValidCubeShape(cube):
        return jsonify({"valid": False, "error": "Valid cube state is required"}), 400

    size = len(cube["U"])
    if size == 2:
        ok, message = validate2x2Cube(cube)
    else:
        ok, message = checkColorCounts(cube)

    return jsonify({
        "valid": ok,
        "message": message,
        "size": size,
    }), 200


# Run BFS, DFS, and Reverse on the same cube and return comparison stats
@app.route("/cube/compare", methods=["POST"])
def compareCubeRoute():
    data = request.get_json(silent=True) or {}
    cube = data.get("cube")

    if not isValidCubeShape(cube):
        return jsonify({"error": "Valid cube state is required"}), 400

    historyMoves = data.get("historyMoves", [])
    if not isinstance(historyMoves, list) or any(not isinstance(m, str) for m in historyMoves):
        return jsonify({"error": "historyMoves must be a list of move strings"}), 400

    maxSeconds = parseMaxSeconds(data)
    comparison = compareSolvers(cube, historyMoves=historyMoves, maxSeconds=maxSeconds)
    return jsonify(comparison), 200


if __name__ == "__main__":
    app.run(debug=True, port=5000)
