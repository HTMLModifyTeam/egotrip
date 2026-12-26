import * as THREE from 'three';
import { pick } from '../../../../js/utils/Random.js';

// [badge, title, subtitle, art, background, ink]
const ADS = [
  ['신제품', '픽셀 콜라', '톡 쏘는 8비트의 맛', '🥤', '#2f5bd8', '#ffffff'],
  ['신제품', '무선 게임패드', '지금 예약 판매', '🎮', '#13a08a', '#fff4de'],
  ['영화 개봉', '심의 대작전', '1월 1일 대개봉', '🎬', '#14111c', '#ffd34d'],
  ['영화 개봉', '최후의 세이브', '절찬 상영 중', '🍿', '#6b1020', '#ffe9c9'],
  ['게임 출시', '던전 분식왕', '오늘 정식 출시', '🕹️', '#4a2a7a', '#ffffff'],
  ['광고', '따뜻한 겨울 패딩', '최대 50% 할인', '🧥', '#e8eef5', '#14315c'],
  ['광고', '새해 헬스 특가', '3개월 등록 시 1개월', '💪', '#221a2b', '#ffe36b'],
  ['광고', '치킨은 역시', '야식 배달 24시', '🍗', '#ffbf2e', '#7a1f10'],
];
const INQUIRY = ['광고 문의', '이 자리에 광고하세요', '010-0000-0000', '📢', '#fff4de', '#c0261c'];
const cache = new Map(), shape = new THREE.PlaneGeometry(1, .5);

/** A billboard face of the given width (height is half of it). Textures are drawn once per ad. */
export default function billboard(width, inquiry = false) {
  const ad = inquiry || Math.random() < .12 ? INQUIRY : pick(ADS);
  if (!cache.has(ad)) {
    const [badge, title, sub, art, bg, ink] = ad, c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.fillStyle = g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(10, 10, 492, 236);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '700 30px sans-serif'; g.fillText(badge, 36, 52, 300);
    g.font = '900 62px sans-serif'; g.fillText(title, 36, 128, 330);
    g.font = '700 30px sans-serif'; g.fillText(sub, 36, 202, 330);
    g.textAlign = 'center'; g.font = '110px sans-serif'; g.fillText(art, 432, 130);
    const map = new THREE.CanvasTexture(c);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    cache.set(ad, new THREE.MeshBasicMaterial({ map }));
  }
  const mesh = new THREE.Mesh(shape, cache.get(ad));
  mesh.scale.set(width, width, 1);
  return mesh;
}