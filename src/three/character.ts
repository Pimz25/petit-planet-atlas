// Builds the whole 3D character for an outfit: body, face, hair and one
// template garment per worn item, each sized from the body measurements.
import {
  BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Material, Matrix4, Mesh,
  MeshToonMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, TorusGeometry, Vector2, Vector3,
} from 'three';
import { COLOR_HEX, type Catalog, type EquipSlot, imageUrl, type Item } from '../lib/data';
import type { Outfit } from '../lib/outfit';
import { arm, B, capsule, ellipsoid, headPatch, headPoint, latheShape, leg, torsoGeometry, torsoR, torsoShell, tube } from './body';
import { FACE, paintFace } from './face';
import {
  backKind, bottomKind, faceKind, hairKind, hatKind, onePieceKind, shoeKind, sockKind, topKind,
} from './kinds';
import { cutout, loadTexture, planarUV, plain, printed, setMap, toonRamp } from './material';

export const DEFAULT_SKIN = '#f3d6bd';
const DEFAULT_HAIR = '#6e4c3c';
const DEFAULT_EYE = '#6b4632';
const BASE_TOP = '#fbf5ea';
const BASE_BOTTOM = '#efe3cf';

export interface Built {
  group: Group;
  ready: Promise<void>;
  dispose: () => void;
}

function baseColor(it: Item): string {
  return it.palette?.[0] ?? COLOR_HEX[it.colors[0]] ?? '#d9cbb2';
}
function accentColor(it: Item): string {
  return it.palette?.[1] ?? baseColor(it);
}

const SIDES = [-1, 1] as const;

export function buildCharacter(outfit: Outfit, catalog: Catalog): Built {
  const group = new Group();
  const waits: Promise<unknown>[] = [];
  const disposables: { geometry: BufferGeometry; material: Material | Material[] }[] = [];

  const get = (slot: EquipSlot): Item | undefined => {
    const id = outfit[slot];
    return id ? catalog.byId.get(id) : undefined;
  };
  const add = (geometry: BufferGeometry, material: Material, name?: string) => {
    const m = new Mesh(geometry, material);
    if (name) m.name = name;
    group.add(m);
    disposables.push(m);
    return m;
  };
  /** Flat cut-outs that turn to face the camera (see applyBillboards). */
  const addBillboard = (at: Vector3, outward: number, mesh: Mesh, front = 0) => {
    const pivot = new Group();
    pivot.position.copy(at);
    pivot.userData.billboard = { outward, side: Math.sign(at.x), front };
    pivot.add(mesh);
    group.add(pivot);
    disposables.push(mesh);
  };
  /** One garment = several parts sharing one material and one front print. */
  const garment = (it: Item, parts: BufferGeometry[], facing: 1 | -1 = 1, print = true) => {
    const mat = printed(baseColor(it), facing);
    if (print) {
      planarUV(parts, undefined, facing === -1);
      const url = imageUrl(it);
      if (url) waits.push(loadTexture(url).then((t) => setMap(mat, t)));
    }
    for (const g of parts) add(g, mat, `${it.equip}:${it.id}`);
    return mat;
  };

  const skin = get('skin')?.swatch ?? DEFAULT_SKIN;
  const hairstyle = get('hairstyle');
  const hairColor = get('haircolor')?.swatch ?? hairstyle?.palette?.[0] ?? DEFAULT_HAIR;
  const skinMat = plain(skin);

  // ---- body ------------------------------------------------------------
  add(torsoGeometry(), skinMat, 'body');
  add(tube(new Vector3(0, 0.98, 0), new Vector3(0, 1.16, 0), 0.068, 0.068, false), skinMat, 'body');
  for (const s of SIDES) {
    const l = leg(s);
    add(capsule(l.top, l.bottom.clone().setY(B.legBottom + B.legR), B.legR), skinMat, 'body');
    const a = arm(s);
    add(capsule(a.shoulder, a.at(B.armLen), B.armR), skinMat, 'body');
    add(ellipsoid(a.shoulder, new Vector3(0.062, 0.062, 0.062)), skinMat, 'body');
    if (!get('hand')) add(ellipsoid(a.hand, new Vector3(B.handR, B.handR * 1.1, B.handR * 0.85)), skinMat, 'body');
    add(ellipsoid(new Vector3(s * 0.43, 1.47, 0), new Vector3(0.06, 0.08, 0.05)), skinMat, 'body');
  }
  add(ellipsoid(B.head, B.headScale.clone().multiplyScalar(B.headR), 48, 32), skinMat, 'body');

  // ---- face ------------------------------------------------------------
  const face = paintFace({
    eyeColor: get('eyecolor')?.swatch ?? DEFAULT_EYE,
    eyeTint: Boolean(get('eyecolor')),
    eyes: get('eyes'),
    brows: get('brows'),
    decal: get('face') && faceKind(get('face')!).startsWith('decal') ? get('face') : undefined,
  });
  waits.push(face.ready);
  const faceMat = new MeshToonMaterial({
    map: face.texture, gradientMap: toonRamp(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  faceMat.userData.outlineParameters = { visible: false };
  add(headPatch(B.headR + 0.002, FACE.phiStart, FACE.phiLength, FACE.thetaStart, FACE.thetaLength), faceMat, 'face');

  // ---- hair ------------------------------------------------------------
  buildHair(hairstyle, hairColor, add);

  // ---- clothes ---------------------------------------------------------
  const onepiece = get('onepiece');
  const top = get('top');
  const bottom = get('bottom');

  if (onepiece) garment(onepiece, onePieceParts(onepiece));
  if (!onepiece && !top) add(torsoShell(0.62, 1.02, 0.01), plain(BASE_TOP), 'base');
  if (!onepiece && !bottom) {
    const mat = plain(BASE_BOTTOM);
    add(torsoShell(0.545, 0.7, 0.013), mat, 'base');
    for (const s of SIDES) add(tube(new Vector3(s * B.legX, 0.5, 0), new Vector3(s * B.legX, 0.62, 0), B.legR + 0.018), mat, 'base');
  }

  const socks = get('socks');
  if (socks) garment(socks, sockParts(socks));
  const shoes = get('footwear');
  if (shoes) garment(shoes, shoeParts(shoes));
  else {
    const mat = plain('#f8f1e4');
    for (const s of SIDES) add(ellipsoid(new Vector3(s * B.legX, 0.05, 0.035), new Vector3(0.082, 0.054, 0.122)), mat, 'base');
  }
  if (bottom) garment(bottom, bottomParts(bottom));
  if (top) garment(top, topParts(top));

  const gloves = get('hand');
  if (gloves) {
    const mat = plain(baseColor(gloves));
    for (const s of SIDES) {
      const a = arm(s);
      add(ellipsoid(a.hand, new Vector3(B.handR + 0.01, B.handR * 1.1 + 0.01, B.handR * 0.85 + 0.01)), mat, `hand:${gloves.id}`);
      add(tube(a.at(B.armLen - 0.07), a.at(B.armLen + 0.01), B.armR + 0.018, B.armR + 0.022), mat, `hand:${gloves.id}`);
    }
  }

  const held = get('handheld');
  if (held) {
    const H = /(umbrella|staff|wand|parasol|sword|broom)/i.test(held.name) ? 0.85 : 0.45;
    const W = Math.min(H * (held.aspect ?? 0.6), 0.8);
    const hand = arm(1).hand;
    const url = imageUrl(held);
    if (url) {
      waits.push(
        loadTexture(url).then((t) => {
          if (!t) return;
          addBillboard(hand.clone().setZ(0.06), W * 0.28, new Mesh(new PlaneGeometry(W, H).translate(0, H * 0.3, 0), cutout(t)));
        }),
      );
    }
  }

  const back = get('back');
  if (back) {
    const kind = backKind(back);
    if (kind === 'wings') {
      const W = 1.35;
      const H = W / (back.aspect ?? 1.6);
      const url = imageUrl(back);
      if (url) {
        waits.push(
          loadTexture(url).then((t) => {
            if (!t) return;
            const mat = cutout(t);
            for (const s of SIDES) add(halfPlane(W, H, s, s * 0.5).translate(0, 0.98, -0.21), mat, `back:${back.id}`);
          }),
        );
      }
    } else if (kind === 'cape') {
      const pts: Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const y = 0.41 + (i / 12) * 0.62;
        pts.push(new Vector2(Math.max(torsoR(y), 0.17) + 0.035 + (1.03 - y) * 0.3, y));
      }
      const cape = new LatheGeometry(pts, 32, Math.PI * 0.5, Math.PI).applyMatrix4(new Matrix4().makeScale(1, 1, 0.85));
      garment(back, [cape], -1);
    } else {
      const parts = [ellipsoid(new Vector3(0, 0.82, -0.2), new Vector3(0.2, 0.22, 0.085))];
      for (const s of SIDES) {
        parts.push(tube(new Vector3(s * 0.1, 1.0, -0.12), new Vector3(s * 0.13, 0.95, 0.13), 0.022));
        parts.push(tube(new Vector3(s * 0.13, 0.95, 0.13), new Vector3(s * 0.13, 0.74, 0.12), 0.022));
      }
      garment(back, parts, -1);
    }
  }

  const faceItem = get('face');
  const ear = get('ear') ?? (faceItem && faceKind(faceItem) === 'earring' ? faceItem : undefined);
  if (ear) {
    const m1 = plain(accentColor(ear));
    const m2 = plain(baseColor(ear));
    for (const s of SIDES) {
      // hung just outside the side locks so they stay visible
      add(ellipsoid(new Vector3(s * 0.47, 1.38, 0.03), new Vector3(0.03, 0.03, 0.03)), m1, `ear:${ear.id}`);
      add(new OctahedronGeometry(0.06).applyMatrix4(new Matrix4().compose(new Vector3(s * 0.48, 1.28, 0.03), new Quaternion(), new Vector3(0.8, 1.25, 0.8))), m2, `ear:${ear.id}`);
    }
  }

  if (faceItem && faceKind(faceItem) === 'glasses') buildGlasses(faceItem, add);

  const hat = get('headwear');
  if (hat) buildHat(hat, garment, addBillboard, waits);

  return {
    group,
    ready: Promise.all(waits).then(() => undefined),
    dispose: () => {
      for (const d of disposables) {
        d.geometry.dispose();
        for (const m of Array.isArray(d.material) ? d.material : [d.material]) m.dispose();
      }
      face.texture.dispose();
    },
  };
}

// ---- garment templates ---------------------------------------------------

const sleeve = (s: 1 | -1, t1: number, r0: number, r1: number) => {
  const a = arm(s);
  return tube(a.at(-0.01), a.at(t1), r0, r1);
};
const shoulderBall = (s: 1 | -1, r: number) => ellipsoid(arm(s).shoulder, new Vector3(r, r, r));
const legTube = (s: 1 | -1, y0: number, y1: number, r0: number, r1 = r0) =>
  tube(new Vector3(s * B.legX, y0, 0), new Vector3(s * B.legX, y1, 0), r0, r1);

function topParts(it: Item): BufferGeometry[] {
  const kind = topKind(it);
  const parts: BufferGeometry[] = [];
  if (kind === 'sleeveless') {
    parts.push(torsoShell(0.6, 1.0, 0.018));
    return parts;
  }
  if (kind === 'long') {
    parts.push(torsoShell(0.52, 1.045, 0.03, (y) => (y < 0.64 ? (0.64 - y) * 0.45 : 0)));
    for (const s of SIDES) {
      parts.push(sleeve(s, B.armLen - 0.02, B.armR + 0.03, B.armR + 0.038));
      parts.push(shoulderBall(s, 0.088));
    }
    return parts;
  }
  parts.push(torsoShell(0.6, 1.045, 0.022, (y) => (y < 0.66 ? (0.66 - y) * 0.4 : 0)));
  for (const s of SIDES) {
    parts.push(sleeve(s, 0.15, B.armR + 0.028, B.armR + 0.036));
    parts.push(shoulderBall(s, 0.082));
  }
  return parts;
}

function skirtProfile(it: Item, waistY: number, offset: number): [number, number][] {
  const n = it.name.toLowerCase();
  const pencil = n.includes('pencil');
  const long = /(midi|long|maxi)/.test(n);
  const hemY = long ? 0.28 : pencil ? 0.5 : 0.44;
  const hemR = pencil ? 0.23 : long ? 0.36 : 0.32;
  const steps = 10;
  const pts: [number, number][] = [];
  // listed hem first (bottom to top) so the lathe's normals face outwards
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 at hem, 1 at waist
    const y = hemY + (waistY - hemY) * t;
    const body = Math.max(torsoR(Math.max(y, 0.6)), 0.19) + offset;
    pts.push([hemR + (body - hemR) * Math.pow(t, 0.7), y]);
  }
  return pts;
}

function bottomParts(it: Item): BufferGeometry[] {
  const kind = bottomKind(it);
  if (kind === 'skirt') return [latheShape(skirtProfile(it, 0.75, 0.025), 0.86)];
  const parts = [torsoShell(0.53, 0.75, 0.026)];
  for (const s of SIDES) {
    if (kind === 'pants') parts.push(legTube(s, 0.07, 0.6, B.legR + 0.02, B.legR + 0.032));
    else parts.push(legTube(s, 0.4, 0.6, B.legR + 0.035, B.legR + 0.038));
  }
  return parts;
}

function onePieceParts(it: Item): BufferGeometry[] {
  const kind = onePieceKind(it);
  const parts: BufferGeometry[] = [];
  if (kind === 'dress' || kind === 'longdress') {
    parts.push(torsoShell(0.7, 1.045, 0.022));
    const long = kind === 'longdress';
    const prof = skirtProfile({ ...it, name: long ? 'long' : it.name }, 0.76, 0.026);
    if (long) prof[0] = [0.4, 0.1]; // floor-length hem
    parts.push(latheShape(prof, 0.88));
    for (const s of SIDES) {
      if (long) {
        parts.push(sleeve(s, B.armLen - 0.01, B.armR + 0.03, B.armR + 0.08));
        parts.push(shoulderBall(s, 0.09));
      } else parts.push(shoulderBall(s, 0.085));
    }
    return parts;
  }
  const onesie = kind === 'onesie';
  const off = onesie ? 0.04 : 0.024;
  parts.push(torsoShell(0.53, 1.05, off));
  for (const s of SIDES) {
    parts.push(legTube(s, onesie ? 0.06 : 0.08, 0.6, B.legR + off, B.legR + off + 0.01));
    parts.push(sleeve(s, onesie ? B.armLen : 0.15, B.armR + off, B.armR + off + 0.008));
    parts.push(shoulderBall(s, 0.08 + off));
  }
  if (onesie) {
    // hood: shell around the back and top of the head, face left open
    parts.push(headPatch(B.headR + 0.06, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, 2.3));
    parts.push(headPatch(B.headR + 0.061, 0, Math.PI * 2, 0, 0.72));
  }
  return parts;
}

function sockParts(it: Item): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const n = it.name.toLowerCase();
  const tights = sockKind(it) === 'tights';
  const topY = tights ? 0.62 : n.includes('ankle') ? 0.13 : /(knee|long|over)/.test(n) ? 0.44 : 0.27;
  for (const s of SIDES) {
    parts.push(legTube(s, 0.06, topY, B.legR + 0.008, B.legR + (tights ? 0.01 : 0.014)));
    parts.push(ellipsoid(new Vector3(s * B.legX, 0.05, 0.035), new Vector3(0.082, 0.056, 0.124)));
  }
  if (tights) parts.push(torsoShell(0.545, 0.68, 0.009));
  return parts;
}

function shoeParts(it: Item): BufferGeometry[] {
  const kind = shoeKind(it);
  const parts: BufferGeometry[] = [];
  for (const s of SIDES) {
    const x = s * B.legX;
    if (kind === 'sandals') {
      parts.push(new CylinderGeometry(0.09, 0.09, 0.022, 24).applyMatrix4(new Matrix4().compose(new Vector3(x, 0.011, 0.04), new Quaternion(), new Vector3(1, 1, 1.45))));
      parts.push(tube(new Vector3(x - 0.07, 0.03, 0.08), new Vector3(x + 0.07, 0.03, 0.08), 0.018));
      continue;
    }
    parts.push(ellipsoid(new Vector3(x, 0.058, 0.045), new Vector3(0.094, 0.066, 0.14)));
    parts.push(new CylinderGeometry(0.098, 0.098, 0.026, 24).applyMatrix4(new Matrix4().compose(new Vector3(x, 0.013, 0.045), new Quaternion(), new Vector3(1, 1, 1.45))));
    if (kind === 'boots') parts.push(legTube(x > 0 ? 1 : -1, 0.06, 0.32, B.legR + 0.032, B.legR + 0.04));
  }
  return parts;
}

// ---- hair ------------------------------------------------------------------

type Adder = (g: BufferGeometry, m: Material, name?: string) => Mesh;

function buildHair(style: Item | undefined, color: string, add: Adder) {
  const mat = plain(color);
  const name = style ? `hairstyle:${style.id}` : 'hair';
  const kind = hairKind(style);
  const r = B.headR;
  const put = (g: BufferGeometry) => add(g, mat, name);

  put(headPatch(r + 0.03, 0, Math.PI * 2, 0, 0.98));
  const backLen = kind === 'bob' ? 2.55 : kind === 'long' ? 2.6 : 2.45;
  put(headPatch(r + 0.026, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, backLen));
  // fringe clumps over the forehead
  for (let i = -3; i <= 3; i++) {
    const phi = Math.PI / 2 + i * 0.16;
    const root = headPoint(r + 0.028, phi, 0.88);
    const tip = headPoint(r + 0.05, phi + i * 0.025, 1.3 - Math.abs(i) * 0.035);
    put(tube(root, tip, 0.085, 0.006, false));
  }
  // side locks
  const lockEnd = kind === 'bob' ? 2.15 : kind === 'long' ? 2.2 : 1.85;
  for (const s of SIDES) {
    const phi = Math.PI / 2 - s * 0.82;
    put(tube(headPoint(r + 0.03, phi, 0.95), headPoint(r + 0.05, phi, lockEnd), kind === 'bob' ? 0.1 : 0.075, 0.015, false));
  }
  const n = style?.name.toLowerCase() ?? '';
  if (kind === 'long') put(ellipsoid(new Vector3(0, 1.12, -0.2), new Vector3(0.38, 0.52, 0.14)));
  if (kind === 'ponytail') {
    put(ellipsoid(new Vector3(0, 1.66, -0.4), new Vector3(0.07, 0.07, 0.07)));
    put(capsule(new Vector3(0, 1.6, -0.46), new Vector3(0, 1.08, -0.42), 0.1));
  }
  if (kind === 'pigtails') {
    const braids = n.includes('braid');
    for (const s of SIDES) {
      const a = new Vector3(s * 0.43, 1.6, -0.08);
      const b = new Vector3(s * (braids ? 0.4 : 0.56), braids ? 1.0 : 1.08, -0.06);
      put(ellipsoid(a, new Vector3(0.075, 0.075, 0.075)));
      put(capsule(a, b, braids ? 0.065 : 0.1));
    }
  }
  if (kind === 'bun') {
    if (/(double|twin|space)/.test(n)) for (const s of SIDES) put(ellipsoid(new Vector3(s * 0.3, 1.88, -0.05), new Vector3(0.14, 0.14, 0.14)));
    else put(ellipsoid(new Vector3(0, 1.97, -0.14), new Vector3(0.17, 0.15, 0.17)));
  }
  if (kind === 'curly') {
    for (let k = 0; k < 14; k++) {
      const phi = Math.PI / 2 + 0.95 + (k / 13) * (Math.PI * 2 - 1.9);
      put(ellipsoid(headPoint(r + 0.05, phi, 1.55 + (k % 2) * 0.35), new Vector3(0.1, 0.1, 0.1)));
    }
    for (let k = 0; k < 8; k++) put(ellipsoid(headPoint(r + 0.04, (k / 8) * Math.PI * 2, 0.55), new Vector3(0.11, 0.1, 0.11)));
  }
}

// ---- headwear / glasses ----------------------------------------------------

function buildHat(
  it: Item,
  garment: (it: Item, parts: BufferGeometry[], facing?: 1 | -1, print?: boolean) => MeshToonMaterial,
  addBillboard: (at: Vector3, outward: number, mesh: Mesh, front?: number) => void,
  waits: Promise<unknown>[],
) {
  const kind = hatKind(it);
  const r = B.headR;
  const at = (y: number) => new Matrix4().makeTranslation(0, y, 0);
  const brim = (inner: number, outer: number, y: number, tilt = 0) =>
    latheShape([[inner, y + 0.012], [outer, y + 0.004], [outer, y - 0.012], [inner, y - 0.008]], 0.94).applyMatrix4(
      new Matrix4().makeRotationX(tilt).premultiply(at(0)),
    );

  if (kind === 'brim') {
    const crown = latheShape([[0.36, 1.76], [0.37, 1.9], [0.32, 2.0], [0.0, 2.03]], 0.95);
    garment(it, [crown, brim(0.34, 0.64, 1.77, -0.06)]);
  } else if (kind === 'cone') {
    const cone = latheShape([[0.37, 1.76], [0.33, 1.88], [0.18, 2.12], [0.0, 2.42]], 0.95);
    garment(it, [cone, brim(0.35, 0.6, 1.77)]);
  } else if (kind === 'cap') {
    const dome = headPatch(r + 0.06, 0, Math.PI * 2, 0, 1.12); // above the hair (r + 0.03)
    const visor = new CylinderGeometry(0.3, 0.3, 0.02, 32, 1, false, -Math.PI / 2, Math.PI)
      .applyMatrix4(new Matrix4().makeScale(1, 1, 0.9))
      .applyMatrix4(new Matrix4().makeRotationX(0.18))
      .applyMatrix4(new Matrix4().makeTranslation(0, 1.76, 0.24));
    garment(it, /visor/i.test(it.name) ? [headPatch(r + 0.055, 0, Math.PI * 2, 0.62, 0.36), visor] : [dome, visor]);
  } else if (kind === 'beret') {
    const beret = ellipsoid(new Vector3(0.05, 1.86, -0.02), new Vector3(0.5, 0.14, 0.47)).applyMatrix4(
      new Matrix4().makeTranslation(-0.05, -1.86, 0.02).premultiply(new Matrix4().makeRotationZ(-0.14)).premultiply(new Matrix4().makeTranslation(0.05, 1.86, -0.02)),
    );
    garment(it, [beret, ellipsoid(new Vector3(0.0, 2.0, -0.02), new Vector3(0.03, 0.04, 0.03))]);
  } else if (kind === 'helmet') {
    garment(it, [
      headPatch(r + 0.07, 0, Math.PI * 2, 0, 0.95),
      headPatch(r + 0.068, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, 1.95),
    ], 1, false);
  } else if (kind === 'dome') {
    // novelty hats (plush, animal, ribboned…) have no common shape: show the
    // icon itself sitting on the head, always facing the viewer
    const url = imageUrl(it);
    if (url) {
      const W = 0.86;
      const H = Math.min(W / (it.aspect ?? 1.2), 0.72);
      waits.push(
        loadTexture(url).then((t) => {
          if (t) addBillboard(B.head.clone(), 0, new Mesh(new PlaneGeometry(W, H).translate(0, 0.14 + H * 0.36, 0), cutout(t)), 0.46);
        }),
      );
    }
  } else {
    // band: a thin arc over the head, plus the icon itself as the decoration
    const band = new TorusGeometry(r + 0.045, 0.026, 10, 48, Math.PI)
      .applyMatrix4(new Matrix4().makeScale(1, B.headScale.y, 1))
      .applyMatrix4(new Matrix4().makeRotationX(-0.25))
      .applyMatrix4(new Matrix4().makeTranslation(B.head.x, B.head.y, B.head.z - 0.02));
    const parts: BufferGeometry[] = [band];
    if (/headphones/i.test(it.name)) {
      for (const s of SIDES) {
        parts.push(new CylinderGeometry(0.1, 0.1, 0.07, 24).applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2)).applyMatrix4(new Matrix4().makeTranslation(s * 0.46, 1.47, -0.02)));
      }
      garment(it, parts, 1, false);
      return;
    }
    garment(it, parts, 1, false);
    const url = imageUrl(it);
    if (url) {
      const W = 0.95;
      const H = Math.min(W / (it.aspect ?? 1.4), 0.6);
      waits.push(
        loadTexture(url).then((t) => {
          if (t) addBillboard(new Vector3(0, 1.86, -0.02), 0, new Mesh(new PlaneGeometry(W, H).translate(0, H * 0.12, 0), cutout(t)));
        }),
      );
    }
  }
}

function buildGlasses(it: Item, add: Adder) {
  const frame = plain(/gold/i.test(it.name) ? '#c9a24a' : (it.palette?.find((c) => c) ?? '#333'));
  const lens = new MeshToonMaterial({ color: it.palette?.[1] ?? '#333', transparent: true, opacity: 0.55, gradientMap: toonRamp(), side: DoubleSide });
  lens.userData.outlineParameters = { visible: false };
  const sun = /sunglasses/i.test(it.name);
  const mono = /monocle/i.test(it.name);
  const theta = FACE.thetaStart + (FACE.eyeY / FACE.h) * FACE.thetaLength;
  const dphi = (FACE.eyeX / FACE.w) * FACE.phiLength;
  const centers: Vector3[] = [];
  for (const s of mono ? [1] : SIDES) {
    const phi = Math.PI / 2 - s * dphi;
    const c = headPoint(B.headR + 0.05, phi, theta);
    centers.push(c);
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), c.clone().sub(B.head).setY(0).normalize());
    const m = new Matrix4().compose(c, q, new Vector3(1, 0.9, 1));
    add(new TorusGeometry(0.105, 0.014, 8, 32).applyMatrix4(m), frame, `face:${it.id}`);
    if (sun) add(new CircleGeometry(0.1, 32).applyMatrix4(m), lens, `face:${it.id}`);
  }
  if (centers.length === 2) add(tube(centers[0].clone().setX(-0.12), centers[1].clone().setX(0.12), 0.012), frame, `face:${it.id}`);
}

/** Half of a W×H cut-out plane (side -1: left half of the image), hinged at x = 0 and turned by `turn`. */
function halfPlane(W: number, H: number, side: 1 | -1, turn: number): BufferGeometry {
  const g = new PlaneGeometry(W / 2, H).translate((side * W) / 4, 0, 0);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, side === -1 ? uv.getX(i) * 0.5 : 0.5 + uv.getX(i) * 0.5);
  return g.rotateY(turn);
}

/**
 * Keep flat cut-outs (handhelds, hair ornaments) facing the viewer while the
 * character turns by `angle` radians; side items swing outwards so they never
 * cover the body.
 */
export function applyBillboards(group: Group, angle: number) {
  for (const child of group.children) {
    const b = child.userData.billboard as { outward: number; side: number; front: number } | undefined;
    if (!b) continue;
    child.rotation.y = -angle;
    const mesh = child.children[0];
    // stickers sit in front of the face when seen from the front and sink into the
    // head plane from the side/back, so only the part above the head shows there
    if (mesh) mesh.position.set(b.outward * b.side * Math.cos(angle), 0, b.front * Math.max(0, Math.cos(angle)));
  }
}
