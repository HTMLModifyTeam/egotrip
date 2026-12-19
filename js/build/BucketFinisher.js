import { basicMat, glossMat } from '../objects/Material.js';
import { mergeUV } from '../utils/UV.js';
import { glowPointsVC, mergeVertexColors, toonVC } from '../utils/Vertex.js';

const GLOW_SMALL = { size: 0.5, opacity: 0.82, name: 'glowSmall' };
const GLOW_BIG = { size: 0.95, opacity: 0.72, name: 'glowBig' };

export default class BucketFinisher {
  constructor(venue, root, add) {
    this.venue = venue;
    this.root = root;
    this.add = add;
    this.buckets = venue._bk;
    this.mats = venue._mats;
  }

  static build(VENUE, root, add) {
    return new BucketFinisher(VENUE, root, add).finish();
  }

  geometryBuckets() {
    return [
      {
        key: 'shell',
        name: 'shell',
        cast: false,
        receive: true,
        material: () => toonVC({ outline: 0, soft: true })
      },
      {
        key: 'wood',
        name: 'wood',
        cast: true,
        receive: true,
        material: () => this.mats.matWalnut
      },
      {
        key: 'metal',
        name: 'metal',
        cast: false,
        receive: false,
        material: () => this.mats.matBrassVC
      },
      {
        key: 'dark',
        name: 'dark',
        cast: true,
        receive: false,
        material: () => glossMat('#ffffff', 0.5, { vc: true, outline: 0.003 })
      },
      {
        key: 'toon',
        name: 'toon',
        cast: true,
        receive: true,
        material: () => toonVC({ outline: 0.0045 })
      },
      {
        key: 'lit',
        name: 'lit',
        cast: false,
        receive: false,
        material: () => toonVC({
          outline: 0.004,
          emissive: '#fff0c8',
          emissiveIntensity: 0.8,
          soft: true
        })
      },
      {
        key: 'unlit',
        name: 'unlit',
        cast: false,
        receive: false,
        material: () => basicMat('#ffffff', { vc: true })
      }
    ];
  }

  buildGeometry() {
    for (const spec of this.geometryBuckets()) {
      const items = this.buckets[spec.key];
      if (!items || !items.length) continue;
      this.add(mergeVertexColors(items), spec.material(), spec.cast, spec.receive, spec.name);
    }
  }

  buildTextured() {
    const textured = this.buckets.textured;
    if (!textured) return;

    for (const { geos, mat } of Object.values(textured)) {
      if (!geos.length) continue;
      this.add(mergeUV(geos), mat, false, false, 'textured');
    }
  }

  buildGlow(key, config, animKey) {
    const items = this.buckets[key];
    if (!items || !items.length) return;

    const points = glowPointsVC(items, config.size, config.opacity);
    points.name = config.name;
    this.root.add(points);
    this.venue.anim[animKey] = points;
  }

  finish() {
    this.buildGeometry();
    this.buildTextured();
    this.buildGlow('glowS', GLOW_SMALL, 'glowSmall');
    this.buildGlow('glowB', GLOW_BIG, 'glowBig');
    delete this.venue._bk;
    return this;
  }
}