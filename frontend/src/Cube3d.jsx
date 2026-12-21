import { useEffect, useRef } from "react";
import * as THREE from "three";

// Build an N x N x N Rubik's cube group centered at (0, 0, 0)
function buildCubeGroup(size) {
  const group = new THREE.Group();
  const offset = (size - 1) / 2;
  const cubieGeometry = new THREE.BoxGeometry(0.92, 0.92, 0.92);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x1f2937 });

  for (let ix = 0; ix < size; ix++) {
    for (let iy = 0; iy < size; iy++) {
      for (let iz = 0; iz < size; iz++) {
        // Skip hidden pieces deep inside 3x3, 4x4, or 5x5 cubes
        const isOuter =
          ix === 0 ||
          ix === size - 1 ||
          iy === 0 ||
          iy === size - 1 ||
          iz === 0 ||
          iz === size - 1;

        if (!isOuter) {
          continue;
        }

        const cubie = new THREE.Mesh(cubieGeometry, bodyMaterial);
        cubie.position.set(ix - offset, iy - offset, iz - offset);
        group.add(cubie);
      }
    }
  }

  return group;
}

// 3D canvas that draws a cube of any size
function Cube3d({ size = 3 }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) {
      return;
    }

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 380;

    // Set up scene, camera, and renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111827);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    const dist = size * 2.1;
    camera.position.set(dist, dist * 0.85, dist * 1.15);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Basic lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(5, 8, 6);
    scene.add(dirLight);

    // Add the N x N x N cube to the scene
    const cubeGroup = buildCubeGroup(size);
    scene.add(cubeGroup);

    // Render loop
    let frameId = 0;
    function animate() {
      frameId = requestAnimationFrame(animate);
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
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [size]);

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "380px", borderRadius: "8px", overflow: "hidden" }}
    />
  );
}

export default Cube3d;
