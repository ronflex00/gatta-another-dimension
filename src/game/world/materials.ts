import { MeshBasicMaterial, MeshPhongMaterial, MeshToonMaterial, type Material } from 'three'
import { toonRamp } from '../render/toon'
import type { Layer } from './buildingKit'

/** One material per render layer, all driven by vertex colours (shared by the city, props and cables). */
export const cityMaterials: Record<Layer, Material> = {
  solid: new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp }),
  // glowing surfaces skip tone mapping so warm windows and neon keep their saturation
  lit: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  'neon-red': new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  'neon-yellow': new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  'neon-cyan': new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  puddle: new MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: '#b9c6e8' }),
}
