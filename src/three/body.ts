// Chibi body measurements and geometry helpers. Every garment is built from
// these numbers (body surface + a small offset), which is what keeps each
// item fitting the character whatever its icon looks like.
import {
  BufferGeometry, CapsuleGeometry, CylinderGeometry, LatheGeometry, Matrix4,
  Quaternion, SphereGeometry, Vector2, Vector3,
} from 'three';

/** Units: the character is about 2 units tall, feet at y = 0, facing +z. */
export const B = {
  head: new Vector3(0, 1.5, 0),
  headR: 0.44,
  headScale: new Vector3(1, 0.94, 0.93),
  torsoDepth: 0.78, // torso is a lathe squashed front-to-back
  legX: 0.088,
  legR: 0.07,
  legTop: 0.64,
  legBottom: 0.04,
  shoulder: 0.19,
  shoulderY: 0.97,
  armR: 0.05,
  armLen: 0.34,
  armAngle: 0.42, // radians from vertical (A-pose)
  handR: 0.062,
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

// Torso radius by height: [y, r]
const TORSO: [number, number][] = [
  [0.54, 0.0], [0.555, 0.11], [0.59, 0.175], [0.64, 0.19], [0.72, 0.168],
  [0.84, 0.184], [0.94, 0.18], [0.99, 0.155], [1.025, 0.1], [1.05, 0.055],
];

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
  return { shoulder: s, dir, at, hand: at(B.armLen + 0.035) };
}

export function leg(side: 1 | -1) {
  const x = side * B.legX;
  return { top: new Vector3(x, B.legTop, 0), bottom: new Vector3(x, B.legBottom, 0), x };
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
