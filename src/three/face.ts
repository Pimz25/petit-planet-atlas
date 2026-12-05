// The face is painted on a canvas and mapped onto a patch at the front of
// the head: eyes (drawn, or the eye-style icon), brows, mouth, blush and
// face decals such as paint, bandages or masks.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { imageUrl, type Item } from '../lib/data';
import { faceKind } from './kinds';

export const FACE = {
  w: 512,
  h: 288,
  // patch on the head sphere (see headPatch): front-centred
  phiStart: Math.PI / 2 - 0.95,
  phiLength: 1.9,
  thetaStart: 0.95,
  thetaLength: 1.05,
  eyeX: 96,
  eyeY: 176,
};
/** The game's eyes are big: drawn eyes are scaled up from a 76×90 design. */
const EYE_SCALE = 1.4;

const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = imgCache.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = url;
    });
    imgCache.set(url, p);
  }
  return p;
}

export interface FaceSpec {
  eyeColor: string;
  eyes?: Item;
  eyeTint: boolean; // a colour was picked: tint icon eyes too
  brows?: Item;
  decal?: Item;
}

function drawImage(ctx: CanvasRenderingContext2D, im: HTMLImageElement, cx: number, cy: number, maxW: number, maxH: number, mirror = false) {
  const s = Math.min(maxW / im.width, maxH / im.height);
  const w = im.width * s;
  const h = im.height * s;
  ctx.save();
  ctx.translate(cx, cy);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawnEye(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, name: string, mirror: boolean) {
  const n = name.toLowerCase();
  ctx.save();
  ctx.translate(cx, cy);
  if (mirror) ctx.scale(-1, 1);
  ctx.scale(EYE_SCALE, EYE_SCALE);
  ctx.lineCap = 'round';
  if (n.includes('sleepy')) {
    ctx.strokeStyle = '#3a2a24';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-34, 4);
    ctx.quadraticCurveTo(0, -14, 34, 4);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const dewy = n.includes('dewy');
  const sunlit = n.includes('sunlit');
  const ry = n.includes('square') ? 36 : dewy ? 48 : 45;
  const rx = 38;
  // eye white, clipped to the eye shape (flatter top lid, round bottom)
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-rx, -ry * 0.35);
    ctx.quadraticCurveTo(-rx * 0.6, -ry * 1.05, rx * 0.2, -ry * 0.98);
    ctx.quadraticCurveTo(rx * 0.9, -ry * 0.9, rx, -ry * 0.4);
    ctx.bezierCurveTo(rx * 1.05, ry * 0.75, -rx * 1.05, ry * 0.75, -rx, -ry * 0.35);
    ctx.closePath();
  };
  ctx.save();
  shape();
  ctx.fillStyle = '#fffdf8';
  ctx.fill();
  ctx.clip();
  // iris: dark at the top, the eye colour, lighter towards the bottom (like the game's eyes)
  const base = sunlit ? '#f0a531' : color;
  const g = ctx.createLinearGradient(0, -ry, 0, ry);
  g.addColorStop(0, '#1d1420');
  g.addColorStop(0.28, base);
  g.addColorStop(0.72, base);
  g.addColorStop(1, '#fff3c8');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(1, 4, rx * 0.8, ry * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  // soft glow in the lower half of the iris
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(1, ry * 0.42, rx * 0.5, ry * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(25,16,20,.8)';
  ctx.beginPath();
  ctx.ellipse(1, 2, rx * 0.36, ry * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  if (sunlit) {
    // sun-ray ring round the pupil
    ctx.strokeStyle = '#fff1b8';
    ctx.lineWidth = 4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, 4 + Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 25, 4 + Math.sin(a) * 25);
      ctx.stroke();
    }
  }
  // shadow of the upper lid on the eye
  ctx.fillStyle = 'rgba(60,30,40,.25)';
  ctx.fillRect(-rx * 1.2, -ry * 1.1, rx * 2.4, ry * 0.35);
  ctx.restore();
  // highlights
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(-12, -12, dewy ? 15 : 12, dewy ? 17 : 14, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(14, 20, 6, 0, Math.PI * 2);
  ctx.fill();
  if (dewy) {
    // watery shine along the lower lid
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.5, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // thick upper lash line with a flick at the outer corner, thin lower lash
  ctx.strokeStyle = '#2e1d1a';
  ctx.fillStyle = '#2e1d1a';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-rx - 2, -ry * 0.3);
  ctx.quadraticCurveTo(-rx * 0.6, -ry * 1.08, rx * 0.2, -ry * 1.0);
  ctx.quadraticCurveTo(rx * 0.95, -ry * 0.92, rx + 4, -ry * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx - 6, -ry * 0.78);
  ctx.lineTo(rx + 16, -ry * 0.86);
  ctx.lineTo(rx + 6, -ry * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.55, ry * 0.5);
  ctx.quadraticCurveTo(0, ry * 0.68, rx * 0.65, ry * 0.42);
  ctx.stroke();
  // eyelid fold
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.6, -ry * 1.18);
  ctx.quadraticCurveTo(0, -ry * 1.32, rx * 0.7, -ry * 1.12);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function brow(ctx: CanvasRenderingContext2D, cx: number, cy: number, name: string | undefined, mirror: boolean) {
  const n = (name ?? '').toLowerCase();
  ctx.save();
  ctx.translate(cx, cy);
  if (mirror) ctx.scale(-1, 1);
  ctx.strokeStyle = ctx.fillStyle = '#4a3328';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  if (n.includes('dot')) {
    ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.includes('triangle')) {
    ctx.moveTo(-24, 8);
    ctx.lineTo(22, -8);
    ctx.lineTo(14, 8);
    ctx.fill();
  } else {
    if (n.includes('thick')) ctx.lineWidth = 14;
    if (n.includes('thin')) ctx.lineWidth = 5;
    if (n.includes('droopy')) {
      ctx.moveTo(-28, -8);
      ctx.quadraticCurveTo(0, -12, 28, 8);
    } else if (n.includes('straight')) {
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, -2);
    } else if (n.includes('short')) {
      ctx.moveTo(-18, 4);
      ctx.quadraticCurveTo(0, -12, 18, 4);
    } else if (n) {
      ctx.moveTo(-28, 6);
      ctx.quadraticCurveTo(0, -14, 28, 6);
    } else {
      // default brows (none chosen): soft, thin and a little higher than "Standard Rounded"
      ctx.lineWidth = 5;
      ctx.moveTo(-26, -6);
      ctx.quadraticCurveTo(0, -20, 26, -6);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Paint the face; resolves once any icon images are drawn. */
export function paintFace(spec: FaceSpec): { texture: CanvasTexture; ready: Promise<void> } {
  const canvas = document.createElement('canvas');
  canvas.width = FACE.w;
  canvas.height = FACE.h;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const cx = FACE.w / 2;
  const { eyeX, eyeY } = FACE;

  const eyeUrl = spec.eyes ? imageUrl(spec.eyes) : null;
  const decalUrl = spec.decal ? imageUrl(spec.decal) : null;

  const draw = (eyeImg: HTMLImageElement | null, decalImg: HTMLImageElement | null) => {
    ctx.clearRect(0, 0, FACE.w, FACE.h);
    // blush
    ctx.fillStyle = 'rgba(242,150,140,.42)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * 134, 236, 30, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // eyes
    for (const s of [-1, 1] as const) {
      const x = cx + s * eyeX;
      if (eyeImg) {
        // icons show the character's right eye (screen left): mirror for the other one
        drawImage(ctx, eyeImg, x, eyeY, 126, 126, s === 1);
        if (spec.eyeTint) {
          ctx.save();
          ctx.globalCompositeOperation = 'color';
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = spec.eyeColor;
          ctx.beginPath();
          ctx.arc(x, eyeY + 6, 33, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        drawnEye(ctx, x, eyeY, spec.eyeColor, spec.eyes?.name ?? '', s === -1);
      }
      brow(ctx, x, eyeY - 84, spec.brows?.name, s === -1);
    }
    // nose: a small soft dot
    ctx.fillStyle = 'rgba(214,130,112,.55)';
    ctx.beginPath();
    ctx.ellipse(cx, 238, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // mouth
    ctx.strokeStyle = '#8a4b3c';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 13, 256);
    ctx.quadraticCurveTo(cx, 266, cx + 13, 256);
    ctx.stroke();
    // decals
    if (decalImg && spec.decal) {
      const kind = faceKind(spec.decal);
      if (kind === 'decal-eyes') drawImage(ctx, decalImg, cx, eyeY - 2, 400, 150);
      else if (kind === 'decal-mouth') drawImage(ctx, decalImg, cx, 256, 170, 64);
      else {
        const both = /(freckle|paint)/i.test(spec.decal.name);
        drawImage(ctx, decalImg, cx + 134, 236, 92, 92);
        if (both) drawImage(ctx, decalImg, cx - 134, 236, 92, 92, true);
      }
    }
    texture.needsUpdate = true;
  };

  draw(null, null);
  const ready = Promise.all([eyeUrl ? loadImage(eyeUrl) : null, decalUrl ? loadImage(decalUrl) : null]).then(([e, d]) => {
    if (e || d) draw(e, d);
  });
  return { texture, ready };
}
