import * as THREE from "https://unpkg.com/three@0.164.1/build/three.module.js";
import { OrbitControls } from "https://unpkg.com/three@0.164.1/examples/jsm/controls/OrbitControls.js";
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

scene.add(new THREE.AmbientLight(0xcad6ff, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
keyLight.position.set(20, 35, 12);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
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

const tableGroup = new THREE.Group();
tableGroup.position.y = -tileHeight * 0.5;
scene.add(tableGroup);

const boxGeometry = new THREE.BoxGeometry(tileWidth, tileHeight, tileDepth);

const pointer = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let hovered = null;
let pointerScreen = { x: 0, y: 0 };
let activeFilter = null;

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
  if (!Number.isFinite(num)) return "�";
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
  canvasLabel.width = 512;
  canvasLabel.height = 640;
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
  ctx.fillRect(0, 0, canvasLabel.width, 140);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "48px 'Segoe UI', sans-serif";
  ctx.fillText(`No. ${element.number}`, 24, 80);

  ctx.font = "bold 220px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(element.symbol, 24, 360);

  ctx.font = "64px 'Segoe UI', sans-serif";
  ctx.fillText(element.name, 24, 520);

  ctx.font = "44px 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(`${formatMass(element.atomicMass)} u`, 24, 580);

  const texture = new THREE.CanvasTexture(canvasLabel);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function computePosition(element) {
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

  const x = (column - 9.5) * tileSpacing;
  const z = (row - 5) * tileSpacing;
  const y = Math.sin(column * 0.4 + row * 0.25) * 0.5;
  return new THREE.Vector3(x, y, z);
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
  tile.userData = { element, category, labelTexture, frontMaterial };
  tile.position.copy(computePosition(element));
  tableGroup.add(tile);
}

elements.forEach(createTile);

function updateTooltip(target) {
  if (!target) {
    tooltip.hidden = true;
    return;
  }
  const { element } = target.userData;
  tooltip.hidden = false;
  tooltipSymbol.textContent = element.symbol;
  tooltipName.textContent = `${element.name} � ${element.number}`;
  tooltipDetails.innerText = `Atomic mass: ${formatMass(
    element.atomicMass
  )} u\nGroup: ${element.group ?? "�"} | Period: ${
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
  tableGroup.rotation.y = Math.sin(Date.now() * 0.0001) * 0.05;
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
  if (target instanceof HTMLElement && target.closest("#legend")) {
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
