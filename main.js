import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { elements } from "./elements.js";

const canvas = document.getElementById("scene");
const tooltip = document.getElementById("tooltip");
const tooltipSymbol = document.getElementById("tooltip-symbol");
const tooltipName = document.getElementById("tooltip-name");
const tooltipDetails = document.getElementById("tooltip-details");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
const maxAnisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060a);
scene.fog = new THREE.Fog(0x04060a, 60, 160);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  500
);
camera.position.set(0, 24, 60);
scene.add(camera);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 18;
controls.maxDistance = 200;
controls.maxPolarAngle = Math.PI / 2.05;
controls.target.set(0, 0, 0);
const initialCameraPosition = camera.position.clone();
const initialTarget = controls.target.clone();

scene.add(new THREE.AmbientLight(0xcad6ff, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
keyLight.position.set(20, 35, 12);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(768, 768);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x4b6bff, 0.5);
rimLight.position.set(-30, -25, -18);
scene.add(rimLight);

const floorGeometry = new THREE.CircleGeometry(90, 64);
const floorMaterial = new THREE.MeshStandardMaterial({
  color: 0x0a0f1d,
  roughness: 1,
  metalness: 0,
});
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.receiveShadow = true;
floor.rotation.x = -Math.PI / 2;
floor.position.y = -5;
const floorBaseY = floor.position.y;
let floorTargetY = floorBaseY;
scene.add(floor);

const halogens = new Set([9, 17, 35, 53, 85, 117]);
const palette = {
  metal: "#6b7280",
  metalloid: "#8b5cf6",
  nonmetal: "#22d3ee",
  "noble-gas": "#f87171",
  halogen: "#34d399",
  "alkali-metal": "#fbbf24",
  "alkaline-earth-metal": "#fb7185",
  "transition-metal": "#60a5fa",
  lanthanoid: "#c084fc",
  actinoid: "#f472b6",
};

const tileWidth = 1.6;
const tileHeight = 2;
const tileDepth = 0.18;
const tileSpacing = 2.15;

const layoutAnchors = {
  table: new THREE.Vector3(0, -tileHeight * 0.5, 0),
  wall: new THREE.Vector3(0, 5.5, -6),
  sphere: new THREE.Vector3(0, 0, 0),
  pyramid: new THREE.Vector3(0, -1.5, -3),
  helix: new THREE.Vector3(0, 0, 0),
};

const tableGroup = new THREE.Group();
const groupTarget = layoutAnchors.table.clone();
tableGroup.position.copy(groupTarget);
scene.add(tableGroup);

const boxGeometry = new THREE.BoxGeometry(tileWidth, tileHeight, tileDepth);

const pointer = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hovered = null;
let pointerScreen = { x: 0, y: 0 };
let activeFilter = null;
let layoutMode = "table";

function getCategory(element) {
  if (halogens.has(element.number)) return "halogen";
  if (element.number === 2) return "noble-gas";
  return element.category ?? "metal";
}

function colorFor(element) {
  const category = getCategory(element);
  return { category, color: palette[category] ?? palette.metal };
}

function formatMass(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "???";
  const precision = num < 10 ? 4 : 2;
  const rounded = num.toFixed(precision);
  return parseFloat(rounded).toString();
}

function clampSummary(text) {
  if (!text) return "";
  return text.length > 220 ? `${text.slice(0, 217)}...` : text;
}

function createLabelTexture(element, colorHex) {
  const canvasLabel = document.createElement("canvas");
  canvasLabel.width = 384;
  canvasLabel.height = 480;
  const ctx = canvasLabel.getContext("2d");

  const gradient = ctx.createLinearGradient(
    0,
    0,
    canvasLabel.width,
    canvasLabel.height
  );
  gradient.addColorStop(0, colorHex);
  gradient.addColorStop(1, "#0f172a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvasLabel.width, canvasLabel.height);

  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(0, 0, canvasLabel.width, 105);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "36px 'Segoe UI', sans-serif";
  ctx.fillText(`No. ${element.number}`, 18, 60);

  ctx.font = "bold 165px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(element.symbol, 18, 270);

  ctx.font = "48px 'Segoe UI', sans-serif";
  ctx.fillText(element.name, 18, 390);

  ctx.font = "33px 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(`${formatMass(element.atomicMass)} u`, 18, 435);

  const texture = new THREE.CanvasTexture(canvasLabel);
  texture.anisotropy = Math.min(maxAnisotropy, 4);
  texture.needsUpdate = true;
  return texture;
}
const origin = new THREE.Vector3(0, 0, 0);
const upVector = new THREE.Vector3(0, 1, 0);
const baseForward = new THREE.Vector3(0, 0, 1);
const lookAtMatrix = new THREE.Matrix4();

function resolveGridCoordinates(element) {
  let column = element.group ?? null;
  let row = element.period ?? null;
  const categoryKey = getCategory(element);

  if (categoryKey === "lanthanoid") {
    row = 8;
    column = 3 + (element.number - 57);
  } else if (categoryKey === "actinoid") {
    row = 9;
    column = 3 + (element.number - 89);
  } else if (!column) {
    column = 1;
  }

  return { column, row };
}

const layoutComputers = {
  table(element) {
    const { column, row } = resolveGridCoordinates(element);
    const x = (column - 9.5) * tileSpacing;
    const z = (row - 5) * tileSpacing;
    const y = Math.sin(column * 0.4 + row * 0.25) * 0.5;
    return new THREE.Vector3(x, y, z);
  },
  wall(element) {
    const { column, row } = resolveGridCoordinates(element);
    const x = (column - 9.5) * tileSpacing * 1.05;
    const y = (4.5 - row) * tileSpacing * 1.1;
    const z = -6;
    return new THREE.Vector3(x, y, z);
  },
  sphere(element) {
    const index = element.number - 1;
    const total = elements.length;
    const offset = 2 / total;
    const y = index * offset - 1 + offset / 2;
    const radius = 42;
    const phi = Math.acos(Math.max(-1, Math.min(1, y)));
    const theta = Math.PI * (1 + Math.sqrt(5)) * index;
    const r = Math.sin(phi);
    return new THREE.Vector3(
      Math.cos(theta) * r * radius,
      Math.cos(phi) * radius,
      Math.sin(theta) * r * radius
    );
  },
  pyramid(element) {
    const { column, row } = resolveGridCoordinates(element);
    const level = row - 1;
    const widthScale = Math.max(0.35, 1 - level * 0.08);
    const x = (column - 9.5) * tileSpacing * widthScale * 1.2;
    const y = (4.5 - row) * tileSpacing * 0.9 + level * 0.25;
    const z = level * tileSpacing * -0.9;
    return new THREE.Vector3(x, y, z);
  },
  helix(element) {
    const index = element.number - 1;
    const angle = index * 0.42;
    const radius = 28;
    const height = (index - elements.length / 2) * 0.75;
    return new THREE.Vector3(
      Math.cos(angle) * radius,
      height,
      Math.sin(angle) * radius
    );
  },
};

const orientationComputers = {
  sphere(position) {
    lookAtMatrix.lookAt(position, origin, upVector);
    return new THREE.Quaternion().setFromRotationMatrix(lookAtMatrix);
  },
  helix(position) {
    const outward = new THREE.Vector3(position.x, 0, position.z);
    if (outward.lengthSq() < 1e-4) {
      return new THREE.Quaternion();
    }
    outward.normalize();
    return new THREE.Quaternion().setFromUnitVectors(baseForward, outward);
  },
};

function computeTransform(element, mode) {
  const selector = layoutComputers[mode] ?? layoutComputers.table;
  const position = selector(element);
  const orientationFactory = orientationComputers[mode];
  const quaternion = orientationFactory
    ? orientationFactory(position.clone())
    : new THREE.Quaternion();
  return { position, quaternion };
}

function createTile(element) {
  const { category, color } = colorFor(element);

  const baseColor = new THREE.Color(color);
  const sideMaterial = new THREE.MeshStandardMaterial({
    color: baseColor.clone().multiplyScalar(0.6),
    roughness: 0.9,
    metalness: 0.05,
  });

  const labelTexture = createLabelTexture(element, color);
  const frontMaterial = new THREE.MeshStandardMaterial({
    map: labelTexture,
    roughness: 0.35,
    metalness: 0.1,
    emissive: new THREE.Color(0x000000),
  });

  const materials = [
    sideMaterial.clone(),
    sideMaterial.clone(),
    sideMaterial.clone(),
    sideMaterial.clone(),
    frontMaterial,
    sideMaterial.clone(),
  ];

  const tile = new THREE.Mesh(boxGeometry, materials);
  tile.castShadow = true;
  tile.receiveShadow = false;

  const transform = computeTransform(element, layoutMode);
  tile.position.copy(transform.position);
  tile.quaternion.copy(transform.quaternion);

  tile.userData = {
    element,
    category,
    labelTexture,
    frontMaterial,
    targetPosition: transform.position.clone(),
    targetQuaternion: transform.quaternion.clone(),
  };

  tableGroup.add(tile);
}

elements.forEach(createTile);
updateFloorTarget();
function updateLayoutTargets(mode) {
  tableGroup.children.forEach((child) => {
    const { element } = child.userData;
    const { position, quaternion } = computeTransform(element, mode);
    child.userData.targetPosition = position;
    child.userData.targetQuaternion = quaternion;
  });
}

function updateFloorTarget() {
  let minGlobal = Infinity;
  tableGroup.children.forEach((child) => {
    const targetPosition = child.userData.targetPosition;
    if (!targetPosition) return;
    const candidate = targetPosition.y + groupTarget.y;
    if (candidate < minGlobal) {
      minGlobal = candidate;
    }
  });
  if (!Number.isFinite(minGlobal)) return;
  const clearance = tileHeight * 0.7;
  const desired = minGlobal - clearance;
  floorTargetY = desired < floorBaseY ? desired : floorBaseY;
}

const controlPanel = document.getElementById("control-panel");
const layoutMenu = document.getElementById("layout-menu");
const cameraMenu = document.getElementById("camera-menu");
const layoutButtons = Array.from(
  layoutMenu?.querySelectorAll(".layout-button") ?? []
);

function setActiveLayoutButton(mode) {
  layoutButtons.forEach((button) => {
    const isActive = button.dataset.layout === mode;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

function applyLayout(mode) {
  if (!layoutComputers[mode]) return;
  layoutMode = mode;
  const anchor = layoutAnchors[layoutMode] ?? origin;
  groupTarget.copy(anchor);
  updateLayoutTargets(layoutMode);
  updateFloorTarget();
  setActiveLayoutButton(layoutMode);
  setHover(null);
  refreshVisibility();
}

function zoomCamera(multiplier) {
  const offset = new THREE.Vector3().subVectors(
    camera.position,
    controls.target
  );
  const distance = offset.length();
  if (distance <= 0.0001) return;
  const minimum = controls.minDistance ?? 0.1;
  const maximum = Number.isFinite(controls.maxDistance)
    ? controls.maxDistance
    : distance * 5;
  const nextDistance = THREE.MathUtils.clamp(
    distance * multiplier,
    minimum,
    maximum
  );
  offset.setLength(nextDistance);
  camera.position.copy(controls.target).add(offset);
  controls.update();
}

function tiltCamera(deltaDegrees) {
  const radians = THREE.MathUtils.degToRad(deltaDegrees);
  controls.rotateUp(radians);
  controls.update();
}

function resetCameraView() {
  camera.position.copy(initialCameraPosition);
  controls.target.copy(initialTarget);
  controls.update();
}

function updateTooltip(target) {
  if (!target) {
    tooltip.hidden = true;
    return;
  }
  const { element } = target.userData;
  tooltip.hidden = false;
  tooltipSymbol.textContent = element.symbol;
  tooltipName.textContent = `${element.name} (${
    element.atomicMass
  } u)\nGroup: ${element.group ?? "???"} | Period: ${
    element.period
  }\n${clampSummary(element.summary)}`;
  tooltip.style.left = `${pointerScreen.x}px`;
  tooltip.style.top = `${pointerScreen.y}px`;
}

function setHover(target) {
  if (hovered === target) return;
  if (hovered) {
    hovered.scale.setScalar(1);
    hovered.userData.frontMaterial.emissive.set(0x000000);
  }
  hovered = target ?? null;
  if (hovered) {
    hovered.scale.setScalar(1.08);
    hovered.userData.frontMaterial.emissive.set(0x112244);
  }
  updateTooltip(hovered);
}

function refreshVisibility() {
  tableGroup.children.forEach((child) => {
    const visible = !activeFilter || child.userData.category === activeFilter;
    child.visible = visible;
  });
  if (hovered && !hovered.visible) {
    setHover(null);
  }
}

function animate() {
  controls.update();

  tableGroup.children.forEach((child) => {
    const targetPosition = child.userData.targetPosition;
    if (targetPosition) {
      child.position.lerp(targetPosition, 0.12);
    }
    const targetQuaternion = child.userData.targetQuaternion;
    if (targetQuaternion) {
      child.quaternion.slerp(targetQuaternion, 0.15);
    }
  });

  tableGroup.position.lerp(groupTarget, 0.08);
  floor.position.y = THREE.MathUtils.lerp(
    floor.position.y,
    floorTargetY,
    0.08
  );

  const time = Date.now() * 0.0001;
  let yawAmplitude = 0.03;
  switch (layoutMode) {
    case "table":
      yawAmplitude = 0.05;
      break;
    case "wall":
      yawAmplitude = 0.02;
      break;
    case "pyramid":
      yawAmplitude = 0.035;
      break;
    case "sphere":
      yawAmplitude = 0.018;
      break;
    case "helix":
      yawAmplitude = 0.028;
      break;
  }

  tableGroup.rotation.y = Math.sin(time) * yawAmplitude;
  const desiredPitch =
    layoutMode === "wall"
      ? THREE.MathUtils.degToRad(-8)
      : layoutMode === "pyramid"
      ? THREE.MathUtils.degToRad(6)
      : 0;
  tableGroup.rotation.x = THREE.MathUtils.lerp(
    tableGroup.rotation.x,
    desiredPitch,
    0.08
  );
  tableGroup.rotation.z = THREE.MathUtils.lerp(tableGroup.rotation.z, 0, 0.12);

  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(tableGroup.children, false);
  const first = intersects.find((i) => {
    if (!activeFilter) return true;
    return i.object.userData?.category === activeFilter;
  });

  setHover(first?.object ?? null);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function onPointerMove(event) {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.closest("#legend, #control-panel")
  ) {
    pointer.x = 99;
    pointer.y = 99;
    pointerScreen = { x: event.clientX, y: event.clientY };
    setHover(null);
    return;
  }

  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  pointerScreen = { x: event.clientX, y: event.clientY };
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerleave", () => {
  pointer.x = 0;
  pointer.y = 0;
  pointerScreen = { x: 0, y: 0 };
  setHover(null);
});
window.addEventListener("resize", onResize);
layoutButtons.forEach((button) => {
  button.addEventListener("click", (event) => {
    event.preventDefault();
    const layout = button.dataset.layout;
    if (!layout || layout === layoutMode) return;
    applyLayout(layout);
    button.blur();
  });
});

setActiveLayoutButton(layoutMode);

cameraMenu?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const action = target.dataset.camera;
  if (!action) return;

  switch (action) {
    case "zoom-in":
      zoomCamera(0.82);
      break;
    case "zoom-out":
      zoomCamera(1.18);
      break;
    case "tilt-up":
      tiltCamera(6);
      break;
    case "tilt-down":
      tiltCamera(-6);
      break;
    case "reset":
      resetCameraView();
      break;
    default:
      return;
  }

  target.blur();
  setHover(null);
});

const legend = document.getElementById("legend");
legend?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const category = target.dataset.category;
  if (!category) return;
  if (activeFilter === category) {
    activeFilter = null;
    target.classList.remove("active");
  } else {
    activeFilter = category;
    legend
      .querySelectorAll(".legend-chip")
      .forEach((chip) => chip.classList.remove("active"));
    target.classList.add("active");
  }
  refreshVisibility();
});

refreshVisibility();
animate();
