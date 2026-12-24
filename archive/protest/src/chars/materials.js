import { PEOPLE_MAT } from '../../../../js/data/faces.js';
import { toonVC } from '../../../../js/utils/Vertex.js';

export function initPeopleMaterials() {
  PEOPLE_MAT.body = toonVC({ outline: 0.0055 });
  PEOPLE_MAT.face = toonVC({ outline: 0.0026, soft: true });
  PEOPLE_MAT.decal = toonVC({ outline: 0  });
}