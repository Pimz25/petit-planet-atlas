// Toon materials. Garments show the item icon printed on their front
// (or back, for backpacks/capes) and the icon's main colour elsewhere.
import {
  BufferGeometry, ClampToEdgeWrapping, Float32BufferAttribute, Color, DataTexture, DoubleSide, LinearMipmapLinearFilter,
  Material, MeshToonMaterial, NearestFilter, RedFormat, SRGBColorSpace, Texture, TextureLoader,
} from 'three';

let ramp: DataTexture | null = null;
/** 3-step light ramp for the soft anime look. */
export function toonRamp(): DataTexture {
  if (ramp) return ramp;
  ramp = new DataTexture(new Uint8Array([150, 210, 255]), 3, 1, RedFormat);
  ramp.minFilter = NearestFilter;
  ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const loader = new TextureLoader();
const cache = new Map<string, Promise<Texture | null>>();

/** Load (once) a same-origin texture; resolves null on error. */
export function loadTexture(url: string): Promise<Texture | null> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      loader.load(
        url,
        (t) => {
          t.colorSpace = SRGBColorSpace;
          t.wrapS = t.wrapT = ClampToEdgeWrapping;
          t.minFilter = LinearMipmapLinearFilter;
          t.anisotropy = 4;
          resolve(t);
        },
        undefined,
        () => resolve(null),
      );
    });
    cache.set(url, p);
  }
  return p;
}

export function plain(color: string | Color, opts: Partial<{ side: typeof DoubleSide; outline: boolean }> = {}): MeshToonMaterial {
  const m = new MeshToonMaterial({ color, gradientMap: toonRamp() });
  if (opts.side !== undefined) m.side = opts.side;
  if (opts.outline === false) m.userData.outlineParameters = { visible: false };
  return m;
}

/**
 * Material that blends `map` onto faces whose object-space normal points
 * towards `facing` (+1 front, -1 back). UVs must be planar (see planarUV).
 */
export function printed(base: string, facing: 1 | -1 = 1): MeshToonMaterial {
  const m = new MeshToonMaterial({ color: base, gradientMap: toonRamp(), side: DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFacing = { value: facing };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvObjN = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjN;\nuniform float uFacing;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec4 texel = texture2D( map, vMapUv );
  float inside = step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0);
  float front = smoothstep(0.08, 0.5, normalize(vObjN).z * uFacing);
  diffuseColor.rgb = mix(diffuseColor.rgb, texel.rgb, texel.a * front * inside);
#endif`,
      );
  };
  m.customProgramCacheKey = () => `printed${facing}`;
  return m;
}

/** Attach a texture once it has loaded. */
export function setMap(m: MeshToonMaterial, map: Texture | null) {
  if (!map) return;
  m.map = map;
  m.needsUpdate = true;
}

/** Flat cut-out (handhelds, wings): the icon itself, alpha-tested. */
export function cutout(map: Texture): MeshToonMaterial {
  const m = new MeshToonMaterial({ map, gradientMap: toonRamp(), side: DoubleSide, alphaTest: 0.4, transparent: false });
  m.userData.outlineParameters = { visible: false };
  return m;
}

/**
 * Give every geometry planar front-projection UVs over the rectangle
 * [minX..maxX] × [minY..maxY] (shared, so a garment made of several parts
 * shows one continuous print). With mirrorX the print is viewed from behind.
 */
export function planarUV(geoms: BufferGeometry[], rect?: { minX: number; maxX: number; minY: number; maxY: number }, mirrorX = false) {
  const r = rect ?? boundsXY(geoms);
  const w = r.maxX - r.minX || 1;
  const h = r.maxY - r.minY || 1;
  for (const g of geoms) {
    const pos = g.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - r.minX) / w;
      uv[i * 2] = mirrorX ? 1 - u : u;
      uv[i * 2 + 1] = (pos.getY(i) - r.minY) / h;
    }
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  }
  return r;
}

export function boundsXY(geoms: BufferGeometry[]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const g of geoms) {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, maxX, minY, maxY };
}

export function disposeMaterial(m: Material | Material[]) {
  for (const x of Array.isArray(m) ? m : [m]) x.dispose(); // textures are cached and shared: keep them
}
