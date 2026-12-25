import * as THREE from 'three';
import { pick, randi } from '../../../../js/utils/Random.js';

const KINDS = {
  wanted: { bg: '#e9d3a0', ink: '#4a2b12', title: '수 배', art: '🐛', lines: ['게임 버그', '현상금 500원', '말 안 듣는 NPC'] },
  help: { bg: '#ffffff', ink: '#14315c', title: '알바 구함', art: '🙋', lines: ['주말 가능자', '시급 협의', '초보 환영'] },
  protest: { bg: '#b3161b', ink: '#fff4de', title: '검열 반대', art: '✊', lines: ['기준을 공개하라', '게임은 죄가 없다', `토요일 ${randi(0, 23)}시 집결`] },
  food: { bg: '#ffbf2e', ink: '#7a1f10', title: '맛있다!', art: ['🍗', '🍜', '🍕'], lines: ['치킨 1+1', '떡볶이 4,000원', '피자 배달'] },
};

const cache = new Map(), shape = new THREE.PlaneGeometry(1, 1.4);
/** A random poster mesh. Textures are drawn once per variant and then shared. */
export default function poster(kind = pick(Object.keys(KINDS)), size = 1) {
  const k = KINDS[kind],
    line = pick(k.lines),
    art = [].concat(k.art)[k.lines.indexOf(line) % [].concat(k.art).length],
    key = kind + line;
  if (!cache.has(key)) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 358;
    const g = c.getContext('2d');
    g.fillStyle = k.bg;
    g.fillRect(0, 0, 256, 358);
    g.strokeStyle = g.fillStyle = k.ink;
    g.lineWidth = 8;
    g.strokeRect(10, 10, 236, 338);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 56px sans-serif';
    g.fillText(k.title, 128, 60, 220);
    g.font = '120px sans-serif';
    g.fillText(art, 128, 188);
    g.font = '700 34px sans-serif';
    g.fillText(line, 128, 305, 220);

    const map = new THREE.CanvasTexture(c);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, new THREE.MeshLambertMaterial({ map }));
  }
  const m = new THREE.Mesh(shape, cache.get(key));
  m.scale.setScalar(size);
  m.rotation.z = (Math.random() - .5) * .12;
  return m;
}