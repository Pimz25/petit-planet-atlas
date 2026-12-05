// Automated fit check (dev tool, not part of the site): renders the real 3D
// character and measures, in pixels, whether worn items can be seen.
//
//  1. visible  – every item shows on the body (not hidden inside the body,
//                the head or the default clothes), from 4 angles.
//  2. layering – for each inner/outer pair (socks/shoes, bottoms/tops,
//                hair/hats…), adding the inner item must not cover the outer.
//  3. hair     – every hairstyle looks different from every other one.
//
// Items whose shape is identical (same template and measurements) are tested
// once and the result applies to all of them; the report counts every item
// pair. Run with `npm run fitcheck` (scripts/fitcheck.cjs).
import {
  DoubleSide, FrontSide, Group, type Material, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Scene, ShaderMaterial,
  type Texture, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Catalog, EquipSlot, Item } from '../lib/data';
import type { Outfit } from '../lib/outfit';
import { applyBillboards, buildCharacter } from './character';
import { bottomKind, faceKind, hairSpec, hatKind, shoeKind } from './kinds';
import { makeScene } from './stage';

const W = 156; // the figure fills the frame at the size it had before the taller body
const H = 290;
const ANGLES = [0, 90, 180, 270];

interface Ctx {
  renderer: WebGLRenderer;
  target: WebGLRenderTarget;
  scene: Scene;
  camera: PerspectiveCamera;
  root: Group;
  catalog: Catalog;
}

function setup(catalog: Catalog): Ctx {
  const renderer = new WebGLRenderer({ antialias: false, alpha: true });
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  const target = new WebGLRenderTarget(W, H);
  const { scene, camera, root } = makeScene();
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  return { renderer, target, scene, camera, root, catalog };
}

function shoot(c: Ctx, angle: number): Uint8Array {
  c.root.rotation.y = (angle * Math.PI) / 180;
  for (const g of c.root.children) applyBillboards(g as Group, c.root.rotation.y);
  const buf = new Uint8Array(W * H * 4);
  c.renderer.setRenderTarget(c.target);
  c.renderer.clear();
  c.renderer.render(c.scene, c.camera);
  c.renderer.readRenderTargetPixels(c.target, 0, 0, W, H, buf);
  c.renderer.setRenderTarget(null);
  return buf;
}

function diff(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 24) n++;
  }
  return n;
}

// ---- masks: the measured item is drawn pure red, everything else black, so
// colours never matter (a black top over black trousers still counts).
const RED = new MeshBasicMaterial({ color: 0xff0000, side: DoubleSide });
const RED_OUT = new MeshBasicMaterial({ color: 0xff0000, side: FrontSide }); // outside surfaces only
const BLACK = new MeshBasicMaterial({ color: 0x000000, side: DoubleSide });
const cutCache = new Map<string, ShaderMaterial>();
function cutMask(map: Texture, red: boolean): ShaderMaterial {
  const key = `${map.uuid}:${red}`;
  let m = cutCache.get(key);
  if (!m) {
    m = new ShaderMaterial({
      uniforms: { map: { value: map } },
      side: DoubleSide,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < 0.4) discard; gl_FragColor = vec4(${red ? '1.0' : '0.0'}, 0.0, 0.0, 1.0); }`,
    });
    cutCache.set(key, m);
  }
  return m;
}
function redCount(buf: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < buf.length; i += 4) if (buf[i] > 128 && buf[i + 3] > 128) n++;
  return n;
}

type Built = Awaited<ReturnType<typeof build>>;
async function build(c: Ctx, outfit: Outfit) {
  const b = buildCharacter(outfit, c.catalog);
  await b.ready;
  c.root.add(b.group);
  const meshes: Mesh[] = [];
  b.group.traverse((o: Object3D) => (o as Mesh).isMesh && meshes.push(o as Mesh));
  const original = new Map<Mesh, Material>(meshes.map((m) => [m, m.material as Material]));
  return { ...b, meshes, original };
}
function drop(c: Ctx, b: Built) {
  for (const [m, mat] of b.original) m.material = mat;
  c.root.remove(b.group);
  b.dispose();
}
const owns = (prefix: string) => (m: Mesh) => m.name.startsWith(prefix);
const show = (b: Built, keep: (m: Mesh) => boolean) => b.meshes.forEach((m) => (m.visible = keep(m)));

/** Paint `sel` red and every other mesh black (cut-outs keep their outline). */
function mask(b: Built, sel: (m: Mesh) => boolean, outsideOnly = false) {
  for (const [m, mat] of b.original) {
    const map = (mat as { alphaTest?: number; map?: Texture | null }).alphaTest ? (mat as { map?: Texture | null }).map : null;
    const red = sel(m);
    m.material = map ? cutMask(map, red) : red ? (outsideOnly ? RED_OUT : RED) : BLACK;
  }
}

/** Pixels of the meshes matching `sel` that can be seen, per angle; `others` decides which other meshes are drawn. */
function visible(c: Ctx, b: Built, sel: (m: Mesh) => boolean, others: (m: Mesh) => boolean, outsideOnly = false, angles = ANGLES): number[] {
  mask(b, sel, outsideOnly);
  show(b, (m) => sel(m) || others(m));
  const out = angles.map((a) => redCount(shoot(c, a)));
  show(b, () => true);
  return out;
}

/** Geometry fingerprint of an item's meshes: items with equal fingerprints have the same shape. */
async function shapeOf(c: Ctx, it: Item): Promise<string> {
  const b = await build(c, { [it.equip]: it.id });
  let h = 0;
  let n = 0;
  let cut = false;
  for (const m of b.meshes.filter(owns(`${it.equip}:`))) {
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) h += (pos.getX(i) * 31 + pos.getY(i) * 17 + pos.getZ(i) * 13) * ((i % 7) + 1);
    n += pos.count;
    if ((m.material as { alphaTest?: number }).alphaTest) cut = true; // cut-outs: the picture is the shape
  }
  drop(c, b);
  return cut ? `cut:${it.id}` : `${it.equip}:${n}:${h.toFixed(3)}`;
}

export interface Problem {
  test: string;
  items: string[];
  detail: string;
}
export interface Report {
  checks: { test: string; itemPairs: number; renders: number; passed: number; failed: number }[];
  problems: Problem[];
  /** small losses that are expected, with the reason (listed in the report, not hidden) */
  accepted: (Problem & { reason: string })[];
  seconds: number;
}

const CLOTH_SLOTS: EquipSlot[] = ['onepiece', 'top', 'bottom', 'socks', 'footwear', 'headwear', 'face', 'ear', 'hand', 'handheld', 'back', 'hairstyle'];
/** Known small losses that are physically right; each is still listed in the report. */
const fullCurls = (it?: Item) => ['curly', 'puff'].includes(hairSpec(it).extra);
const ACCEPT: { test: string; outer: (it: Item) => boolean; inner?: (it?: Item) => boolean; maxLoss: number; reason: string }[] = [
  {
    test: 'socks under footwear',
    outer: (it) => shoeKind(it) === 'sandals',
    maxLoss: 0.15,
    reason: 'a sock is a little thicker than bare skin, so from behind it hides a thin strip of the sole at the heel',
  },
  {
    test: 'hairstyle under headwear',
    outer: (it) => /headphones/i.test(it.name),
    maxLoss: 0.05,
    reason: 'spiky front strands cross the thin headphone band near the forehead',
  },
  {
    test: 'hairstyle under face',
    outer: (it) => faceKind(it) === 'glasses',
    inner: fullCurls,
    maxLoss: 0.15,
    reason: 'seen from the side, big curls at the temple hide the outer edge of the glasses frame',
  },
  {
    test: 'hairstyle under ear',
    outer: () => true,
    inner: fullCurls,
    maxLoss: 0.1,
    reason: 'a curl hangs over the earring stud; the drop below it stays visible',
  },
];

const isPants = (it: Item) => bottomKind(it) === 'pants';
const isSkirt = (it: Item) => bottomKind(it) === 'skirt';
/** [inner, outer, which combinations]: the outer item must stay fully visible when the inner one is added. */
const PAIRS: [EquipSlot, EquipSlot, ((inner: Item | undefined, outer: Item) => boolean)?][] = [
  ['socks', 'footwear'],
  ['socks', 'bottom'],
  ['socks', 'onepiece'],
  ['bottom', 'top'],
  ['bottom', 'footwear', (b) => !b || isPants(b)], // trousers end above the shoe
  ['footwear', 'bottom', (_, b) => isSkirt(b)], // a long skirt falls over boots
  ['hairstyle', 'headwear'],
  ['hairstyle', 'ear'],
  ['hairstyle', 'face'],
];

export async function runFitCheck(catalog: Catalog, log: (s: string) => void = () => {}): Promise<Report> {
  const t0 = performance.now();
  const c = setup(catalog);
  const problems: Problem[] = [];
  const accepted: Report['accepted'] = [];
  const checks: Report['checks'] = [];
  const bySlot = (s: EquipSlot) => catalog.items.filter((i) => i.equip === s);
  const name = (id: string) => catalog.byId.get(id)?.name ?? id;

  // shape classes
  const shape = new Map<string, string>();
  const classes = new Map<EquipSlot, Map<string, Item[]>>();
  for (const slot of CLOTH_SLOTS) {
    const m = new Map<string, Item[]>();
    for (const it of bySlot(slot)) {
      const s = slot === 'hairstyle' ? `hair:${JSON.stringify(hairSpec(it))}` : await shapeOf(c, it);
      shape.set(it.id, s);
      m.set(s, [...(m.get(s) ?? []), it]);
    }
    classes.set(slot, m);
    log(`${slot}: ${bySlot(slot).length} items, ${m.size} shapes`);
  }

  /** Angles to measure an item at: flat stickers on a hat sink into the head when turned away. */
  // a headband sits over the front of the head: from behind, the head and hair rightly hide it
  const anglesFor = (slot: EquipSlot, it: Item) =>
    slot === 'headwear' && hatKind(it) === 'band' ? (shape.get(it.id)?.startsWith('cut:') ? [0] : [0, 90, 270])
      : slot === 'ear' ? [0, 90, 270]
        : ANGLES;
  const decals: Item[] = [];

  // 1. every item shows on the body
  {
    let renders = 0, passed = 0, failed = 0, pairs = 0;
    for (const slot of CLOTH_SLOTS) {
      for (const [, items] of classes.get(slot)!) {
        const it = items[0];
        const b = await build(c, { [slot]: it.id });
        const sel = owns(`${slot}:`);
        if (!b.meshes.some(sel)) {
          // drawn on the face texture (stickers, blush…): checked as a picture change below
          drop(c, b);
          decals.push(...items);
          continue;
        }
        const angles = anglesFor(slot, it);
        // outside surfaces only: the inside of an open tube is never meant to be seen
        const onBody = visible(c, b, sel, () => true, true, angles);
        const alone = visible(c, b, sel, () => false, true, angles);
        drop(c, b);
        renders += angles.length * 2;
        pairs += items.length;
        const ratio = onBody.reduce((a, v) => a + v, 0) / Math.max(1, alone.reduce((a, v) => a + v, 0));
        const front = onBody[0];
        // hidden: less than a third of the item shows, or nothing at all from the front
        const min = slot === 'socks' || slot === 'hand' ? 0.2 : 0.33;
        if (ratio < min || (front < 15 && slot !== 'back')) {
          failed += items.length;
          problems.push({ test: 'visible', items: items.map((i) => i.name), detail: `only ${(ratio * 100).toFixed(0)}% visible on the body (front ${front}px)` });
        } else passed += items.length;
      }
    }
    // face / colour items: the picture must change
    const base = await build(c, {});
    const plain = shoot(c, 0);
    drop(c, base);
    for (const it of [...decals, ...(['eyes', 'brows', 'eyecolor', 'haircolor', 'skin'] as EquipSlot[]).flatMap(bySlot)]) {
      const b = await build(c, { [it.equip]: it.id });
      const px = diff(shoot(c, 0), plain);
      drop(c, b);
      renders += 1;
      pairs += 1;
      if (px < 8) {
        failed++;
        problems.push({ test: 'visible', items: [it.name], detail: `no visible change (${px}px)` });
      } else passed++;
    }
    checks.push({ test: 'visible', itemPairs: pairs, renders, passed, failed });
    log(`visible: ${passed} ok, ${failed} problems`);
  }

  // 2. layering
  for (const [inner, outer, applies] of PAIRS) {
    let renders = 0, passed = 0, failed = 0, pairs = 0;
    const innerClasses = [...classes.get(inner)!.values()];
    const outerClasses = [...classes.get(outer)!.values()];
    // the default hair counts as a hairstyle too
    if (inner === 'hairstyle') innerClasses.push([]);
    for (const outs of outerClasses) {
      const o = outs[0];
      const sel = owns(`${outer}:`);
      const angles = anglesFor(outer, o);
      const alone = await build(c, { [outer]: o.id });
      if (!alone.meshes.some(sel)) {
        drop(c, alone);
        continue;
      }
      const ref = visible(c, alone, sel, () => true, true, angles);
      drop(c, alone);
      for (const ins of innerClasses) {
        if (applies && !applies(ins[0], o)) continue;
        const n = Math.max(1, ins.length) * outs.length;
        pairs += n;
        const outfit: Outfit = { [outer]: o.id };
        if (ins[0]) outfit[inner] = ins[0].id;
        const b = await build(c, outfit);
        const got = visible(c, b, sel, () => true, true, angles);
        drop(c, b);
        renders += angles.length;
        const lost = angles.map((_, k) => (ref[k] - got[k]) / Math.max(1, ref[k]));
        const worst = Math.max(...lost);
        const k = lost.indexOf(worst);
        if (worst > 0.04 && ref[k] - got[k] > 6) {
          const test = `${inner} under ${outer}`;
          const p = {
            test,
            items: [o.name, ins[0]?.name ?? '(default hair)'],
            detail: `${(worst * 100).toFixed(0)}% of the ${outer} covered at ${angles[k]}° (${outs.length}×${Math.max(1, ins.length)} items with these shapes)`,
          };
          const ok = ACCEPT.find((a) => a.test === test && a.outer(o) && (!a.inner || a.inner(ins[0])) && worst <= a.maxLoss);
          if (ok) {
            accepted.push({ ...p, reason: ok.reason });
            passed += n;
          } else {
            failed += n;
            problems.push(p);
          }
        } else passed += n;
      }
    }
    checks.push({ test: `${inner} under ${outer}`, itemPairs: pairs, renders, passed, failed });
    log(`${inner} under ${outer}: ${passed} ok, ${failed} problems`);
  }

  // 3. hairstyles all look different: compare the hair's outline and strands (hair red, rest black)
  {
    const hairs: (Item | null)[] = [null, ...bySlot('hairstyle')];
    const shots: { id: string; px: Uint8Array[]; area: number }[] = [];
    const isHair = (m: Mesh) => m.name === 'hair' || m.name.startsWith('hairstyle:');
    for (const h of hairs) {
      const b = await build(c, h ? { hairstyle: h.id } : {});
      mask(b, isHair);
      const px = ANGLES.map((a) => shoot(c, a));
      drop(c, b);
      shots.push({ id: h?.id ?? 'default', px, area: px.reduce((a, p) => a + redCount(p), 0) });
    }
    let passed = 0, failed = 0;
    for (let i = 0; i < shots.length; i++) {
      for (let j = i + 1; j < shots.length; j++) {
        let d = 0;
        for (let k = 0; k < ANGLES.length; k++) {
          const a = shots[i].px[k], b = shots[j].px[k];
          for (let q = 0; q < a.length; q += 4) if (a[q] > 128 !== b[q] > 128) d++;
        }
        const rel = d / Math.max(shots[i].area, shots[j].area);
        if (rel < 0.06) {
          failed++;
          problems.push({ test: 'hairstyles differ', items: [name(shots[i].id), name(shots[j].id)], detail: `only ${(rel * 100).toFixed(1)}% of the hair differs` });
        } else passed++;
      }
    }
    checks.push({ test: 'hairstyles differ', itemPairs: passed + failed, renders: shots.length * ANGLES.length, passed, failed });
    log(`hairstyles differ: ${passed} ok, ${failed} problems`);
  }

  c.renderer.dispose();
  c.target.dispose();
  return { checks, problems, accepted, seconds: Math.round((performance.now() - t0) / 1000) };
}

/** Debug helper: the red/black masks the checks count, as PNG data URLs (one per angle). */
export async function debugMask(catalog: Catalog, outfit: Outfit, prefix: string, angles = ANGLES, outsideOnly = true): Promise<string[]> {
  const c = setup(catalog);
  const b = await build(c, outfit);
  mask(b, owns(prefix), outsideOnly);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const urls = angles.map((a) => {
    const buf = shoot(c, a);
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] ? 255 : 40;
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  });
  drop(c, b);
  c.renderer.dispose();
  return urls;
}
