import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import VenueBuilder from '../../js/build/Venue.js';
import { fitNearPlane } from '../../js/core/fitNearPlane.js';
import { NOW, STYLE } from '../../js/data/data.js';
import { LAYOUT } from '../../js/data/LAYOUT.js';
import { metalMat, toonMat } from '../../js/objects/Material.js';
import { latheY } from '../../js/utils/GeomUtils.js';
import { clamp } from '../../js/utils/Math.js';
import { mergeVertexColors, toonVC } from '../../js/utils/Vertex.js';

const SC = {
  renderer: null,
  effect: null,
  scene: null,
  camera: null,
  portrait: true
};
let GHOST = null;

const NIGHT = {
  sky: '#0b1030',
  tint: new THREE.Color('#7f95e6'),
  ambient: 0.35,
  lamp: 1.2
};

const GHOST_HOME = { x: -7.08, y: 0.06, z: -14.3, turn: 0.38 };

const ENV_BANDS = [
  { above: 0.35, color: '#2a2c4a', scale: 1 },
  { above: 0, color: '#4a3550', scale: 0.95 },
  { above: -0.3, color: '#8a5a3e', scale: 0.7 },
  { above: -Infinity, color: '#2a1a18', scale: 0.55 }
];

const ENV_PANELS = [
  { size: [10, 3], color: '#ffe2b0', power: 3, position: [0, 15, 0], look: [0, 0, 0] },
  { size: [6, 6], color: '#3a4f9a', power: 1.2, position: [-17, 4, -2], look: [0, 2, 0] },
  { size: [6, 6], color: '#6c7fc4', power: 1.2, position: [17, 5, 3], look: [0, 2, 0] },
  { size: [3, 3], color: '#ff6aa0', power: 5, position: [6, 10, -12], look: [0, 0, 0] },
  { size: [3, 3], color: '#6aa8ff', power: 5, position: [-8, 9, 10], look: [0, 0, 0] }
];

const clockFormat = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true
});

const $ = id => document.getElementById(id);
const nextFrame = () => new Promise(requestAnimationFrame);

function makeGradient(stops) {
  const data = new Uint8Array(stops.length * 4);
  stops.forEach((stop, i) => {
    const v = Math.round(clamp(stop, 0, 1) * 255);
    data.set([v, v, v, 255], i * 4);
  });
  const texture = new THREE.DataTexture(data, stops.length);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function buildEnvRoom() {
  const geometry = new THREE.SphereGeometry(20, 32, 16);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const height = position.getY(i) / 20;
    const band = ENV_BANDS.find(b => height > b.above);
    color.set(band.color).multiplyScalar(band.scale).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
}

function buildStyleEnv(renderer) {
  const scene = new THREE.Scene();
  scene.add(buildEnvRoom());

  for (const { size, color, power, position, look } of ENV_PANELS) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    panel.position.set(...position);
    panel.lookAt(...look);
    scene.add(panel);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse(o => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return texture;
}

function initStyle(renderer) {
  if (STYLE.ready) return;
  STYLE.env = buildStyleEnv(renderer);
  STYLE.grad = makeGradient([0.34, 0.34, 0.58, 1, 1, 1]);
  STYLE.gradSoft = makeGradient([0.55, 0.75, 0.75, 1, 1, 1]);
  STYLE.ready = true;
}

const CAMERA_NAME = '무대';
function updateClock() {
  const now = new Date();
  if (GHOST) GHOST.visible = now.getHours() === 3;
  $('night-clock').textContent = `${CAMERA_NAME} ${clockFormat.format(now)}`;
}

function setProgress(fraction) {
  const percent = Math.round(fraction * 100);
  $('loadingFill').style.width = `${percent}%`;
  $('loadingPercent').textContent = `${percent}%`;
  document.querySelector('.loading-track').setAttribute('aria-valuenow', String(percent));
}

function failLoading(error) {
  console.error(error);
  $('loading').classList.add('has-error');
  $('loadingLabel').textContent = '로딩 오류. 새로고침해 주세요.';
}

function startGame() {
  updateClock();
  setInterval(updateClock, 1000);
  $('title').classList.add('hide');
  document.body.classList.add('night-mode');
}

function buildBell() {
  const top = 2.42, H = LAYOUT.room.h;
  const g = new THREE.Group();
  g.position.set(2.8, top, -14.2);

  const swing = new THREE.Group();
  g.add(swing);
  swing.add(new THREE.Mesh(latheY([
    [0.012, 0],
    [0.032, -0.012],
    [0.052, -0.05],
    [0.064, -0.12],
    [0.088, -0.19],
    [0.118, -0.235],
    [0.12, -0.246],
    [0.102, -0.24],
    [0.072, -0.19],
    [0.05, -0.12],
    [0.036, -0.05],
    [0.01, -0.022]
  ], 22), metalMat(STYLE.pal.brass, 0.25, { outline: 0.003 })));
  swing.add(new THREE.Mesh(mergeVertexColors([
    [new THREE.SphereGeometry(0.024, 10, 8).translate(0, -0.225, 0), '#3a2a1e'],
    [new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6).translate(0, -0.44, 0), '#fff4de'],
    [new THREE.SphereGeometry(0.022, 8, 6).translate(0, -0.65, 0), '#ee4a2c']
  ]), toonVC({ outline: 0.002 })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, H - top, 6).translate(0, (H - top) / 2, 0), toonMat('#2a2630', { outline: 0.002 })));
  SC.scene.add(g);
}

function createGhost() {
  const ghost = new THREE.Group();
  ghost.name = 'humanoid-ghost';
  ghost.visible = false;

  const skin = new THREE.MeshBasicMaterial({ color: '#e3e9ff', transparent: true, opacity: 0.7, depthWrite: false });
  const depthOnly = new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false });
  depthOnly.userData.outlineParameters = { visible: false };
  const face = new THREE.MeshBasicMaterial({ color: '#16172a' });

  const addPart = (parent, geometry, position, scale = [1, 1, 1]) => {
    for (const [material, order] of [[depthOnly, 1], [skin, 2]]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.renderOrder = order;
      parent.add(mesh);
    }
  };
  const capsule = (radius, length) => new THREE.CapsuleGeometry(radius, length, 6, 12);
  const sphere = radius => new THREE.SphereGeometry(radius, 18, 14);

  addPart(ghost, sphere(0.16), [0, 1.57, 0], [0.9, 1.08, 0.92]);
  addPart(ghost, capsule(0.055, 0.08), [0, 1.39, 0]);
  addPart(ghost, capsule(0.17, 0.3), [0, 1.12, 0], [1.1, 1, 0.7]);
  addPart(ghost, sphere(0.17), [0, 0.86, 0], [1, 0.75, 0.72]);

  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.23, 1.29, 0);
    arm.rotation.z = side * 0.12;
    addPart(arm, capsule(0.055, 0.24), [0, -0.15, 0]);
    addPart(arm, capsule(0.045, 0.24), [0, -0.45, 0.01]);
    addPart(arm, sphere(0.055), [0, -0.65, 0.02], [0.8, 1.2, 0.6]);
    ghost.add(arm);
    arms.push(arm);

    addPart(ghost, capsule(0.075, 0.28), [side * 0.095, 0.66, 0]);
    addPart(ghost, new THREE.ConeGeometry(0.07, 0.48, 12), [side * 0.095, 0.21, 0], [1, -1, 1]);

    const eye = new THREE.Mesh(sphere(0.025), face);
    eye.position.set(side * 0.055, 1.59, 0.143);
    eye.scale.set(0.9, 1.3, 0.5);
    ghost.add(eye);
  }

  const mouth = new THREE.Mesh(sphere(0.022), face);
  mouth.position.set(0, 1.51, 0.14);
  mouth.scale.set(1.2, 0.7, 0.4);
  ghost.add(mouth);

  ghost.userData.arms = arms;
  ghost.position.set(GHOST_HOME.x, GHOST_HOME.y, GHOST_HOME.z);
  ghost.rotation.y = GHOST_HOME.turn;
  SC.scene.add(ghost);
  return ghost;
}

function floatGhost(t) {
  if (!GHOST?.visible) return;
  GHOST.position.y = GHOST_HOME.y + Math.sin(t * 1.6) * 0.035;
  GHOST.userData.arms.forEach((arm, i) => {
    const side = i === 0 ? -1 : 1;
    arm.rotation.z = side * (0.12 + Math.sin(t * 1.6 - 0.6) * 0.035);
  });
}

function initScene() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), powerPreference: 'high-performance' });
  fitNearPlane(renderer);
  renderer.shadowMap.enabled = true;
  SC.renderer = renderer;
  initStyle(renderer);

  SC.scene = new THREE.Scene();
  SC.scene.background = new THREE.Color(NIGHT.sky);
  SC.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 80);
  SC.scene.add(SC.camera);
  SC.effect = new OutlineEffect(renderer, {
    defaultThickness: 0.006,
    defaultColor: STYLE.outlineColor,
    defaultKeepAlive: true
  });

  onResize();
  window.addEventListener('resize', onResize);
}

function onResize() {
  const { innerWidth: width, innerHeight: height } = window;
  SC.portrait = height > width;
  SC.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  SC.renderer.setSize(width, height, false);

  const aspect = width / height;
  const hfov = SC.portrait ? 58 : 82;
  const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfov / 2)) / aspect));
  SC.camera.fov = clamp(vfov, 46, SC.portrait ? 80 : 88);
  SC.camera.aspect = aspect;
  SC.camera.updateProjectionMatrix();
  aimCamera();
}

function aimCamera() {
  const { eye, look } = LAYOUT;
  SC.camera.position.set(eye[0], eye[1], eye[2]);
  SC.camera.lookAt(look[0] + (SC.portrait ? 0.85 : 0.3), look[1] - (SC.portrait ? 0.85 : 0), look[2]);
}

const lightStates = new WeakMap();
const dimmedLights = [];

function applyNight(light) {
  if (!light.isLight) return;

  let state = lightStates.get(light);
  if (!state) {
    state = { intensity: 0, color: new THREE.Color(), ground: new THREE.Color() };
    lightStates.set(light, state);
  }
  state.intensity = light.intensity;
  state.color.copy(light.color);
  if (light.groundColor) state.ground.copy(light.groundColor);
  dimmedLights.push(light);

  if (light.isPointLight || light.isSpotLight) {
    light.intensity *= NIGHT.lamp;
    return;
  }
  light.intensity *= NIGHT.ambient;
  light.color.multiply(NIGHT.tint);
  light.groundColor?.multiply(NIGHT.tint);
}

function restoreLights() {
  for (const light of dimmedLights) {
    const state = lightStates.get(light);
    light.intensity = state.intensity;
    light.color.copy(state.color);
    light.groundColor?.copy(state.ground);
  }
  dimmedLights.length = 0;
}

function render() {
  NOW.frame++;
  SC.renderer.clear();
  SC.scene.traverse(applyNight);
  try {
    SC.effect.render(SC.scene, SC.camera);
    SC.renderer.clearDepth();
  } catch (error) {
    console.error(error);
  } finally {
    restoreLights();
  }
}

function loop() {
  const now = performance.now();
  const dt = clamp((now - (NOW.last || now)) / 1000, 0, 0.1);
  NOW.last = now;
  NOW.dt = dt;
  NOW.t += dt;
  floatGhost(NOW.t);
  render();
}

async function boot() {
  setProgress(0.1);
  await nextFrame();
  initScene();
  setProgress(0.4);
  await nextFrame();
  VenueBuilder.build(SC.scene, { night: true });
  buildBell();
  GHOST = createGhost();
  setProgress(0.8);
  await nextFrame();
  render();
  startGame();
  SC.renderer.shadowMap.needsUpdate = true;
  SC.renderer.setAnimationLoop(loop);
}

boot().catch(failLoading);