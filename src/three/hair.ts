// 3D hair built from a HairSpec (see kinds.ts). All parts sit outside the head
// (radius + 0.03 or more) so the round head can never cover them.
//
// `cover` says what is worn over the head: under a hat ('crown') the crown of
// the hair is left out, so it cannot poke through the hat; under a hood or
// helmet ('hood') only the fringe and short locks in the face opening stay.
import { type BufferGeometry, type Material, type Mesh, Vector3 } from 'three';
import { B, capsule, ellipsoid, headPatch, headPoint, tube } from './body';
import type { HairSpec } from './kinds';
import { plain } from './material';

export type HairCover = 'none' | 'band' | 'crown' | 'hood';
type Adder = (g: BufferGeometry, m: Material, name?: string) => Mesh;

const SIDES = [-1, 1] as const;
const FRONT = Math.PI / 2;
/** theta (from the top of the head) where a hat's crown ends */
const HAT_LINE = 0.86;
/** below every hat's edge (cap domes reach theta 1.12): side locks start here under a hat */
const UNDER_HAT = 1.16;

/** Radius of the hair's crown, for things worn over it (headbands). */
export const hairRadius = (spec: HairSpec) => B.headR + 0.03 + spec.volume;

/** Outer radius of the crown including curls or locs on it, for headbands worn over it. */
export function hairCrown(spec: HairSpec): number {
  const bump = { curly: 0.1, puff: 0.07, 'locs-short': 0.05, 'locs-long': 0.05 } as Partial<Record<HairSpec['extra'], number>>;
  return hairRadius(spec) + (bump[spec.extra] ?? 0);
}

/** How far out the hair reaches at ear height, for headphone cups. */
export function hairSide(spec: HairSpec): number {
  const r = hairRadius(spec);
  switch (spec.extra) {
    case 'curly': return r + 0.14;
    case 'pigtails-high': return 0.6;
    case 'side-curls': return 0.52;
    case 'puff': return r + 0.08;
    case 'locs-short': case 'locs-long': return r + 0.07;
    default: return r + (spec.locks === 'bob' || spec.locks === 'flip' ? 0.04 : 0.01);
  }
}

/** Where earrings hang: just outside the hair at the side of the head. */
export const earringX = (spec: HairSpec) => Math.max(0.47, hairRadius(spec) * 0.95 + 0.02);

/**
 * `earGap`: earrings are worn, so curls and locs leave the ear free (hair
 * tucked behind the ear) instead of hiding them.
 */
export function buildHair(spec: HairSpec, color: string, name: string, cover: HairCover, add: Adder, earGap = false) {
  const mat = plain(color);
  const put = (g: BufferGeometry) => add(g, mat, name);
  // full hair is flattened under hats so it stays inside their crown
  const r = B.headR + 0.03 + (cover === 'none' || cover === 'band' ? spec.volume : 0);
  // 'band': a headband goes over the full hair, ear to ear across the top
  const top = cover === 'none' || cover === 'band';
  // under a headband, crown spikes only behind it (back half, away from the sides)
  const offBand = (phi: number) => cover !== 'band' || Math.sin(phi) < -0.4;

  // ---- shell: crown cap + back of the head down to the nape (or lower) ----
  if (cover !== 'hood') {
    const back = spec.locks === 'bob' || spec.locks === 'flip' ? 2.6 : spec.extra === 'long' ? 2.65 : 2.45;
    const t0 = top ? 0 : HAT_LINE;
    if (top) put(headPatch(r, 0, Math.PI * 2, 0, 0.98));
    put(headPatch(r - 0.004, FRONT + 0.95, Math.PI * 2 - 1.9, t0, back - t0));
    // a fuller fringe line for blunt cuts: a smooth band with a straight edge
    if (spec.fringe === 'blunt') put(headPatch(r + (top ? 0.006 : 0), FRONT - 0.95, 1.9, top ? 0.45 : UNDER_HAT - 0.08, top ? 0.82 : 1.33 - UNDER_HAT));
  }

  // ---- fringe --------------------------------------------------------------
  // strands are fat at the root: under a hat they start below its edge so they cannot poke through it
  const strand = (phiRoot: number, thetaRoot: number, phiTip: number, thetaTip: number, width: number) => {
    const t0 = top ? thetaRoot : Math.max(thetaRoot, UNDER_HAT);
    const t1 = top ? thetaTip : Math.max(thetaTip, t0 + 0.16);
    put(tube(headPoint(r - 0.002, phiRoot, t0), headPoint(r + 0.02, phiTip, t1), top ? width : width * 0.75, 0.006, false));
  };
  switch (spec.fringe) {
    case 'clumps':
      for (let i = -3; i <= 3; i++) strand(FRONT + i * 0.16, 0.88, FRONT + i * 0.185, 1.3 - Math.abs(i) * 0.035, 0.085);
      break;
    case 'blunt':
      // straight-cut ends along the band's lower edge
      for (let i = -4; i <= 4; i++) strand(FRONT + i * 0.2, 1.05, FRONT + i * 0.2, 1.3, 0.07);
      break;
    case 'parted':
      // middle parting: strands fall away from the centre, longer at the sides
      for (const s of SIDES) {
        for (let k = 0; k < 4; k++) {
          const phi = FRONT + s * (0.1 + k * 0.2);
          strand(phi, 0.85, phi + s * 0.22, 1.28 + k * 0.08, 0.08);
        }
      }
      break;
    case 'swept':
      // all strands lean one way, the far side reaching lower
      for (let i = -3; i <= 3; i++) {
        const phi = FRONT + i * 0.17;
        strand(phi, 0.85, phi + spec.sweep * 0.38, 1.15 + (i * spec.sweep + 3) * 0.035, 0.085);
      }
      break;
    case 'spiky':
      for (let i = -3; i <= 3; i++) {
        const phi = FRONT + i * 0.17;
        strand(phi, 0.86, phi + (i % 2 ? 0.1 : -0.08), 1.12 + (i % 2) * 0.07, 0.07);
      }
      break;
    case 'none':
      // slicked back: one swept lock at the side of the forehead
      strand(FRONT + spec.sweep * 0.45, 0.8, FRONT + spec.sweep * 0.8, 1.25, 0.07);
      break;
  }

  // ---- side locks ------------------------------------------------------------
  // under a hat the locks start below its edge, so their roots cannot poke through it
  const lock = (end: number, width: number, out = 0) => {
    const root = top ? 0.95 : UNDER_HAT;
    if (!top) width *= 0.8;
    for (const s of SIDES) {
      const phi = FRONT - s * 0.82;
      const tip = headPoint(r + 0.02 + out, phi, end);
      put(tube(headPoint(r, phi, root), tip, width, 0.016, false));
      if (spec.locks === 'flip') put(ellipsoid(tip.clone().add(new Vector3(-s * 0.02, 0.02, 0)), new Vector3(0.05, 0.035, 0.05)));
    }
  };
  if (cover === 'hood') {
    if (spec.locks !== 'none') lock(1.7, 0.06);
  } else {
    if (spec.locks === 'short') lock(1.85, 0.075);
    if (spec.locks === 'bob') lock(2.2, 0.11, 0.02);
    if (spec.locks === 'flip') lock(2.15, 0.1, 0.05);
    if (spec.locks === 'long') lock(2.3, 0.09);
  }
  if (cover === 'hood') return;

  // ---- crown details (left out under a hat) ----------------------------------
  if (top && spec.spikes) {
    for (let k = 0; k < 9; k++) {
      const phi = FRONT + 0.6 + (k / 9) * Math.PI * 1.7;
      if (!offBand(phi)) continue;
      const theta = 0.35 + (k % 3) * 0.22;
      const root = headPoint(r - 0.01, phi, theta);
      const tip = headPoint(r + 0.13, phi + 0.05, theta - 0.12);
      put(tube(root, tip, 0.075, 0.004, false));
    }
  }
  if (top && spec.ahoge) {
    const a = headPoint(r, FRONT - 0.2, 0.15);
    const b = a.clone().add(new Vector3(0.03, 0.12, 0.06));
    const c = b.clone().add(new Vector3(0.07, 0.02, 0.05));
    put(tube(a, b, 0.02, 0.014));
    put(tube(b, c, 0.014, 0.004));
  }

  // ---- extras -------------------------------------------------------------------
  const ball = (c: Vector3, rad: number) => put(ellipsoid(c, new Vector3(rad, rad, rad)));
  const nearEar = (phi: number, theta: number) => earGap && theta > 1.25 && Math.abs(Math.sin(phi)) < 0.5;
  switch (spec.extra) {
    case 'long':
      put(ellipsoid(new Vector3(0, 1.12, -0.21), new Vector3(0.38 + spec.volume, 0.52, 0.14)));
      break;
    case 'ponytail': {
      const y = top ? 1.68 : 1.5; // tied lower under a hat
      ball(new Vector3(0, y, -0.43), 0.07);
      put(capsule(new Vector3(0, y - 0.08, -0.5), new Vector3(0, 1.0, -0.46), 0.1));
      break;
    }
    case 'pigtails-high':
      for (const s of SIDES) {
        const a = new Vector3(s * (top ? 0.4 : 0.44), top ? 1.72 : 1.46, -0.1);
        ball(a, 0.08);
        put(capsule(a.clone().add(new Vector3(s * 0.05, -0.04, 0)), new Vector3(s * 0.6, 1.08, -0.06), 0.1));
      }
      break;
    case 'pigtails-low':
      for (const s of SIDES) {
        const a = new Vector3(s * 0.42, 1.36, -0.12);
        ball(a, 0.07);
        put(capsule(a, new Vector3(s * 0.5, 1.0, -0.08), 0.075));
      }
      break;
    case 'braids':
      for (const s of SIDES) {
        for (let k = 0; k < 6; k++) ball(new Vector3(s * (0.42 - k * 0.006), 1.36 - k * 0.075, -0.06 + k * 0.012), 0.055 - k * 0.003);
      }
      break;
    case 'side-curls':
      for (const s of SIDES) {
        ball(new Vector3(s * 0.4, 1.3, -0.12), 0.1);
        for (let k = 0; k < 3; k++) ball(new Vector3(s * (0.44 + (k % 2) * 0.03), 1.16 - k * 0.09, -0.08), 0.07);
      }
      break;
    case 'bun':
      if (top) {
        ball(new Vector3(0, 1.98, -0.15), 0.16);
        ball(new Vector3(0.1, 2.06, -0.1), 0.05);
      } else ball(new Vector3(0, 1.48, -0.5), 0.15); // a low bun shows under a hat
      break;
    case 'double-bun':
      if (top) for (const s of SIDES) ball(new Vector3(s * 0.3, 1.9, -0.11), 0.14);
      else for (const s of SIDES) ball(new Vector3(s * 0.3, 1.4, -0.38), 0.12);
      break;
    case 'curly':
      for (let k = 0; k < 14; k++) {
        const phi = FRONT + 0.95 + (k / 13) * (Math.PI * 2 - 1.9);
        const theta = 1.55 + (k % 2) * 0.35;
        if (!nearEar(phi, theta)) ball(headPoint(r + 0.02, phi, theta), 0.1);
      }
      // crown curls kept off the line a headband takes (ear to ear over the top)
      if (top) for (let k = 0; k < 6; k++) ball(headPoint(r + 0.01, Math.PI / 6 + (k / 6) * Math.PI * 2, 0.6), 0.09);
      break;
    case 'puff':
      // a big round cloud: bumps all over the (already fuller) crown and sides
      for (let k = 0; k < 10; k++) {
        // starts well behind the face so glasses stay clear
        const phi = FRONT + 1.15 + (k / 9) * (Math.PI * 2 - 2.3);
        const theta = 1.0 + (k % 2) * 0.55;
        if ((top || theta > UNDER_HAT) && !nearEar(phi, theta)) ball(headPoint(r - 0.01, phi, theta), 0.085);
      }
      if (top) for (let k = 0; k < 5; k++) ball(headPoint(r - 0.015, Math.PI / 5 + (k / 5) * Math.PI * 2, 0.5), 0.08);
      break;
    case 'locs-short':
    case 'locs-long': {
      // hanging locs all around the back and sides
      const long = spec.extra === 'locs-long';
      const n = long ? 13 : 11;
      for (let k = 0; k < n; k++) {
        const phi = FRONT + 0.85 + (k / (n - 1)) * (Math.PI * 2 - 1.7);
        if (nearEar(phi, 1.3)) continue;
        const root = headPoint(r, phi, top ? 1.2 : UNDER_HAT + 0.05);
        const out = root.clone().sub(B.head).setY(0).normalize();
        const tip = root.clone().addScaledVector(out, 0.06).setY(long ? 0.98 + (k % 3) * 0.05 : 1.24 + (k % 2) * 0.05);
        put(capsule(root, tip, 0.04));
      }
      break;
    }
    case 'waves':
      // long hair ending in soft waves
      put(ellipsoid(new Vector3(0, 1.2, -0.22), new Vector3(0.37, 0.44, 0.13)));
      for (let k = 0; k < 7; k++) ball(new Vector3(-0.33 + k * 0.11, 0.8 + (k % 2) * 0.05, -0.2), 0.075);
      for (const s of SIDES) for (let k = 0; k < 3; k++) ball(new Vector3(s * (0.42 + (k % 2) * 0.04), 1.2 - k * 0.12, 0.02), 0.06);
      break;
    case 'quills':
      // big swept-back spikes from the back of the head
      for (let k = 0; k < 5; k++) {
        const phi = -FRONT + (k - 2) * 0.42;
        const theta = top ? 0.7 + (k % 2) * 0.35 : 1.4 + (k % 2) * 0.2;
        const root = headPoint(r - 0.02, phi, theta);
        const tip = root.clone().add(new Vector3((k - 2) * 0.08, -0.18, -0.34));
        put(tube(root, tip, top ? 0.11 : 0.08, 0.006, false));
      }
      break;
  }
}
