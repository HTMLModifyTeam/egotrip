import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { initStyle } from '../../js/core/toonStyle.js';
import { NOW, PEOPLE, STYLE } from '../../js/data/data.js';
import { FACES, PEOPLE_MAT } from '../../js/data/faces.js';
import { Person } from '../../js/objects/person.js';
import { clamp } from '../../js/utils/Math.js';
import { seeded } from '../../js/utils/Random.js';
import { toonVC } from '../../js/utils/Vertex.js';

function initPeopleMaterials() {
  PEOPLE_MAT.body = toonVC({ outline: 0.0055 });
  PEOPLE_MAT.face = toonVC({ outline: 0.0026, soft: true });
  PEOPLE_MAT.decal = toonVC({ outline: 0 });
}

const canvas = document.getElementById('scene');
const input = document.getElementById('seed_input');
const positionReadout = document.getElementById('person_position');
const lookMode = document.getElementById('look_mode');
const lookEditor = document.getElementById('look_json');
const personOptionsEditor = document.getElementById('person_options_json');
const lookStatus = document.getElementById('look_status');
const expressionSelect = document.getElementById('face_expression');
const lookAtCamera = document.getElementById('look_at_camera');
const lookPanel = document.getElementById('look_panel');
const optionsPanel = document.getElementById('options_panel');
let currentLookData = null;
const renderer = new THREE.WebGLRenderer({ canvas });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.autoClear = false;
initStyle(renderer);
initPeopleMaterials();

const effect = new OutlineEffect(renderer, {
  defaultThickness: 0.006,
  defaultColor: STYLE.outlineColor,
  defaultKeepAlive: true
});

const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9c4c9');
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
const cameraTarget = new THREE.Vector3(0, 1, 0);
let cameraYaw = 0;
let cameraPitch = 0.076;
let cameraDistance = 4.61;

function updateCamera() {
  const horizontal = Math.cos(cameraPitch) * cameraDistance;
  camera.position.set(cameraTarget.x + Math.sin(cameraYaw) * horizontal, cameraTarget.y + Math.sin(cameraPitch) * cameraDistance, cameraTarget.z + Math.cos(cameraYaw) * horizontal);
  camera.lookAt(cameraTarget);
}
updateCamera();

scene.add(new THREE.HemisphereLight('#ffffff', '#6b5f58', 1.8));
const sun = new THREE.DirectionalLight('#fff2df', 1.8);
sun.position.set(2, 4, 3);
sun.castShadow = true;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: '#8d9ba2' }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(8, 32, '#4d626a', '#71838a');
grid.position.y = 0.008;
for (const material of Array.isArray(grid.material) ? grid.material : [grid.material]) {
  material.transparent = true;
  material.opacity = 0.48;
  material.depthWrite = false;
}
scene.add(grid);

function lookFromSeed(seed) {
  const r = seeded(seed);
  const pick = list => list[Math.floor(r.range(0, list.length))];
  const chance = p => r.range(0, 1) < p;
  const cloth = ['#2f5bd8', '#ee4a2c', '#2f9e6e', '#f2b134', '#7a4fbf', '#e86a92', '#f4ead8', '#30343f'];
  const fem = chance(0.5);
  const beard = !fem && chance(0.25);
  return {
    seed, fem,
    h: r.range(0.9, 1.08),
    w: r.range(0.85, 1.2),
    belly: chance(0.25) ? r.range(0.3, 1) : 0,
    jawW: r.range(0.76, 0.96),
    nose: r.range(0.75, 1.35),
    skin: pick(['#ffdcc0', '#f6c9a2', '#e0a878', '#c68a5c', '#9a6440', '#6e452c']),
    hair: pick(fem ? ['bob', 'long', 'pony', 'bun', 'curly', 'afro', 'short'] : ['short', 'side', 'pomp', 'buzz', 'bald', 'curly', 'afro', 'mohawk']),
    hairColor: pick(['#2a2018', '#5a3a22', '#a8672c', '#e2bd6a', '#b5432a', '#9a9a9e']),
    hat: chance(0.2) ? pick(['beret', 'fedora', 'cap', 'beanie']) : null,
    hatColor: pick(cloth),
    topStyle: pick(['tee', 'polo', 'shirt', 'sweater', 'hoodie', 'jacket', 'blazer', 'tank', ...(fem ? ['dress', 'dress'] : [])]),
    top: pick(cloth),
    jacket: undefined,
    stripe: chance(0.2) ? pick(cloth) : null,
    tie: !fem && chance(0.3) ? pick(cloth) : null,
    pants: pick(['#22244a', '#3b4a5e', '#5b4636', '#2b2b2e', '#8a7f6a']),
    shoes: pick(['#2a1e1a', '#1b1b1f', '#7a3b2a', '#e8e2d6']),
    eye: pick(['#2a1a14', '#3a2a18', '#1f3b55', '#2e4a2c']),
    beard,
    mustache: !fem && chance(beard ? 0.6 : 0.1),
    glasses: chance(0.25) ? '#2a1a20' : null,
    earring: fem && chance(0.4) ? '#f2c14e' : null,
  };
}

/** @type {Person} */
let person = null;

function parseObject(text, name) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} isn't valid JSON: ${error.message}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be a JSON object.`);
  return value;
}

function readOptions() {
  try {
    return parseObject(personOptionsEditor.value, 'Person Data Option');
  } catch (error) {
    optionsPanel.open = true;
    throw error;
  }
}

function show(seed, importedLook = null) {
  seed = Math.trunc(Number(seed)) || 0;
  const look = importedLook || (lookMode.value === 'custom' ? parseObject(lookEditor.value, 'Look data') : lookFromSeed(seed));
  const options = readOptions();
  input.value = seed;
  history.replaceState(null, '', '#' + seed);
  const yaw = person ? person.root.rotation.y : 0;
  const nextPerson = new Person(look, options);
  nextPerson.root.position.set(0, 0, 0);
  nextPerson.root.rotation.y = yaw;
  nextPerson.setBase(expressionSelect.value || 'calm');
  person?.dispose();
  person = nextPerson;
  currentLookData = structuredClone(look);
  scene.add(person.root);
  lookEditor.value = JSON.stringify(currentLookData, null, 2);
  lookStatus.textContent = importedLook ? 'Imported look applied.' : 'Look applied.';
}

const randomSeed = () => Math.floor(Math.random() * 1000000);
const showError = error => {
  lookStatus.textContent = error.message;
  lookPanel.open = true;
};
const safeShow = (seed, data = null) => {
  try {
    show(seed, data);
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
};
function showSeed(seed) {
  if (safeShow(seed) && lookMode.value === 'custom') {
    lookStatus.textContent = 'Custom JSON is active, so the seed does not change the look. Switch Look mode to Seeded.';
    lookPanel.open = true;
  }
}
document.getElementById('seed_form').addEventListener('submit', event => {
  event.preventDefault();
  showSeed(input.value);
});
document.getElementById('seed_random').addEventListener('click', () => showSeed(randomSeed()));
addEventListener('hashchange', () => showSeed(location.hash.slice(1)));

for (const name of Object.keys(FACES)) {
  const option = document.createElement('option');
  option.value = name;
  option.textContent = name;
  expressionSelect.append(option);
}
expressionSelect.value = 'calm';
expressionSelect.addEventListener('change', () => {
  person?.setBase(expressionSelect.value);
  lookStatus.textContent = `Expression: ${expressionSelect.value}`;
});
lookMode.addEventListener('change', () => {
  safeShow(input.value);
});
document.getElementById('apply_look').addEventListener('click', () => {
  // Stay seeded when only the options changed.
  if (lookEditor.value !== JSON.stringify(currentLookData, null, 2)) lookMode.value = 'custom';
  safeShow(input.value);
});
for (const editor of [lookEditor, personOptionsEditor]) {
  editor.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) document.getElementById('apply_look').click();
  });
}
document.getElementById('import_look').addEventListener('click', () => document.getElementById('look_file').click());
document.getElementById('look_file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    lookMode.value = 'custom';
    lookEditor.value = JSON.stringify(data, null, 2);
    safeShow(data?.seed ?? input.value, data);
  } catch (error) {
    showError(new Error(`Could not import: ${error.message}`));
  } finally {
    event.target.value = '';
  }
});
document.getElementById('export_look').addEventListener('click', () => {
  try {
    const data = lookMode.value === 'custom' ? parseObject(lookEditor.value, 'Look data') : currentLookData;
    if (!data) throw new Error('There is no look to export yet.');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `person-look-${data.seed ?? 'custom'}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    lookStatus.textContent = 'Look JSON exported.';
  } catch (error) {
    showError(error);
  }
});

// Drag with mouse or one finger to orbit; pinch and wheel to zoom.
const pointers = new Map();
let lastDrag = null;
let lastPinch = null;
const pointerDistance = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

canvas.addEventListener('pointerdown', event => {
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) lastDrag = { x: event.clientX, y: event.clientY };
  if (pointers.size === 2) lastPinch = pointerDistance();
});
canvas.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  const previous = pointers.get(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size >= 2) {
    const distance = pointerDistance();
    if (lastPinch && distance > 0) cameraDistance = clamp(cameraDistance * lastPinch / distance, 2.5, 9);
    lastPinch = distance;
    updateCamera();
    return;
  }
  if (lastDrag) {
    cameraYaw -= (event.clientX - previous.x) * 0.006;
    cameraPitch = clamp(cameraPitch + (event.clientY - previous.y) * 0.006, -0.22, 1.12);
    updateCamera();
  }
  lastDrag = { x: event.clientX, y: event.clientY };
});
function endPointer(event) {
  pointers.delete(event.pointerId);
  lastPinch = null;
  lastDrag = pointers.size === 1 ? { ...pointers.values().next().value } : null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', endPointer);
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  cameraDistance = clamp(cameraDistance * Math.exp(event.deltaY * 0.001), 2.5, 9);
  updateCamera();
}, { passive: false });

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  updateCamera();
}
addEventListener('resize', resize);
resize();

safeShow(location.hash.slice(1) || randomSeed());

let lastReadout = '';

function frame(dt) {
  if (!person) return;
  const t = NOW.t;
  if (lookAtCamera.checked) person.c.look.copy(camera.position);
  else person.c.look.set(0, 1.5, 5);
  person.root.updateMatrixWorld(true);
  person.update(dt, t, t * 2);
  const p = person.root.position;
  // Non-breaking spaces keep the gaps visible in HTML.
  const readout = `X ${p.x.toFixed(2)}\u00a0\u00a0 Y ${p.y.toFixed(2)}\u00a0\u00a0 Z ${p.z.toFixed(2)}`;
  if (readout !== lastReadout) positionReadout.textContent = lastReadout = readout;
}

function render() {
  const R = renderer;
  R.clear();
  NOW.frame++;
  PEOPLE.drawing = true;
  try {
    effect.render(scene, camera);
    R.clearDepth();
  } finally {
    PEOPLE.drawing = false;
  }
}

function tick(draw) {
  const n = performance.now();
  let dt = (n - (NOW.last || n)) / 1000;
  NOW.last = n;
  dt = clamp(dt, 0, 0.1);
  NOW.dt = dt;
  NOW.t += dt;

  try {
    frame(dt);
  } catch (err) {
    tick.errs ??= 0;
    if (tick.errs++ < 5) console.error(err);
  }
  if (draw) render();
}

function loop() {
  requestAnimationFrame(loop);
  tick(true);
}

requestAnimationFrame(loop);