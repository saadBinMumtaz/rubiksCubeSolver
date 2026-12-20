from flask import Flask, jsonify, request

from backend.cube import createSolvedCube
from backend.state import getStateKey, isSolved

# Supported cube sizes in CubeMaster
ALLOWED_SIZES = [2, 3, 4, 5]

# Create the Flask web server for CubeMaster
app = Flask(__name__)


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


if __name__ == "__main__":
    app.run(debug=True, port=5000)
