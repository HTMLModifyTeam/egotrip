import { pick, rand } from '../../../../js/utils/Random.js';
import { label } from './helpers.js';

const BANNERS = {
  store: [['📢 여름맞이… 아니 겨울 대세일', '#7b3fb0', '#ffffff'], ['✨ 신제품 출시! 픽셀 콜라', '#2f5bd8', '#ffffff'], ['✨ NEW 게임패드 입고', '#13a08a', '#fff4de']],
  food: [['🍗 치킨 한 마리 + 콜라', '#ffbf2e', '#7a1f10'], ['🍜 얼큰 라면 4,500원', '#c0261c', '#fff4de']],
  office: [['광고 문의 010-0000-0000', '#ffffff', '#c0261c'], ['이 자리에 광고하세요', '#ffe36b', '#14315c'], ['📢 헬스 3개월 특가', '#221a2b', '#ffe36b']],
};
const cache = new Map();

/** A banner that suits the building: 'store', 'food' or 'office'. */
export default function banner(width = 5, kind = 'office') {
  const design = pick(BANNERS[kind]);
  if (!cache.has(design)) cache.set(design, label(design[0], 5, .62, design[1], design[2]));
  const mesh = cache.get(design).clone();
  mesh.scale.setScalar(width / 5);
  mesh.rotation.z = rand(-.015, .015);
  return mesh;
}