import { useState } from "react";
import Cube3d from "./Cube3d.jsx";
import Picker from "./Picker.jsx";

// Main layout for the CubeMaster web app
function App() {
  // Default to a standard 3x3 cube
  const [cubeSize, setCubeSize] = useState(3);

  return (
    <div className="app-shell">
      {/* Top bar with app name and space for cube size picker */}
      <header className="app-header">
        <div className="header-brand">
          <h1>CubeMaster</h1>
          <p>2x2 to 5x5 Rubik&apos;s Cube Solver</p>
        </div>
        <div className="header-controls">
          <Picker size={cubeSize} onChange={setCubeSize} />
        </div>
      </header>

      {/* Middle area: 3D cube on the left, controls and results on the right */}
      <main className="app-main">
        <section className="cube-stage">
          <h2>3D Cube View ({cubeSize}x{cubeSize})</h2>
          <div className="stage-box">
            <Cube3d size={cubeSize} />
          </div>
        </section>

        <aside className="side-panel">
          <section className="panel-card">
            <h2>Controls</h2>
            <p>Scramble, reset, and solver buttons go here.</p>
          </section>

          <section className="panel-card">
            <h2>Solution Moves</h2>
            <p>Playback controls and solve moves go here.</p>
          </section>

          <section className="panel-card">
            <h2>Stats</h2>
            <p>States explored, time taken, and status go here.</p>
          </section>
        </aside>
      </main>

      {/* Bottom row: boxes for the data structure views */}
      <section className="dsa-section">
        <div className="panel-card">
          <h2>Queue View</h2>
          <p>Shows states waiting to be checked by BFS.</p>
        </div>
        <div className="panel-card">
          <h2>Visited Set View</h2>
          <p>Shows cube states already stored in the hash table.</p>
        </div>
        <div className="panel-card">
          <h2>Search Tree View</h2>
          <p>Shows how BFS moves from parent state to child state.</p>
        </div>
      </section>
    </div>
  );
}

export default App;
