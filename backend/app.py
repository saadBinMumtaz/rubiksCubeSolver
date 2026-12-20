from flask import Flask, jsonify

# Create the Flask web server for CubeMaster
app = Flask(__name__)


# Simple route to confirm the backend server is running
@app.route("/health", methods=["GET"])
def healthCheck():
    return jsonify({"status": "ok", "app": "CubeMaster"}), 200


if __name__ == "__main__":
    app.run(debug=True, port=5000)
