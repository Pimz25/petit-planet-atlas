// The chibi "paper doll": a drawn mannequin with the worn items' icons pinned
// on top. There are no transparent character sprites for this game, so this
// is an approximation meant for judging colours, styles and combinations.
import { type Catalog, type EquipSlot, imageUrl, type Item } from '../lib/data';
import type { Outfit } from '../lib/outfit';

const DEFAULT_SKIN = '#f3d6bd';
const DEFAULT_HAIR = '#7a5442';
const DEFAULT_EYE = '#6b4632';

interface Box { x: number; y: number; w: number; h: number }

// Where each slot's icon is drawn (viewBox 0 0 300 540).
const BOX: Partial<Record<EquipSlot, Box>> = {
  back: { x: 52, y: 228, w: 196, h: 176 },
  socks: { x: 106, y: 410, w: 88, h: 80 },
  footwear: { x: 94, y: 452, w: 112, h: 72 },
  bottom: { x: 94, y: 350, w: 112, h: 100 },
  top: { x: 74, y: 246, w: 152, h: 126 },
  onepiece: { x: 58, y: 240, w: 184, h: 236 },
  hand: { x: 194, y: 350, w: 52, h: 50 },
  handheld: { x: 206, y: 268, w: 92, h: 150 },
  hairstyle: { x: 18, y: 26, w: 264, h: 244 },
  face: { x: 84, y: 150, w: 132, h: 70 },
  ear: { x: 236, y: 168, w: 44, h: 64 },
  headwear: { x: 34, y: 6, w: 232, h: 150 },
};

function luminanceMatrix(hex: string, gain = 2.1): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) * gain);
  const row = (c: number) => `${0.3 * c} ${0.59 * c} ${0.11 * c} 0 0`;
  return `${row(r)} ${row(g)} ${row(b)} 0 0 0 1 0`;
}

function Pinned({ item, box, filter, mirror }: { item: Item; box: Box; filter?: string; mirror?: boolean }) {
  const src = imageUrl(item);
  if (!src) return null;
  const transform = mirror ? `translate(${box.x * 2 + box.w} 0) scale(-1 1)` : undefined;
  return (
    <image
      href={src}
      x={box.x}
      y={box.y}
      width={box.w}
      height={box.h}
      preserveAspectRatio="xMidYMid meet"
      filter={filter}
      transform={transform}
      class="doll-item"
      data-slot={item.equip}
    />
  );
}

/** Brow shapes keyed by words in the wiki brow names. */
function browPath(name: string | undefined): { d: string; w: number } {
  const n = (name ?? '').toLowerCase();
  if (n.includes('dot')) return { d: 'M-5 0a5 4 0 1 0 10 0a5 4 0 1 0-10 0', w: 0 };
  if (n.includes('triangle')) return { d: 'M-12 4 L10 -4 L6 4 Z', w: 0 };
  if (n.includes('droopy')) return { d: 'M-14 -4 Q0 -6 14 4', w: 4 };
  if (n.includes('straight')) return { d: 'M-14 0 L14 -1', w: 4.5 };
  if (n.includes('thick')) return { d: 'M-14 3 Q0 -8 14 3', w: 7 };
  if (n.includes('thin')) return { d: 'M-15 4 Q0 -8 15 3', w: 2.4 };
  if (n.includes('short')) return { d: 'M-9 2 Q0 -6 9 2', w: 4.5 };
  return { d: 'M-14 3 Q0 -7 14 3', w: 4 };
}

function eyeShape(name: string | undefined): 'round' | 'sleepy' | 'square' | 'dewy' {
  const n = (name ?? '').toLowerCase();
  if (n.includes('sleepy')) return 'sleepy';
  if (n.includes('square')) return 'square';
  if (n.includes('dewy') || n.includes('sunlit')) return 'dewy';
  return 'round';
}

function DrawnEye({ cx, cy, color, shape, flip }: { cx: number; cy: number; color: string; shape: string; flip?: boolean }) {
  const s = flip ? -1 : 1;
  if (shape === 'sleepy') {
    return (
      <g transform={`translate(${cx} ${cy})`}>
        <path d="M-17 2 Q0 -6 17 2" stroke="#3a2a24" stroke-width="4" fill="none" stroke-linecap="round" />
        <path d={`M${-17 * s} 2 l${-4 * s} -4`} stroke="#3a2a24" stroke-width="3" stroke-linecap="round" />
      </g>
    );
  }
  const ry = shape === 'square' ? 17 : 21;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <ellipse rx="17" ry={ry} fill="#fffdf8" />
      <ellipse cy="3" rx="14" ry={ry - 3} fill={color} />
      <ellipse cy="6" rx="7" ry={ry - 11} fill="#2a1d1a" opacity=".75" />
      <circle cx={-5 * s} cy="-5" r="5" fill="#fff" />
      <circle cx={5 * s} cy="10" r="2.4" fill="#fff" opacity=".8" />
      {shape === 'dewy' && <ellipse cy="14" rx="10" ry="3" fill="#fff" opacity=".45" />}
      <path d={`M-19 ${-ry + 6} Q0 ${-ry - 6} 19 ${-ry + 6}`} stroke="#3a2a24" stroke-width="4.5" fill="none" stroke-linecap="round" />
      <path d={`M${19 * s} ${-ry + 6} l${5 * s} -5`} stroke="#3a2a24" stroke-width="3.5" stroke-linecap="round" />
    </g>
  );
}

export function Doll({ outfit, catalog, class: cls }: { outfit: Outfit; catalog: Catalog; class?: string }) {
  const get = (slot: EquipSlot) => {
    const id = outfit[slot];
    return id ? catalog.byId.get(id) : undefined;
  };
  const skin = get('skin')?.swatch ?? DEFAULT_SKIN;
  const hairColor = get('haircolor')?.swatch;
  const hair = hairColor ?? DEFAULT_HAIR;
  const eyeColor = get('eyecolor')?.swatch ?? DEFAULT_EYE;
  const hairstyle = get('hairstyle');
  const eyes = get('eyes');
  const brow = browPath(get('brows')?.name);
  const shade = 'rgba(120,70,40,.18)';
  const wearingTop = Boolean(outfit.top || outfit.onepiece);
  const wearingBottom = Boolean(outfit.bottom || outfit.onepiece);
  const hairFilterId = hairColor ? `hair-${hairColor.slice(1)}` : undefined;
  // hairstyle icons are a neutral grey-brown; match the fringe to them unless a colour is picked
  const fringe = hairColor ?? '#8a766c';

  const pin = (slot: EquipSlot, extra?: { filter?: string; mirror?: boolean }) => {
    const it = get(slot);
    const box = BOX[slot];
    return it && box ? <Pinned item={it} box={box} {...extra} /> : null;
  };

  return (
    <svg class={cls ?? 'doll'} viewBox="0 0 300 540" role="img" aria-label="Character preview">
      <defs>
        {hairFilterId && (
          <filter id={hairFilterId} color-interpolation-filters="sRGB">
            <feColorMatrix type="matrix" values={luminanceMatrix(hair)} />
          </filter>
        )}
        <radialGradient id="floor" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#8a5a2b" stop-opacity=".22" />
          <stop offset="100%" stop-color="#8a5a2b" stop-opacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="150" cy="512" rx="96" ry="16" fill="url(#floor)" />

      {pin('back')}

      {/* back hair: the hairstyle's own icon sits behind the head so the face stays visible */}
      {hairstyle?.image
        ? pin('hairstyle', { filter: hairFilterId ? `url(#${hairFilterId})` : undefined })
        : <ellipse cx="150" cy="150" rx="112" ry="104" fill={hair} />}

      {/* legs + feet */}
      <rect x="116" y="380" width="30" height="116" rx="15" fill={skin} />
      <rect x="154" y="380" width="30" height="116" rx="15" fill={skin} />
      {!outfit.footwear && (
        <g fill="#f8f1e4" stroke={shade} stroke-width="2">
          <ellipse cx="128" cy="498" rx="22" ry="12" />
          <ellipse cx="172" cy="498" rx="22" ry="12" />
        </g>
      )}

      {/* arms (A-pose) */}
      <g stroke={skin} stroke-width="22" stroke-linecap="round" fill="none">
        <path d="M112 276 Q92 320 80 368" />
        <path d="M188 276 Q208 320 220 368" />
      </g>

      {/* torso + neck + base clothes */}
      <rect x="139" y="236" width="22" height="36" rx="9" fill={skin} />
      <path d="M150 384 L100 384 Q96 356 104 330 L108 280 Q150 262 192 280 L196 330 Q204 356 200 384 Z" fill={skin} />
      {!wearingTop && (
        <path d="M108 282 Q150 266 192 282 L196 340 Q150 352 104 340 Z" fill="#fbf5ea" stroke={shade} stroke-width="2" />
      )}
      {!wearingBottom && (
        <path d="M103 338 Q150 350 197 338 L202 398 Q178 404 154 398 L150 380 L146 398 Q122 404 98 398 Z" fill="#efe3cf" stroke={shade} stroke-width="2" />
      )}

      {pin('socks')}
      {pin('footwear')}
      {pin('bottom')}
      {pin('top')}
      {pin('onepiece')}

      {/* hands sit above sleeves */}
      <circle cx="80" cy="374" r="14" fill={skin} />
      <circle cx="220" cy="374" r="14" fill={skin} />
      {pin('hand')}
      {get('hand') && <Pinned item={get('hand')!} box={{ x: 54, y: 350, w: 52, h: 50 }} mirror />}
      {pin('handheld')}

      {/* head */}
      <ellipse cx="50" cy="176" rx="14" ry="18" fill={skin} />
      <ellipse cx="250" cy="176" rx="14" ry="18" fill={skin} />
      <ellipse cx="150" cy="160" rx="100" ry="94" fill={skin} />
      <ellipse cx="96" cy="208" rx="15" ry="8" fill="#f2a29a" opacity=".45" />
      <ellipse cx="204" cy="208" rx="15" ry="8" fill="#f2a29a" opacity=".45" />

      {/* eyes: the item's own icon when it has one, otherwise drawn */}
      {eyes?.image ? (
        <>
          <Pinned item={eyes} box={{ x: 82, y: 152, w: 58, h: 58 }} mirror />
          <Pinned item={eyes} box={{ x: 160, y: 152, w: 58, h: 58 }} />
        </>
      ) : (
        <>
          <DrawnEye cx={113} cy={184} color={eyeColor} shape={eyeShape(eyes?.name)} flip />
          <DrawnEye cx={187} cy={184} color={eyeColor} shape={eyeShape(eyes?.name)} />
        </>
      )}
      {eyes?.image && get('eyecolor') && (
        <g opacity=".35" style={{ mixBlendMode: 'color' }}>
          <circle cx="111" cy="184" r="14" fill={eyeColor} />
          <circle cx="189" cy="184" r="14" fill={eyeColor} />
        </g>
      )}

      {/* brows */}
      <g fill={brow.w ? 'none' : '#4a3328'} stroke="#4a3328" stroke-width={brow.w} stroke-linecap="round">
        <path d={brow.d} transform="translate(113 150) scale(-1 1)" />
        <path d={brow.d} transform="translate(187 150)" />
      </g>

      {/* mouth */}
      <path d="M142 222 Q150 229 158 222" stroke="#8a4b3c" stroke-width="3.2" fill="none" stroke-linecap="round" />

      {/* front hair / fringe */}
      {hairstyle?.image ? (
        <g fill={fringe}>
          <path d="M52 150 C52 92 96 60 150 60 C204 60 248 92 248 150 C236 130 222 118 204 110 C204 126 196 136 184 140 C180 128 172 118 160 112 C150 128 130 140 104 144 C110 132 112 122 110 114 C90 124 66 134 52 150 Z" />
        </g>
      ) : (
        <g fill={hair}>
          <path d="M48 168 C40 92 92 50 150 50 C210 50 262 92 252 168 C238 140 224 122 206 112 C206 132 196 142 182 148 C178 132 170 120 160 112 C150 132 128 146 102 150 C110 136 112 124 110 114 C88 126 64 146 48 168 Z" />
          <path d="M150 50 C160 34 182 30 196 40 C178 40 166 46 160 56 Z" />
        </g>
      )}

      {pin('face')}
      {pin('ear')}
      {pin('headwear')}
    </svg>
  );
}
