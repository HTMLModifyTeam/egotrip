import { pick, rand } from '../../../../js/utils/Random.js';
const TOPS = ['#ee4a2c', '#2f5bd8', '#13a08a', '#ffbf2e', '#7b3fb0', '#ff7aa8', '#3aa860', '#8c6f5a', '#4a4f6a'];

/** Random body and clothes: height, weight, stripes and skirts. */
export function randomLook() {
  const striped = Math.random() < .35;
  const fem = Math.random() < .5;
  const skirt = fem && Math.random() < .6;
  const fat = Math.random() < .25;
  const top = pick(TOPS);

  return {
    skin: pick(['#f6c9a2', '#e8b088', '#fbd9bd', '#c98e65']), top, fem,
    pants: pick(['#22244a', '#3b3b3b', '#7a4222', '#56708f']),
    topStyle: skirt ? 'dress' : pick(striped ? ['tee', 'shirt'] : ['tee', 'hoodie', 'jacket', 'shirt']),
    dress: skirt ? pick(TOPS) : undefined,
    stripe: striped ? pick(['#fff4de', '#221a2b', '#ffe36b']) : undefined,
    w: fat ? rand(1.22, 1.4) : rand(.9, 1.08), belly: fat ? rand(.6, 1) : 0,
    h: rand(.82, 1.14),
    hair: pick(fem ? ['bob', 'long', 'pony', 'bun', 'curly'] : ['short', 'buzz', 'side', 'curly', 'bald']),
    hairColor: pick(['#2a2018', '#4a2f1d', '#1d1a18', '#8a5a2b', '#9a9a9a']),
    glasses: Math.random() < .2 ? '#221a2b' : null, seed: 1 + rand(0, 999) | 0,
  };
}