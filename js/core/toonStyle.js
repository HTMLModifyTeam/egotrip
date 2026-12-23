
import * as THREE from 'three';
import { STYLE } from '../data/data.js';
import { clamp } from '../utils/Math.js';

const ROOM_RADIUS = 20;

const ROOM_BANDS = [
  { minY: 0.35, color: '#fff6e6', intensity: 1 },
  { minY: 0, color: '#ffe0b0', intensity: 0.95 },
  { minY: -0.3, color: '#d79a5e', intensity: 0.7 },
  { minY: -Infinity, color: '#6a3a1e', intensity: 0.55 }
];

const LIGHT_PANELS = [
  { size: [10, 3], color: '#ffffff', intensity: 6, position: [0, 15, 0], target: [0, 0, 0] },
  { size: [6, 6], color: '#bfe3ff', intensity: 3.2, position: [-17, 4, -2], target: [0, 2, 0] },
  { size: [6, 6], color: '#ffd9a0', intensity: 4, position: [17, 5, 3], target: [0, 2, 0] },
  { size: [3, 3], color: '#ff6aa0', intensity: 5, position: [6, 10, -12], target: [0, 0, 0] },
  { size: [3, 3], color: '#6aa8ff', intensity: 5, position: [-8, 9, 10], target: [0, 0, 0] }
];

const GRADIENT_STOPS = [0.34, 0.34, 0.58, 1, 1, 1];
const SOFT_GRADIENT_STOPS = [0.55, 0.75, 0.75, 1, 1, 1];

function makeGradient(stops) {
  const data = new Uint8Array(stops.length * 4);

  stops.forEach((stop, i) => {
    const value = Math.round(clamp(stop, 0, 1) * 255);
    data.set([value, value, value, 255], i * 4);
  });

  const texture = new THREE.DataTexture(data, stops.length, 1);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function createRoom() {
  const geometry = new THREE.SphereGeometry(ROOM_RADIUS, 32, 16);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);

  const bands = ROOM_BANDS.map(({ minY, color, intensity }) => ({ minY, color: new THREE.Color(color).multiplyScalar(intensity) }));

  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / ROOM_RADIUS;
    const { color } = bands.find((band) => y > band.minY);
    color.toArray(colors, i * 3);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
}

function createLightPanel({ size, color, intensity, position, target }) {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
  panel.position.set(...position);
  panel.lookAt(...target);
  return panel;
}

function disposeScene(scene) {
  scene.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

function buildStyleEnv(renderer) {
  const scene = new THREE.Scene();
  scene.add(createRoom(), ...LIGHT_PANELS.map(createLightPanel));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.02);

  pmrem.dispose();
  disposeScene(scene);

  return texture;
}

export function initStyle(renderer) {
  if (STYLE.ready) return;

  STYLE.env = buildStyleEnv(renderer);
  STYLE.grad = makeGradient(GRADIENT_STOPS);
  STYLE.gradSoft = makeGradient(SOFT_GRADIENT_STOPS);
  STYLE.ready = true;
}