import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const STICKER_COLORS = {
  W: 0xf8fafc,
  R: 0xef4444,
  G: 0x22c55e,
  Y: 0xeab308,
  O: 0xf97316,
  B: 0x2563eb,
};

const BODY_COLOR = 0x1f2937;

// Make a default solved cube state if none is passed in yet
function makeSampleCube(size) {
  const faceColors = {
    U: "W",
    R: "R",
    F: "G",
    D: "Y",
    L: "O",
    B: "B",
  };
  const faces = ["U", "R", "F", "D", "L", "B"];
  const cube = {};

  for (let f = 0; f < faces.length; f++) {
    const face = faces[f];
    const grid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        row.push(faceColors[face]);
      }
      grid.push(row);
    }
    cube[face] = grid;
  }

  return cube;
}

function getStickerHex(letter) {
  if (STICKER_COLORS[letter] !== undefined) {
    return STICKER_COLORS[letter];
  }
  return BODY_COLOR;
}

// Build an N x N x N Rubik's cube with stickers colored from cubeState
function buildCubeGroup(cubeState) {
  const size = cubeState.U.length;
  const last = size - 1;
  const offset = (size - 1) / 2;

  const group = new THREE.Group();
  const cubieGeometry = new THREE.BoxGeometry(0.92, 0.92, 0.92);

  for (let ix = 0; ix < size; ix++) {
    for (let iy = 0; iy < size; iy++) {
      for (let iz = 0; iz < size; iz++) {
        const isOuter =
          ix === 0 ||
          ix === last ||
          iy === 0 ||
          iy === last ||
          iz === 0 ||
          iz === last;

        if (!isOuter) {
          continue;
        }

        // Three.js BoxGeometry material order: +X (R), -X (L), +Y (U), -Y (D), +Z (F), -Z (B)
        const rightColor =
          ix === last ? getStickerHex(cubeState.R[last - iy][last - iz]) : BODY_COLOR;
        const leftColor =
          ix === 0 ? getStickerHex(cubeState.L[last - iy][iz]) : BODY_COLOR;
        const upColor =
          iy === last ? getStickerHex(cubeState.U[iz][ix]) : BODY_COLOR;
        const downColor =
          iy === 0 ? getStickerHex(cubeState.D[last - iz][ix]) : BODY_COLOR;
        const frontColor =
          iz === last ? getStickerHex(cubeState.F[last - iy][ix]) : BODY_COLOR;
        const backColor =
          iz === 0 ? getStickerHex(cubeState.B[last - iy][last - ix]) : BODY_COLOR;

        const materials = [
          new THREE.MeshStandardMaterial({ color: rightColor }),
          new THREE.MeshStandardMaterial({ color: leftColor }),
          new THREE.MeshStandardMaterial({ color: upColor }),
          new THREE.MeshStandardMaterial({ color: downColor }),
          new THREE.MeshStandardMaterial({ color: frontColor }),
          new THREE.MeshStandardMaterial({ color: backColor }),
        ];

        const cubie = new THREE.Mesh(cubieGeometry, materials);
        cubie.position.set(ix - offset, iy - offset, iz - offset);
        group.add(cubie);
      }
    }
  }

  return group;
}

// 3D canvas that draws the cube and colors its stickers from cubeState
function Cube3d({ cubeState, size = 3 }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) {
      return;
    }

    const activeState = cubeState || makeSampleCube(size);
    const activeSize = activeState.U.length;

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 380;

    // Set up scene, camera, and renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111827);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    const dist = activeSize * 2.1;
    camera.position.set(dist, dist * 0.85, dist * 1.15);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Allow the user to drag with the mouse to rotate the view around the cube
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = activeSize * 1.3;
    controls.maxDistance = activeSize * 5;
    controls.target.set(0, 0, 0);
    controls.update();

    // Basic lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(5, 8, 6);
    scene.add(dirLight);

    // Add the colored cube to the scene
    const cubeGroup = buildCubeGroup(activeState);
    scene.add(cubeGroup);

    // Render loop
    let frameId = 0;
    function animate() {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    // Update camera and renderer on resize
    function handleResize() {
      const newWidth = container.clientWidth || 500;
      const newHeight = container.clientHeight || 380;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    }
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [cubeState, size]);

  return (
    <div
      ref={mountRef}
      style={{
        width: "100%",
        height: "380px",
        borderRadius: "8px",
        overflow: "hidden",
        cursor: "grab",
      }}
    />
  );
}

export default Cube3d;
