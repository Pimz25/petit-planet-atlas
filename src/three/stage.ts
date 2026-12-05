// The 3D stage: renderer, camera, lights, toon outline and rotation.
// Renders on demand only (when the outfit, angle or size changes).
import {
  CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Catalog } from '../lib/data';
import type { Outfit } from '../lib/outfit';
import { applyBillboards, type Built, buildCharacter } from './character';

const OUTLINE = { defaultThickness: 0.0068, defaultColor: new Color('#46291f').toArray() as [number, number, number], defaultAlpha: 0.9 };

export function makeScene() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 300 / 540, 0.1, 50);
  camera.position.set(0, 1.95, 7.6);
  camera.lookAt(0, 1.48, 0);

  scene.add(new HemisphereLight('#fff8ec', '#d9b98c', 1.35));
  const key = new DirectionalLight('#ffffff', 1.5);
  key.position.set(1.6, 2.6, 3.2);
  camera.add(key); // light follows the camera: the model rotates, the light stays
  key.target.position.set(0, 0, -5);
  camera.add(key.target);
  scene.add(camera);

  const shadow = new Mesh(
    new CircleGeometry(0.42, 40).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#a8743c', transparent: true, opacity: 0.16, depthWrite: false }),
  );
  shadow.scale.set(1, 1, 0.55);
  shadow.position.y = 0.002;
  shadow.userData.outlineParameters = { visible: false };
  (shadow.material as MeshBasicMaterial).userData.outlineParameters = { visible: false };
  scene.add(shadow);

  const root = new Group();
  scene.add(root);
  return { scene, camera, root };
}

function makeRenderer(canvas?: HTMLCanvasElement, preserve = false) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: preserve });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export class Stage {
  private renderer: WebGLRenderer;
  private effect: OutlineEffect;
  private scene: Scene;
  private camera: PerspectiveCamera;
  private root: Group;
  private built: Built | null = null;
  private token = 0;
  private raf = 0;
  private angle = 0;
  private ro: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = makeRenderer(canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.effect = new OutlineEffect(this.renderer, OUTLINE);
    ({ scene: this.scene, camera: this.camera, root: this.root } = makeScene());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  private resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the whole character in view in narrow or wide boxes
    const fitV = 28;
    const minAspect = 0.5;
    this.camera.fov = this.camera.aspect < minAspect ? (2 * Math.atan(Math.tan((fitV * Math.PI) / 360) * (minAspect / this.camera.aspect)) * 180) / Math.PI : fitV;
    this.camera.updateProjectionMatrix();
    this.request();
  }

  request() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.root.rotation.y = (this.angle * Math.PI) / 180;
      if (this.built) applyBillboards(this.built.group, this.root.rotation.y);
      this.renderer.clear(); // OutlineEffect leaves autoClear unset
      this.effect.render(this.scene, this.camera);
    });
  }

  setAngle(deg: number) {
    this.angle = deg;
    this.request();
  }

  /** Swap the character; the old one stays until the new one's textures are in. */
  setOutfit(outfit: Outfit, catalog: Catalog): Promise<void> {
    const token = ++this.token;
    const next = buildCharacter(outfit, catalog);
    const swap = () => {
      if (token !== this.token) {
        next.dispose();
        return;
      }
      if (this.built) {
        this.root.remove(this.built.group);
        this.built.dispose();
      }
      this.built = next;
      this.root.add(next.group);
      this.request();
    };
    // show quickly even if a texture is slow
    return Promise.race([next.ready, new Promise((r) => setTimeout(r, 600))]).then(() => {
      swap();
      return next.ready.then(() => token === this.token && this.request());
    }) as Promise<void>;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.built?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

// ---- snapshots for small dolls (saved outfits, compare) -------------------
// One shared offscreen renderer; browsers limit live WebGL contexts.

let snap: { renderer: WebGLRenderer; effect: OutlineEffect; scene: Scene; camera: PerspectiveCamera; root: Group } | null = null;
let queue: Promise<unknown> = Promise.resolve();
const snapCache = new Map<string, Promise<string>>();

export function snapshot(outfit: Outfit, catalog: Catalog, width = 300, height = 540, angle = 0): Promise<string> {
  const key = `${JSON.stringify(outfit)}|${width}x${height}|${angle}`;
  const hit = snapCache.get(key);
  if (hit) return hit;
  const job = queue.then(async () => {
    if (!snap) {
      const renderer = makeRenderer(undefined, true);
      snap = { renderer, effect: new OutlineEffect(renderer, OUTLINE), ...makeScene() };
    }
    const { renderer, effect, scene, camera, root } = snap;
    renderer.setPixelRatio(1);
    renderer.setSize(width * 2, height * 2, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const built = buildCharacter(outfit, catalog);
    await built.ready;
    root.rotation.y = (angle * Math.PI) / 180;
    root.add(built.group);
    applyBillboards(built.group, root.rotation.y);
    renderer.clear();
    effect.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    root.remove(built.group);
    built.dispose();
    return url;
  });
  queue = job.catch(() => undefined);
  snapCache.set(key, job);
  if (snapCache.size > 40) snapCache.delete(snapCache.keys().next().value!);
  return job;
}
