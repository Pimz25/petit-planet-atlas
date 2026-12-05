// Chibi body measurements and geometry helpers. Every garment is built from
// these numbers (body surface + a small offset), which is what keeps each
// item fitting the character whatever its icon looks like.
import {
  BufferGeometry, CapsuleGeometry, CylinderGeometry, LatheGeometry, Matrix4,
  Quaternion, SphereGeometry, Vector2, Vector3,
} from 'three';

/**
 * Units: the head is centred at y = 1.5 and the figure faces +z. The body is
 * about 3.3 heads tall, like the game's characters: neck, shoulders, a waist
 * and hips, long legs with knees and ankles, arms with elbows and hands.
 * The feet stand at y = Y.floor; the scene lifts the whole figure so the
 * floor is at 0 (see FLOOR_LIFT).
 */
export const Y = {
  floor: -0.85,
  ankle: -0.76,
  calf: -0.52,
  knee: -0.36,
  crotch: 0.17,
  hip: 0.3,
  waist: 0.55,
  chest: 0.8,
  shoulder: 0.97,
};
/** Added to the whole character so its feet touch the ground (y = 0). */
export const FLOOR_LIFT = -Y.floor;

export const B = {
  head: new Vector3(0, 1.5, 0),
  headR: 0.44,
  headScale: new Vector3(1, 0.94, 0.93),
  torsoDepth: 0.72, // torso is a lathe squashed front-to-back
  legX: 0.1,
  /** leg radius at the ankle (socks and shoe collars start here) */
  legR: 0.05,
  legTop: 0.28,
  legBottom: Y.floor + 0.05,
  shoulder: 0.2,
  shoulderY: 0.95,
  /** upper-arm radius at the shoulder */
  armR: 0.056,
  armLen: 0.66, // shoulder to wrist
  armAngle: 0.27, // radians from vertical (A-pose)
  handR: 0.05,
};

/**
 * How far each layer sits outside the skin. Inner layers are always closer to
 * the body than outer ones, so an outer garment can never be covered by an
 * inner one: skin < tights < socks < bottoms < tops < shoes.
 */
export const LAYER = {
  underwear: 0.01,
  tights: 0.008,
  socks: 0.012,
  bottom: 0.02,
  top: 0.032,
  shoe: 0.03,
};

// Torso radius by height: [y, r] (crotch, hips, waist, chest, shoulders, neck)
const TORSO: [number, number][] = [
  [0.16, 0.0], [0.18, 0.12], [0.22, 0.18], [0.3, 0.205], [0.42, 0.19], [0.55, 0.165],
  [0.68, 0.172], [0.8, 0.188], [0.9, 0.19], [0.96, 0.165], [1.0, 0.12], [1.03, 0.07], [1.05, 0.055],
];

// Leg radius by height: thigh, knee, calf, ankle
const LEG: [number, number][] = [
  [Y.floor + 0.03, 0.0], [Y.floor + 0.045, 0.04], [Y.ankle, 0.05], [Y.ankle + 0.1, 0.062], [Y.calf, 0.081],
  [Y.knee - 0.07, 0.073], [Y.knee, 0.076], [Y.knee + 0.2, 0.09], [0.1, 0.1], [0.3, 0.103],
];

// Arm radius along the arm (0 = shoulder, 0.66 = wrist)
const ARM: [number, number][] = [[0, 0.058], [0.15, 0.053], [0.33, 0.045], [0.4, 0.046], [0.55, 0.04], [0.66, 0.034]];

function lerpTable(t: [number, number][], y: number): number {
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [y1, r1] = t[i];
    const [y0, r0] = t[i - 1];
    if (y <= y1) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return t[t.length - 1][1];
}
/** Leg radius at height y (thigh to ankle). */
export const legR = (y: number) => lerpTable(LEG, y);
/** Arm radius at distance t from the shoulder. */
export const armR = (t: number) => lerpTable(ARM, t);

export function torsoR(y: number): number {
  if (y <= TORSO[0][0]) return 0;
  for (let i = 1; i < TORSO.length; i++) {
    const [y1, r1] = TORSO[i];
    const [y0, r0] = TORSO[i - 1];
    if (y <= y1) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return TORSO[TORSO.length - 1][1];
}

const squash = new Matrix4().makeScale(1, 1, B.torsoDepth);

/** Closed body torso. */
export function torsoGeometry(): BufferGeometry {
  const pts = TORSO.map(([y, r]) => new Vector2(Math.max(r, 0.0005), y));
  return new LatheGeometry(pts, 40).applyMatrix4(squash);
}

/**
 * Shell around the torso between two heights.
 * `extra(y)` adds flare (skirts, coat hems); radii never go below the body.
 */
export function torsoShell(y0: number, y1: number, offset: number, extra: (y: number) => number = () => 0, steps = 18): BufferGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps;
    pts.push(new Vector2(Math.max(torsoR(y), 0.05) + offset + extra(y), y));
  }
  return new LatheGeometry(pts, 40).applyMatrix4(squash);
}

/** Free-form lathe (skirts, hats), depth-squashed by `depth`. */
export function latheShape(profile: [number, number][], depth = 1, segments = 40): BufferGeometry {
  const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(r, 0.0005), y)), segments);
  return depth === 1 ? g : g.applyMatrix4(new Matrix4().makeScale(1, 1, depth));
}

/** Open tube between two points. */
export function tube(a: Vector3, b: Vector3, rA: number, rB = rA, open = true): BufferGeometry {
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new CylinderGeometry(rB, rA, len, 24, 1, open);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  const m = new Matrix4().compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), q, new Vector3(1, 1, 1));
  return g.applyMatrix4(m);
}

export function capsule(a: Vector3, b: Vector3, r: number): BufferGeometry {
  const dir = new Vector3().subVectors(b, a);
  const g = new CapsuleGeometry(r, dir.length(), 6, 20);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  return g.applyMatrix4(new Matrix4().compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
}

export function ellipsoid(center: Vector3, scale: Vector3, w = 28, h = 18): BufferGeometry {
  return new SphereGeometry(1, w, h).applyMatrix4(new Matrix4().compose(center, new Quaternion(), scale));
}

/** Arm geometry anchors for side = 1 (character's left, screen right) or -1. */
export function arm(side: 1 | -1) {
  const s = new Vector3(side * B.shoulder, B.shoulderY, 0);
  const dir = new Vector3(side * Math.sin(B.armAngle), -Math.cos(B.armAngle), 0);
  const at = (t: number) => s.clone().addScaledVector(dir, t);
  // arm frame: y runs down the arm, z to the front, x outwards
  const frame = new Matrix4().makeBasis(new Vector3().crossVectors(dir, new Vector3(0, 0, 1)), dir, new Vector3(0, 0, 1));
  return { shoulder: s, dir, at, frame, wrist: at(B.armLen), hand: at(B.armLen + 0.065) };
}

export function legAxis(side: 1 | -1) {
  const x = side * B.legX;
  return { top: new Vector3(x, B.legTop, 0), bottom: new Vector3(x, B.legBottom, 0), x };
}

/**
 * Shell round a leg between two heights, following the leg's shape (thigh,
 * knee, calf, ankle) `offset` out; `extra(y)` adds looseness or flare.
 */
export function legShell(side: 1 | -1, y0: number, y1: number, offset: number, extra: (y: number) => number = () => 0, steps = 20): BufferGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps;
    pts.push(new Vector2(legR(y) + offset + extra(y), y));
  }
  return new LatheGeometry(pts, 24).translate(side * B.legX, 0, 0);
}

/** The bare leg, from the hip down to a rounded foot end. */
export function legGeometry(side: 1 | -1): BufferGeometry {
  return legShell(side, Y.floor + 0.03, B.legTop, 0, () => 0, 28);
}

/** Shell round an arm from t0 to t1 (distance from the shoulder), `offset` out. */
export function armShell(side: 1 | -1, t0: number, t1: number, offset: number, extra: (t: number) => number = () => 0, steps = 12): BufferGeometry {
  const a = arm(side);
  const pts: Vector2[] = [];
  // lathe points go bottom to top for outward normals: from t1 up to t0
  for (let i = 0; i <= steps; i++) {
    const t = t1 + ((t0 - t1) * i) / steps;
    pts.push(new Vector2(armR(t) + offset + extra(t), -t));
  }
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), a.dir);
  return new LatheGeometry(pts, 20).applyMatrix4(new Matrix4().compose(a.shoulder, q, new Vector3(1, 1, 1)));
}

/**
 * A hand at the end of the arm: palm, four fingers and a thumb (palms face
 * the thighs). `grow` thickens it for gloves.
 */
export function handParts(side: 1 | -1, grow = 0): BufferGeometry[] {
  const a = arm(side);
  const place = new Matrix4().makeTranslation(a.wrist.x, a.wrist.y, a.wrist.z).multiply(a.frame);
  const local: BufferGeometry[] = [
    ellipsoid(new Vector3(0, 0.055, 0), new Vector3(0.026 + grow, 0.058 + grow, 0.047 + grow)),
    // thumb, towards the front
    capsule(new Vector3(-0.005, 0.03, 0.04), new Vector3(0.012, 0.075, 0.062), 0.013 + grow),
  ];
  for (let k = 0; k < 4; k++) {
    const z = -0.03 + k * 0.02;
    const len = k === 0 || k === 3 ? 0.035 : 0.045;
    local.push(capsule(new Vector3(0.002, 0.1, z), new Vector3(0.012, 0.1 + len, z * 1.05), 0.0105 + grow));
  }
  return local.map((g) => g.applyMatrix4(place));
}

/**
 * Narrows the lower front of the head into a soft jaw and chin, as the
 * game's faces have. Applied to the head and the face patch alike, so the
 * face stays on the skin; it only moves points inwards, so hair stays outside.
 */
export function jaw(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position');
  const ry = B.headR * B.headScale.y;
  const rz = B.headR * B.headScale.z;
  for (let i = 0; i < p.count; i++) {
    const ny = (p.getY(i) - B.head.y) / ry + 0.15;
    if (ny >= 0) continue;
    const front = Math.min(Math.max(p.getZ(i) / rz + 0.3, 0), 1); // 0 at the back, 1 at the face
    const d = Math.min(-ny, 1);
    const k = 1 - 0.3 * d * d * (0.35 + 0.65 * front);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * (1 - 0.05 * d * d * (1 - front)));
  }
  p.needsUpdate = true;
  return g;
}

/** Sphere patch on the head (same centre/scale as the head). */
export function headPatch(r: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number, w = 48, h = 24): BufferGeometry {
  return new SphereGeometry(r, w, h, phiStart, phiLength, thetaStart, thetaLength).applyMatrix4(
    new Matrix4().compose(B.head, new Quaternion(), B.headScale),
  );
}

/** Point on the head surface (theta from top, phi = PI/2 is the front). */
export function headPoint(r: number, phi: number, theta: number): Vector3 {
  return new Vector3(
    -r * Math.cos(phi) * Math.sin(theta) * B.headScale.x,
    r * Math.cos(theta) * B.headScale.y,
    r * Math.sin(phi) * Math.sin(theta) * B.headScale.z,
  ).add(B.head);
}
