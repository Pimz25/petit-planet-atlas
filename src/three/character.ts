// Builds the whole 3D character for an outfit: body, face, hair and one
// template garment per worn item, each sized from the body measurements.
import {
  BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Material, Matrix4, Mesh,
  MeshToonMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, TorusGeometry, Vector2, Vector3,
} from 'three';
import { COLOR_HEX, type Catalog, type EquipSlot, imageUrl, type Item } from '../lib/data';
import type { Outfit } from '../lib/outfit';
import {
  arm, armShell, B, ellipsoid, FLOOR_LIFT, handParts, headPatch, headPoint, jaw, LAYER, latheShape, legGeometry, legShell, torsoGeometry, torsoR, torsoShell, tube, Y,
} from './body';
import { FACE, paintFace } from './face';
import {
  backKind, bottomKind, faceKind, type HairSpec, hairSpec, hatKind, onePieceKind, type ShoeKind, shoeKind, sockKind, topKind,
} from './kinds';
import { buildHair, earringX, type HairCover, hairCrown, hairRadius, hairSide } from './hair';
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
  group.position.y = FLOOR_LIFT; // feet on the ground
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
  const addBillboard = (at: Vector3, outward: number, mesh: Mesh, front = 0, name = 'billboard', always = false) => {
    mesh.name = name;
    const pivot = new Group();
    pivot.position.copy(at);
    pivot.userData.billboard = { outward, side: Math.sign(at.x), front, always };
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
  add(tube(new Vector3(0, 0.98, 0), new Vector3(0, 1.17, 0), 0.054, 0.05, false), skinMat, 'body');
  for (const s of SIDES) {
    add(legGeometry(s), skinMat, 'body');
    add(armShell(s, 0, B.armLen, 0), skinMat, 'body');
    add(ellipsoid(arm(s).shoulder, new Vector3(0.06, 0.06, 0.06)), skinMat, 'body');
    if (!get('hand')) for (const g of handParts(s)) add(g, skinMat, 'body');
    add(ellipsoid(new Vector3(s * 0.43, 1.47, 0), new Vector3(0.06, 0.08, 0.05)), skinMat, 'body');
  }
  add(jaw(ellipsoid(B.head, B.headScale.clone().multiplyScalar(B.headR), 48, 32)), skinMat, 'body');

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
  add(jaw(headPatch(B.headR + 0.002, FACE.phiStart, FACE.phiLength, FACE.thetaStart, FACE.thetaLength)), faceMat, 'face');

  // ---- hair ------------------------------------------------------------
  const hat = get('headwear');
  const onepiece = get('onepiece');
  const hatK = hat ? hatKind(hat) : null;
  const cover: HairCover =
    hatK === 'helmet' || (onepiece && onePieceKind(onepiece) === 'onesie') ? 'hood'
      : hatK === 'band' || hatK === 'headpiece' ? 'band'
        : hatK ? 'crown' : 'none';
  const hs = hairSpec(hairstyle);
  const faceItem = get('face');
  const ear = get('ear') ?? (faceItem && faceKind(faceItem) === 'earring' ? faceItem : undefined);
  buildHair(hs, hairColor, hairstyle ? `hairstyle:${hairstyle.id}` : 'hair', cover, add, Boolean(ear));

  // ---- clothes ---------------------------------------------------------
  const top = get('top');
  const bottom = get('bottom');

  if (onepiece) garment(onepiece, onePieceParts(onepiece));
  if (!onepiece && !top) {
    const mat = plain(BASE_TOP);
    add(torsoShell(0.4, 1.02, LAYER.underwear), mat, 'base');
    for (const s of SIDES) add(armShell(s, -0.02, 0.1, LAYER.underwear), mat, 'base');
  }
  if (!onepiece && !bottom) {
    const mat = plain(BASE_BOTTOM);
    add(torsoShell(0.19, 0.44, LAYER.underwear + 0.003), mat, 'base');
    for (const s of SIDES) add(legShell(s, 0.04, 0.27, LAYER.underwear + 0.003), mat, 'base');
  }

  const socks = get('socks');
  const shoes = get('footwear');
  const shoeK = shoes ? shoeKind(shoes) : null;
  if (socks) garment(socks, sockParts(socks, shoeK));
  if (shoes) garment(shoes, shoeParts(shoes));
  if (shoeK === 'sandals' && !socks) for (const s of SIDES) add(sandalFoot(s), skinMat, 'body');
  if (!shoes && !socks) {
    // barefoot: soft house slippers
    const mat = plain('#f8f1e4');
    for (const s of SIDES) add(ellipsoid(new Vector3(s * B.legX, Y.floor + 0.05, 0.035), new Vector3(0.082, 0.054, 0.122)), mat, 'base');
  }
  if (bottom) garment(bottom, bottomParts(bottom, shoeK));
  if (top) garment(top, topParts(top));

  const gloves = get('hand');
  if (gloves) {
    const mat = plain(baseColor(gloves));
    for (const s of SIDES) {
      for (const g of handParts(s, 0.008)) add(g, mat, `hand:${gloves.id}`);
      add(armShell(s, B.armLen - 0.08, B.armLen + 0.01, 0.014, (t) => (t - B.armLen + 0.08) * 0.1), mat, `hand:${gloves.id}`);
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
          addBillboard(hand.clone().setZ(0.06), W * 0.28, new Mesh(new PlaneGeometry(W, H).translate(0, H * 0.3, 0), cutout(t)), 0, `handheld:${held.id}`);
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
        const y = 0.12 + (i / 12) * 0.91;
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

  if (ear) {
    const m1 = plain(accentColor(ear));
    const m2 = plain(baseColor(ear));
    for (const s of SIDES) {
      // hung at the earlobe, just outside the hair, so they stay visible
      const x = s * earringX(hs);
      add(ellipsoid(new Vector3(x, 1.33, 0.1), new Vector3(0.03, 0.03, 0.03)), m1, `ear:${ear.id}`);
      add(new OctahedronGeometry(0.06).applyMatrix4(new Matrix4().compose(new Vector3(x * 1.02, 1.23, 0.1), new Quaternion(), new Vector3(0.8, 1.25, 0.8))), m2, `ear:${ear.id}`);
    }
  }

  if (faceItem && faceKind(faceItem) === 'glasses') buildGlasses(faceItem, add);

  if (hat) buildHat(hat, garment, addBillboard, waits, hs);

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

/** Upper-arm cap where a sleeve meets the shoulder. */
const shoulderBall = (s: 1 | -1, r: number) => ellipsoid(arm(s).shoulder, new Vector3(r, r, r));
/** Hem flare below the hips for tops (a top always ends over the bottoms' waistband). */
const topFlare = (hem: number) => (y: number) => (y < hem + 0.1 ? (hem + 0.1 - y) * 0.35 : 0);

function topParts(it: Item): BufferGeometry[] {
  const kind = topKind(it);
  const parts: BufferGeometry[] = [];
  if (kind === 'sleeveless') {
    parts.push(torsoShell(0.3, 1.0, LAYER.top, topFlare(0.3)));
    return parts;
  }
  if (kind === 'long') {
    // jackets and coats reach the top of the thighs, the hem flaring like a coat
    const hem = 0.08;
    parts.push(torsoShell(hem, 1.045, LAYER.top + 0.006, (y) => (y < 0.36 ? torsoR(0.36) - Math.max(torsoR(y), 0.05) + (0.36 - y) * 0.3 : 0)));
    for (const s of SIDES) {
      parts.push(armShell(s, -0.02, B.armLen - 0.03, LAYER.top + 0.004, (t) => 0.006 + t * 0.025));
      parts.push(shoulderBall(s, 0.09));
    }
    return parts;
  }
  parts.push(torsoShell(0.28, 1.045, LAYER.top, topFlare(0.28)));
  for (const s of SIDES) {
    parts.push(armShell(s, -0.02, 0.22, LAYER.top - 0.002, (t) => Math.max(t, 0) * 0.09));
    parts.push(shoulderBall(s, 0.084));
  }
  return parts;
}

function skirtProfile(it: Item, waistY: number, offset: number, hemOverride?: [number, number]): [number, number][] {
  const n = it.name.toLowerCase();
  const pencil = n.includes('pencil');
  const long = /(midi|long|maxi)/.test(n);
  const [hemY, hemR] = hemOverride ?? (long ? [-0.5, 0.36] : pencil ? [-0.02, 0.23] : [-0.06, 0.31]);
  const steps = 12;
  const pts: [number, number][] = [];
  // listed hem first (bottom to top) so the lathe's normals face outwards
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 at hem, 1 at waist
    const y = hemY + (waistY - hemY) * t;
    const body = Math.max(torsoR(Math.max(y, Y.hip)), 0.19) + offset;
    pts.push([hemR + (body - hemR) * Math.pow(t, 0.7), y]);
  }
  return pts;
}

/** Trousers end above the shoe's collar (or tuck into boots) so the hem never pokes out. */
function bottomParts(it: Item, shoe: ShoeKind | null = null): BufferGeometry[] {
  const kind = bottomKind(it);
  const F = Y.floor;
  const hem = shoe === 'boots' ? Y.calf + 0.02 : shoe === 'sandals' ? F + 0.2 : shoe ? F + 0.16 : F + 0.1;
  // the waistband sits under any top's hem, so a top always falls over the skirt
  if (kind === 'skirt') return [latheShape(skirtProfile(it, 0.36, LAYER.bottom), B.torsoDepth)];
  const parts = [torsoShell(0.19, 0.44, LAYER.bottom)];
  for (const s of SIDES) {
    if (kind === 'pants') parts.push(legShell(s, hem, 0.27, LAYER.bottom + 0.002, (y) => 0.006 + (y < Y.knee ? (Y.knee - y) * 0.03 : 0)));
    else parts.push(legShell(s, -0.12, 0.27, LAYER.bottom + 0.008, (y) => (y < 0.1 ? (0.1 - y) * 0.1 : 0)));
  }
  return parts;
}

function onePieceParts(it: Item): BufferGeometry[] {
  const kind = onePieceKind(it);
  const parts: BufferGeometry[] = [];
  if (kind === 'dress' || kind === 'longdress') {
    parts.push(torsoShell(0.5, 1.045, 0.022));
    const long = kind === 'longdress';
    parts.push(latheShape(skirtProfile(it, 0.56, 0.026, long ? [Y.floor + 0.07, 0.42] : [-0.08, 0.32]), 0.88));
    for (const s of SIDES) {
      if (long) parts.push(armShell(s, -0.02, B.armLen - 0.02, 0.03, (t) => Math.max(t, 0) * 0.08));
      else parts.push(armShell(s, -0.02, 0.1, 0.028, (t) => Math.max(t, 0) * 0.15));
      parts.push(shoulderBall(s, long ? 0.09 : 0.085));
    }
    return parts;
  }
  const onesie = kind === 'onesie';
  const off = onesie ? 0.04 : 0.024;
  parts.push(torsoShell(0.19, 1.05, off));
  for (const s of SIDES) {
    parts.push(legShell(s, Y.floor + (onesie ? 0.06 : 0.08), 0.27, off, () => 0.006));
    parts.push(armShell(s, -0.02, onesie ? B.armLen : 0.22, off, () => 0.004));
    parts.push(shoulderBall(s, 0.08 + off));
  }
  if (onesie) {
    // hood: shell around the back and top of the head, face left open
    parts.push(headPatch(B.headR + 0.06, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, 2.3));
    parts.push(headPatch(B.headR + 0.061, 0, Math.PI * 2, 0, 0.72));
  }
  return parts;
}

/** The foot standing on a sandal's sole (skin or sock). */
const sandalFoot = (s: 1 | -1, grow = 0) =>
  ellipsoid(new Vector3(s * B.legX, Y.floor + 0.072, 0.04), new Vector3(0.08 + grow, 0.05 + grow, 0.12 + grow));

/** Socks/tights. Inside shoes the foot is left out and the leg starts in the shoe's collar; in sandals the foot stands on the sole. */
function sockParts(it: Item, shoe: ShoeKind | null = null): BufferGeometry[] {
  const F = Y.floor;
  const inShoes = shoe === 'shoes' || shoe === 'boots';
  const parts: BufferGeometry[] = [];
  const n = it.name.toLowerCase();
  const tights = sockKind(it) === 'tights';
  const topY = tights ? 0.27 : n.includes('ankle') ? Y.ankle + 0.07 : /(knee|long|over)/.test(n) ? Y.knee - 0.03 : Y.calf - 0.02;
  const off = tights ? LAYER.tights : LAYER.socks;
  for (const s of SIDES) {
    parts.push(legShell(s, inShoes ? F + 0.12 : shoe === 'sandals' ? F + 0.1 : F + 0.06, topY, off, (y) => (tights || n.includes('ankle') ? 0 : y > topY - 0.04 ? 0.004 : 0)));
    if (shoe === 'sandals') {
      // rounded heel like the bare foot's, so the sole still shows behind it
      parts.push(sandalFoot(s, 0.003));
      parts.push(ellipsoid(new Vector3(s * B.legX, F + 0.105, 0), new Vector3(B.legR + 0.005, 0.06, B.legR + 0.005)));
    } else if (!inShoes) parts.push(ellipsoid(new Vector3(s * B.legX, F + 0.05, 0.035), new Vector3(0.082, 0.056, 0.124)));
  }
  if (tights) parts.push(torsoShell(0.19, 0.44, LAYER.tights));
  return parts;
}

function shoeParts(it: Item): BufferGeometry[] {
  const F = Y.floor;
  const kind = shoeKind(it);
  const parts: BufferGeometry[] = [];
  for (const s of SIDES) {
    const x = s * B.legX;
    if (kind === 'sandals') {
      // sole wider than the foot all round, so a sock never hides its edge
      parts.push(new CylinderGeometry(0.1, 0.1, 0.024, 24).applyMatrix4(new Matrix4().compose(new Vector3(x, F + 0.012, 0.02), new Quaternion(), new Vector3(1, 1, 1.55))));
      // strap: an arch over the foot, clear of it (and of a sock)
      parts.push(new TorusGeometry(0.125, 0.016, 8, 24, Math.PI).applyMatrix4(new Matrix4().compose(new Vector3(x, F + 0.02, 0.07), new Quaternion(), new Vector3(1, 1.1, 1))));
      continue;
    }
    parts.push(ellipsoid(new Vector3(x, F + 0.058, 0.045), new Vector3(0.094, 0.066, 0.14)));
    parts.push(new CylinderGeometry(0.098, 0.098, 0.026, 24).applyMatrix4(new Matrix4().compose(new Vector3(x, F + 0.013, 0.045), new Quaternion(), new Vector3(1, 1, 1.45))));
    if (kind === 'boots') parts.push(legShell(s, F + 0.06, Y.calf + 0.07, LAYER.shoe, (y) => 0.004 + (y - F) * 0.02));
    else parts.push(legShell(s, F + 0.05, F + 0.125, LAYER.shoe, () => 0.004)); // collar: socks go inside
  }
  return parts;
}

type Adder = (g: BufferGeometry, m: Material, name?: string) => Mesh;

// ---- headwear / glasses ----------------------------------------------------

function buildHat(
  it: Item,
  garment: (it: Item, parts: BufferGeometry[], facing?: 1 | -1, print?: boolean) => MeshToonMaterial,
  addBillboard: (at: Vector3, outward: number, mesh: Mesh, front?: number, name?: string, always?: boolean) => void,
  waits: Promise<unknown>[],
  hair: HairSpec,
) {
  const kind = hatKind(it);
  const r = B.headR;
  const at = (y: number) => new Matrix4().makeTranslation(0, y, 0);
  const brim = (inner: number, outer: number, y: number, tilt = 0) =>
    latheShape([[inner, y + 0.012], [outer, y + 0.004], [outer, y - 0.012], [inner, y - 0.008]], 0.94).applyMatrix4(
      new Matrix4().makeRotationX(tilt).premultiply(at(0)),
    );

  // Hats are worn down onto the head: their opening (y ≈ 1.67) sits at the
  // forehead, wider than the hair there, so the head never shows through.
  const BASE = 1.67;
  const OPEN = 0.48; // radius of a hat's opening, just outside the hair
  const ring = (rad: number, tubeR: number, y: number) =>
    new TorusGeometry(rad, tubeR, 10, 48).applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2)).applyMatrix4(new Matrix4().makeScale(1, 1, 0.93)).applyMatrix4(at(y));
  /** soft cap hugging the head, `out` above the hair, down to `theta` */
  const cap = (out: number, theta = 1.13) => headPatch(r + 0.03 + out, 0, Math.PI * 2, 0, theta);
  /** a flat picture of the item, fitted over the head: width `W`, bottom at `bottom`, kept in front of the head */
  const sticker = (W: number, maxH: number, bottom: number, front: number) => {
    const url = imageUrl(it);
    if (!url) return;
    const H = Math.min(W / (it.aspect ?? 1.2), maxH);
    waits.push(
      loadTexture(url).then((t) => {
        // kept in front of the hair from every side, curls, puffs and buns included
        const out = hairCrown(hair) - hairRadius(hair) + (hair.extra === 'double-bun' ? 0.12 : 0);
        if (t) addBillboard(new Vector3(0, bottom, 0), 0, new Mesh(new PlaneGeometry(W, H).translate(0, H / 2, 0), cutout(t)), front + hair.volume + out, `headwear:${it.id}`, true);
      }),
    );
  };

  if (kind === 'brim') {
    const crown = latheShape([[OPEN, BASE - 0.01], [OPEN, 1.82], [0.44, 1.97], [0.3, 2.06], [0.0, 2.08]], 0.95);
    garment(it, [crown, brim(OPEN - 0.03, 0.8, BASE, -0.06)]);
  } else if (kind === 'cone') {
    const cone = latheShape([[OPEN, BASE - 0.01], [0.45, 1.8], [0.25, 2.12], [0.0, 2.5]], 0.95);
    garment(it, [cone, brim(OPEN - 0.03, 0.72, BASE)]);
  } else if (kind === 'cap') {
    const dome = cap(0.03); // above the hair (r + 0.03)
    const visor = new CylinderGeometry(0.3, 0.3, 0.02, 32, 1, false, -Math.PI / 2, Math.PI)
      .applyMatrix4(new Matrix4().makeScale(1, 1, 0.9))
      .applyMatrix4(new Matrix4().makeRotationX(0.18))
      .applyMatrix4(new Matrix4().makeTranslation(0, 1.72, 0.26));
    garment(it, /visor/i.test(it.name) ? [headPatch(r + 0.055, 0, Math.PI * 2, 0.62, 0.42), visor] : [dome, visor]);
  } else if (kind === 'beret') {
    // worn low and tilted: its band hugs the head, the flat crown overhangs to one side
    const c = new Vector3(0.05, 1.84, -0.03);
    const beret = ellipsoid(c, new Vector3(0.56, 0.17, 0.53)).applyMatrix4(
      new Matrix4().makeTranslation(-c.x, -c.y, -c.z).premultiply(new Matrix4().makeRotationZ(-0.14)).premultiply(new Matrix4().makeTranslation(c.x, c.y, c.z)),
    );
    garment(it, [beret, cap(0.035, 0.95), ellipsoid(new Vector3(0.0, 2.02, -0.02), new Vector3(0.03, 0.04, 0.03))]);
  } else if (kind === 'helmet') {
    garment(it, [
      headPatch(r + 0.07, 0, Math.PI * 2, 0, 0.95),
      headPatch(r + 0.068, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, 1.95),
    ], 1, false);
  } else if (kind === 'beanie') {
    // knitted cap with a folded cuff
    garment(it, [cap(0.05, 1.28), headPatch(r + 0.1, 0, Math.PI * 2, 1.04, 0.26)]); // pulled down to the brows
  } else if (kind === 'turban') {
    // wrapped towel: rounded crown, a thick roll round the head, a knot at the front
    garment(it, [
      cap(0.06, 1.05),
      ring(0.45, 0.07, 1.71),
      ellipsoid(new Vector3(0, 1.98, 0.3), new Vector3(0.13, 0.1, 0.09)),
      ellipsoid(new Vector3(0.14, 1.9, 0.33), new Vector3(0.09, 0.08, 0.07)),
    ]);
  } else if (kind === 'bandana') {
    // a scarf tied tight over the hair, knot and tails at the back
    garment(it, [
      cap(0.04, 1.1),
      headPatch(r + 0.08, Math.PI / 2 - 1.2, 2.4, 0.9, 0.24), // folded edge over the forehead
      ellipsoid(new Vector3(0, 1.76, -0.45), new Vector3(0.08, 0.07, 0.06)),
      tube(new Vector3(0.02, 1.74, -0.48), new Vector3(0.12, 1.62, -0.53), 0.04, 0.014, false),
      tube(new Vector3(-0.02, 1.74, -0.48), new Vector3(-0.1, 1.61, -0.53), 0.04, 0.014, false),
    ]);
  } else if (kind === 'nightcap') {
    // soft cap whose long tip flops to the side, with a pompom
    const a = new Vector3(0, 1.98, -0.02);
    const b = new Vector3(0.28, 2.1, -0.08);
    const c = new Vector3(0.52, 1.86, -0.12);
    garment(it, [cap(0.05, 1.1), ring(0.47, 0.05, 1.7), tube(a, b, 0.2, 0.11, false), tube(b, c, 0.11, 0.04, false), ellipsoid(c, new Vector3(0.07, 0.07, 0.07))]);
  } else if (kind === 'headpiece') {
    // an ornament on top of the head (hairpins and bows a little smaller)
    if (/(hairpin|clip|bows?\b)/i.test(it.name)) sticker(0.55, 0.45, 1.8, 0.36);
    else sticker(0.62, 0.55, 1.84, 0.36);
  } else if (kind === 'plush') {
    // novelty hats (animals, food…) have no common shape: the icon itself,
    // as wide as the head, its lower edge at the forehead
    sticker(1.0, 0.8, 1.64, 0.5);
  } else {
    // band: a thin arc over the head, plus the icon itself as the decoration
    // over the hair, however full it is; leaning forward, clear of pigtails and buns at the back
    const phones = /headphones/i.test(it.name);
    const cupX = hairSide(hair) + 0.05;
    const band = new TorusGeometry(phones ? cupX : hairCrown(hair) + 0.015, 0.026, 10, 48, Math.PI)
      .applyMatrix4(new Matrix4().makeScale(1, B.headScale.y, 1))
      .applyMatrix4(new Matrix4().makeRotationX(0.15))
      .applyMatrix4(new Matrix4().makeTranslation(B.head.x, B.head.y, B.head.z - 0.02));
    const parts: BufferGeometry[] = [band];
    if (phones) {
      for (const s of SIDES) {
        parts.push(new CylinderGeometry(0.1, 0.1, 0.07, 24).applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2)).applyMatrix4(new Matrix4().makeTranslation(s * cupX, 1.47, 0.02)));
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
          // brought forward so buns, curls or spikes on the crown never hide it
          if (t) addBillboard(new Vector3(0, 1.86, -0.02), 0, new Mesh(new PlaneGeometry(W, H).translate(0, H * 0.12, 0), cutout(t)), 0.45 + hair.volume + hairCrown(hair) - hairRadius(hair), `headwear:${it.id}`);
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
    add(new TorusGeometry(0.118, 0.013, 8, 32).applyMatrix4(m), frame, `face:${it.id}`);
    if (sun) add(new CircleGeometry(0.113, 32).applyMatrix4(m), lens, `face:${it.id}`);
  }
  if (centers.length === 2) add(tube(centers[0].clone().setX(-0.09), centers[1].clone().setX(0.09), 0.012), frame, `face:${it.id}`);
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
    const b = child.userData.billboard as { outward: number; side: number; front: number; always?: boolean } | undefined;
    if (!b) continue;
    child.rotation.y = -angle;
    const mesh = child.children[0];
    // stickers sit in front of the face when seen from the front and sink into the
    // head plane from the side/back, so only the part above the head shows there;
    // `always` ones (hats drawn from their icon) stay in front of the head from every side
    const front = b.always ? b.front : b.front * Math.max(0, Math.cos(angle));
    if (mesh) mesh.position.set(b.outward * b.side * Math.cos(angle), 0, front);
  }
}
