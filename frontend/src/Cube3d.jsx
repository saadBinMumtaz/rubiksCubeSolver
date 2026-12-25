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
const TURN_DURATION_MS = 260;
const STICKER_DRAG_PX = 22;

const AXIS_VECTORS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

// Project a 3D world direction at hitPoint onto 2D screen space (x right, y up)
function projectAxisToScreen(hitPoint, axisVec, camera) {
  const p0 = hitPoint.clone().project(camera);
  const p1 = hitPoint.clone().add(axisVec).project(camera);
  return { x: p1.x - p0.x, y: p1.y - p0.y };
}

// Convert a 3D sticker drag (hit cubie + face normal + screen dx/dy) into a move string
function resolveStickerDragMove(cubie, faceNormal, hitPoint, dx, dy, camera, size) {
  const grid = cubie.userData;
  if (!grid) return null;

  // Pick the two unit axes lying on the hit sticker plane
  const tangents = [];
  if (Math.abs(faceNormal.x) < 0.5) tangents.push(AXIS_VECTORS.x);
  if (Math.abs(faceNormal.y) < 0.5) tangents.push(AXIS_VECTORS.y);
  if (Math.abs(faceNormal.z) < 0.5) tangents.push(AXIS_VECTORS.z);

  // Screen dy is positive downward, while NDC y is positive upward
  const dragX = dx;
  const dragY = -dy;
  let bestAxis = null;
  let bestScore = 0;

  for (let i = 0; i < tangents.length; i++) {
    const tAxis = tangents[i];
    const proj = projectAxisToScreen(hitPoint, tAxis, camera);
    const len = Math.hypot(proj.x, proj.y);
    if (len < 1e-4) continue;

    const score = (dragX * proj.x + dragY * proj.y) / len;
    if (Math.abs(score) > Math.abs(bestScore)) {
      bestScore = score;
      bestAxis = tAxis;
    }
  }

  if (!bestAxis || Math.abs(bestScore) < 1) {
    return null;
  }

  const dragDir = bestAxis.clone().multiplyScalar(bestScore > 0 ? 1 : -1);
  // Right-hand rule: rotation axis = faceNormal x dragDir
  const rotVec = new THREE.Vector3().crossVectors(faceNormal, dragDir);

  let rotAxis = "x";
  let rotSign = 0;
  if (Math.abs(rotVec.x) > 0.5) {
    rotAxis = "x";
    rotSign = rotVec.x > 0 ? 1 : -1;
  } else if (Math.abs(rotVec.y) > 0.5) {
    rotAxis = "y";
    rotSign = rotVec.y > 0 ? 1 : -1;
  } else if (Math.abs(rotVec.z) > 0.5) {
    rotAxis = "z";
    rotSign = rotVec.z > 0 ? 1 : -1;
  } else {
    return null;
  }

  const sliceIndex =
    rotAxis === "x" ? grid.ix : rotAxis === "y" ? grid.iy : grid.iz;
  const last = size - 1;
  const highFace = rotAxis === "x" ? "R" : rotAxis === "y" ? "U" : "F";
  const lowFace = rotAxis === "x" ? "L" : rotAxis === "y" ? "D" : "B";

  // Pick whichever side (highFace or lowFace) this slice is closer to
  const distFromHigh = last - sliceIndex;
  const distFromLow = sliceIndex;
  const useHigh = distFromHigh <= distFromLow;
  const face = useHigh ? highFace : lowFace;
  const layer = (useHigh ? distFromHigh : distFromLow) + 1;

  if (layer < 1 || layer > size - 1) {
    return null;
  }

  const cwDir = FACE_TURN_INFO[face].dir;
  const isClockwise = rotSign === cwDir;
  const prefix = layer === 1 ? "" : String(layer);
  const suffix = isClockwise ? "" : "'";

  return prefix + face + suffix;
}

// Smooth cubic ease-in-out curve so face turns accelerate and settle naturally
function easeInOutCubic(t) {
  if (t < 0.5) {
    return 4 * t * t * t;
  }
  return 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Axis, clockwise direction, and outer side for each of the 6 faces
const FACE_TURN_INFO = {
  U: { axis: "y", dir: -1, highSide: true },
  D: { axis: "y", dir: 1, highSide: false },
  R: { axis: "x", dir: -1, highSide: true },
  L: { axis: "x", dir: 1, highSide: false },
  F: { axis: "z", dir: -1, highSide: true },
  B: { axis: "z", dir: 1, highSide: false },
};

// Parse an outer or inner layer move like "U", "R'", "F2", "2R", or "2U'"
function parseMoveTurn(moveText, size, baseDuration = TURN_DURATION_MS) {
  if (!moveText || typeof moveText !== "string") {
    return null;
  }

  const text = moveText.trim();
  if (text === "") {
    return null;
  }

  // Optional leading digit selects an inner layer (e.g. "2R" means layer 2)
  let layer = 1;
  let rest = text;
  if (text[0] >= "0" && text[0] <= "9") {
    layer = parseInt(text[0], 10);
    rest = text.slice(1);
  }

  // Layer 1 is the outer face; inner layers must stay between 2 and size - 1
  if (layer < 1 || layer > size - 1) {
    return null;
  }

  const face = rest[0];
  const suffix = rest.slice(1);
  const info = FACE_TURN_INFO[face];

  if (!info) {
    return null;
  }

  let angle = info.dir * (Math.PI / 2);
  if (suffix === "'") {
    angle = -angle;
  } else if (suffix === "2") {
    angle = info.dir * Math.PI;
  } else if (suffix !== "") {
    return null;
  }

  // Depth 0 is the outer face; depth 1 is the second layer from that face
  const depth = layer - 1;
  const layerIndex = info.highSide ? size - 1 - depth : depth;

  return {
    moveText: text,
    axis: info.axis,
    layer,
    layerIndex,
    angle,
    duration: suffix === "2" ? baseDuration * 1.4 : baseDuration,
  };
}

// Check if a cubie belongs to the slice being turned
function isCubieInLayer(cubie, axis, layerIndex) {
  const grid = cubie.userData;
  if (!grid) {
    return false;
  }
  if (axis === "x") return grid.ix === layerIndex;
  if (axis === "y") return grid.iy === layerIndex;
  if (axis === "z") return grid.iz === layerIndex;
  return false;
}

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

// Create a plastic-like material (slightly glossy for stickers, matte for inner body)
function makeFaceMaterial(color) {
  const isBody = color === BODY_COLOR;
  return new THREE.MeshStandardMaterial({
    color,
    roughness: isBody ? 0.72 : 0.35,
    metalness: 0.05,
  });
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
          makeFaceMaterial(rightColor),
          makeFaceMaterial(leftColor),
          makeFaceMaterial(upColor),
          makeFaceMaterial(downColor),
          makeFaceMaterial(frontColor),
          makeFaceMaterial(backColor),
        ];

        const cubie = new THREE.Mesh(cubieGeometry, materials);
        cubie.position.set(ix - offset, iy - offset, iz - offset);
        cubie.userData = { ix, iy, iz };
        group.add(cubie);
      }
    }
  }

  return group;
}

// Calculate the default angled camera position for a given cube size
function getDefaultCameraPosition(cubeSize) {
  const dist = cubeSize * 2.1;
  return {
    x: dist,
    y: dist * 0.85,
    z: dist * 1.15,
  };
}

const resetBtnStyle = {
  position: "absolute",
  top: "8px",
  right: "8px",
  zIndex: 2,
  minHeight: "34px",
  padding: "5px 10px",
  fontFamily: "var(--font-mono)",
  fontSize: "0.75rem",
  fontWeight: 600,
  color: "var(--space-indigo)",
  backgroundColor: "#ffffff",
  border: "1px solid var(--lavender-grey)",
  borderRadius: "6px",
  cursor: "pointer",
};

// 3D canvas that draws the cube, rotates with mouse, and supports direct sticker dragging
function Cube3d({
  cubeState,
  size = 3,
  activeMove = null,
  onMoveDone = null,
  onTurnMove = null,
  disabled = false,
  turnDurationMs = TURN_DURATION_MS,
}) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const cubeGroupRef = useRef(null);
  const turnAnimRef = useRef(null);
  const onMoveDoneRef = useRef(onMoveDone);
  const onTurnMoveRef = useRef(onTurnMove);
  const disabledRef = useRef(disabled);
  const sizeRef = useRef(size);

  onMoveDoneRef.current = onMoveDone;
  onTurnMoveRef.current = onTurnMove;
  disabledRef.current = disabled;
  sizeRef.current = cubeState ? cubeState.U.length : size;

  // Finish any running turn animation and move cubies back to cubeGroup
  function finishTurnAnimation() {
    const anim = turnAnimRef.current;
    if (!anim) {
      return;
    }

    anim.pivot.rotation[anim.axis] = anim.angle;
    anim.pivot.updateMatrixWorld(true);

    for (let i = 0; i < anim.cubies.length; i++) {
      anim.cubeGroup.attach(anim.cubies[i]);
    }
    anim.cubeGroup.remove(anim.pivot);
    turnAnimRef.current = null;

    if (onMoveDoneRef.current) {
      onMoveDoneRef.current(anim.moveText);
    }
  }

  // Set up the 3D scene, camera, lighting, and mouse controls once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) {
      return;
    }

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf2f4);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Allow the user to drag the background to orbit around the cube
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    // Direct sticker touch/mouse dragging via Three.js Raycaster
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let stickerDrag = null;

    function handlePointerDown(event) {
      if (disabledRef.current || !onTurnMoveRef.current || !cubeGroupRef.current || turnAnimRef.current) {
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(cubeGroupRef.current.children, false);

      if (hits.length > 0 && hits[0].face) {
        // User touched a sticker: pause camera orbit and track layer drag
        controls.enabled = false;
        const hit = hits[0];
        const worldNormal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .round();

        stickerDrag = {
          cubie: hit.object,
          normal: worldNormal,
          hitPoint: hit.point.clone(),
          startX: event.clientX,
          startY: event.clientY,
        };
      }
    }

    function handlePointerMove(event) {
      if (!stickerDrag) return;
      const dx = event.clientX - stickerDrag.startX;
      const dy = event.clientY - stickerDrag.startY;
      if (Math.hypot(dx, dy) < STICKER_DRAG_PX) {
        return;
      }

      const move = resolveStickerDragMove(
        stickerDrag.cubie,
        stickerDrag.normal,
        stickerDrag.hitPoint,
        dx,
        dy,
        camera,
        sizeRef.current
      );

      stickerDrag = null;
      controls.enabled = true;
      if (move && onTurnMoveRef.current) {
        onTurnMoveRef.current(move);
      }
    }

    function handlePointerEnd() {
      if (stickerDrag) {
        stickerDrag = null;
        controls.enabled = true;
      }
    }

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    // Even, high-clarity lighting so all 6 sticker faces stay crisp on light background
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8dee9, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
    keyLight.position.set(6, 9, 8);
    scene.add(keyLight);

    const frontFillLight = new THREE.DirectionalLight(0xffffff, 0.65);
    frontFillLight.position.set(-4, 3, 9);
    scene.add(frontFillLight);

    const backFillLight = new THREE.DirectionalLight(0xe2e8f0, 0.5);
    backFillLight.position.set(-6, -4, -6);
    scene.add(backFillLight);

    // Render loop also steps any active face turn animation
    let frameId = 0;
    function animate(now) {
      frameId = requestAnimationFrame(animate);

      const anim = turnAnimRef.current;
      if (anim) {
        const elapsed = now - anim.startTime;
        const progress = anim.duration <= 0 ? 1 : Math.min(elapsed / anim.duration, 1);
        const eased = easeInOutCubic(progress);
        anim.pivot.rotation[anim.axis] = anim.angle * eased;

        if (progress >= 1) {
          finishTurnAnimation();
        }
      }

      controls.update();
      renderer.render(scene, camera);
    }
    frameId = requestAnimationFrame(animate);

    // Update camera and renderer on window or container resize (e.g. phone rotation)
    function handleResize() {
      const newWidth = container.clientWidth || 320;
      const newHeight = container.clientHeight || 280;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    }
    window.addEventListener("resize", handleResize);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    }

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      turnAnimRef.current = null;
      controls.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Rebuild the 3D cube mesh whenever the cube state or size changes
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls) {
      return;
    }

    const activeState = cubeState || makeSampleCube(size);
    const activeSize = activeState.U.length;

    // Clear any in-progress turn before replacing the cube
    turnAnimRef.current = null;
    if (cubeGroupRef.current) {
      scene.remove(cubeGroupRef.current);
    }

    const cubeGroup = buildCubeGroup(activeState);
    scene.add(cubeGroup);
    cubeGroupRef.current = cubeGroup;

    // Adjust zoom distance when cube size changes
    const prevSize = scene.userData.cubeSize;
    if (prevSize !== activeSize) {
      const pos = getDefaultCameraPosition(activeSize);
      camera.position.set(pos.x, pos.y, pos.z);
      controls.target.set(0, 0, 0);
      controls.minDistance = activeSize * 1.3;
      controls.maxDistance = activeSize * 5;
      controls.update();
      scene.userData.cubeSize = activeSize;
    }
  }, [cubeState, size]);

  // Reset the camera angle and zoom back to the default view
  function handleResetView() {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) {
      return;
    }

    const activeSize = cubeState ? cubeState.U.length : size;
    const pos = getDefaultCameraPosition(activeSize);
    camera.position.set(pos.x, pos.y, pos.z);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  // Start a face turn animation when activeMove changes
  useEffect(() => {
    const cubeGroup = cubeGroupRef.current;
    if (!activeMove || !cubeGroup) {
      return;
    }

    const moveText = typeof activeMove === "string" ? activeMove : activeMove.move;
    const activeSize = cubeState ? cubeState.U.length : size;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const turn = parseMoveTurn(moveText, activeSize, prefersReduced ? 0 : turnDurationMs);
    if (!turn) {
      return;
    }

    // Complete any earlier turn before starting the next one
    finishTurnAnimation();

    const pivot = new THREE.Group();
    const cubies = [];

    for (let i = 0; i < cubeGroup.children.length; i++) {
      const child = cubeGroup.children[i];
      if (isCubieInLayer(child, turn.axis, turn.layerIndex)) {
        cubies.push(child);
      }
    }

    cubeGroup.add(pivot);
    for (let i = 0; i < cubies.length; i++) {
      pivot.add(cubies[i]);
    }

    turnAnimRef.current = {
      moveText: turn.moveText,
      axis: turn.axis,
      angle: turn.angle,
      duration: turn.duration,
      startTime: performance.now(),
      cubeGroup,
      pivot,
      cubies,
    };
  }, [activeMove, cubeState, size, turnDurationMs]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", minHeight: "230px" }}>
      <button
        type="button"
        style={resetBtnStyle}
        onClick={handleResetView}
        aria-label="Reset 3D camera view"
      >
        Reset View
      </button>
      <div
        ref={mountRef}
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "8px",
          overflow: "hidden",
          cursor: "grab",
          touchAction: "none",
        }}
      />
    </div>
  );
}

export default Cube3d;
