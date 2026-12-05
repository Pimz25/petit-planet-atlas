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
  eyeX: 92,
  eyeY: 178,
};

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
  const ry = n.includes('square') ? 34 : dewy ? 48 : 44;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // sunlit eyes: a warm golden iris whatever the eye colour
  ctx.fillStyle = sunlit ? '#f0a531' : color;
  ctx.beginPath();
  ctx.ellipse(0, 6, 28, ry - 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,20,18,.75)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, ry - 22, 0, 0, Math.PI * 2);
  ctx.fill();
  if (sunlit) {
    // sun-ray ring round the pupil
    ctx.strokeStyle = '#fff1b8';
    ctx.lineWidth = 4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 12, 12 + Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 24, 12 + Math.sin(a) * 24);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-10, -10, dewy ? 15 : 10, 0, Math.PI * 2);
  ctx.fill();
  if (dewy) {
    // watery shine along the lower lid
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, ry - 14, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(10, 20, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#3a2a24';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-38, -ry + 12);
  ctx.quadraticCurveTo(0, -ry - 12, 38, -ry + 12);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(38, -ry + 12);
  ctx.lineTo(48, -ry + 2);
  ctx.stroke();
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
      ctx.ellipse(cx + s * 128, 228, 30, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // eyes
    for (const s of [-1, 1] as const) {
      const x = cx + s * eyeX;
      if (eyeImg) {
        // icons show the character's right eye (screen left): mirror for the other one
        drawImage(ctx, eyeImg, x, eyeY, 92, 92, s === 1);
        if (spec.eyeTint) {
          ctx.save();
          ctx.globalCompositeOperation = 'color';
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = spec.eyeColor;
          ctx.beginPath();
          ctx.arc(x, eyeY + 4, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        drawnEye(ctx, x, eyeY, spec.eyeColor, spec.eyes?.name ?? '', s === -1);
      }
      brow(ctx, x, eyeY - 66, spec.brows?.name, s === -1);
    }
    // mouth
    ctx.strokeStyle = '#8a4b3c';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 14, 246);
    ctx.quadraticCurveTo(cx, 258, cx + 14, 246);
    ctx.stroke();
    // decals
    if (decalImg && spec.decal) {
      const kind = faceKind(spec.decal);
      if (kind === 'decal-eyes') drawImage(ctx, decalImg, cx, eyeY - 4, 330, 120);
      else if (kind === 'decal-mouth') drawImage(ctx, decalImg, cx, 250, 170, 90);
      else {
        const both = /(freckle|paint)/i.test(spec.decal.name);
        drawImage(ctx, decalImg, cx + 128, 222, 92, 92);
        if (both) drawImage(ctx, decalImg, cx - 128, 222, 92, 92, true);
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
