// Catalog types and the mapping from wiki slots to in-app equip slots / tabs.

export type Quality = 'Purple' | 'Gray' | 'Green' | 'Gold';

export const STYLES = [
  'Youthful', 'Romantic', 'Playful', 'Sporty', 'Cool',
  'Classic', 'Professional', 'Fancy', 'Artistic',
] as const;
export type Style = (typeof STYLES)[number];

export const QUALITIES: Quality[] = ['Gold', 'Purple', 'Green', 'Gray'];

/** One item exactly as stored in public/data/clothing.json. */
export interface RawItem {
  id: string;
  name: string;
  slot: string;
  styles: string[];
  set: string | null;
  colors: string[];
  source: string | null;
  price: string | null;
  quality: Quality | null;
  image: string | null;
  /** self-hosted cropped copy (relative to the site root) */
  thumb?: string;
  /** width / height of the cropped image */
  aspect?: number;
  /** up to 3 main colours of the icon, used for the 3D model */
  palette?: string[];
  swatch?: string;
}

/** The places on the character an item can occupy (one item each). */
export type EquipSlot =
  | 'onepiece' | 'top' | 'bottom' | 'socks' | 'footwear'
  | 'headwear' | 'face' | 'ear' | 'hand' | 'handheld' | 'back'
  | 'hairstyle' | 'haircolor' | 'eyes' | 'eyecolor' | 'brows' | 'skin';

export interface Item extends RawItem {
  equip: EquipSlot;
}

export interface Catalog {
  items: Item[];
  byId: Map<string, Item>;
  sets: Map<string, Item[]>;
  scrapedAt: string;
  source: string;
}

/** Slots that describe the body rather than clothing: not scored, not bought as outfits. */
/** URL of the best image for an item: our cropped copy, else the wiki original. */
export function imageUrl(it: RawItem): string | null {
  if (it.thumb) return `${import.meta.env.BASE_URL}${it.thumb}`;
  return it.image;
}

export const APPEARANCE_SLOTS: EquipSlot[] = ['hairstyle', 'haircolor', 'eyes', 'eyecolor', 'brows', 'skin'];

const DIRECT: Record<string, EquipSlot> = {
  'One-Pieces': 'onepiece',
  Costumes: 'onepiece',
  Tops: 'top',
  Bottoms: 'bottom',
  Socks: 'socks',
  Footwear: 'footwear',
  Headwear: 'headwear',
  'Face Accessory': 'face',
  'Back Accessory': 'back',
  'Hand Accessory': 'hand',
  Hairstyle: 'hairstyle',
  'Hair Color': 'haircolor',
  Eyes: 'eyes',
  'Eye Style': 'eyes',
  'Eye Color': 'eyecolor',
  Brows: 'brows',
  'Skin Tone': 'skin',
};

// The wiki lumps many things into "Accessories"; the game splits them into
// sub-tabs. Keyword rules, checked in order, put each one where it belongs.
const ACCESSORY_RULES: [EquipSlot, RegExp][] = [
  ['ear', /earring/i],
  ['hand', /glove/i],
  ['back', /\b(cape|wings?|backpack|bag)\b/i],
  ['face', /(glasses|monocle|face paint|bandage|freckles|mask)/i],
  ['headwear', /\b(hat|beret|headband|hairband|visor|turban|headphones|cap|crown|hood|helmet|tiara)\b/i],
];

export function classify(raw: RawItem): EquipSlot {
  const direct = DIRECT[raw.slot];
  if (direct) return direct;
  if (raw.slot === 'Accessories') {
    for (const [slot, re] of ACCESSORY_RULES) if (re.test(raw.name)) return slot;
    return 'handheld';
  }
  return 'handheld';
}

export function buildCatalog(json: { items: RawItem[]; scrapedAt: string; source: string }): Catalog {
  const items: Item[] = json.items.map((r) => ({ ...r, equip: classify(r) }));
  items.sort((a, b) => a.name.localeCompare(b.name));
  const byId = new Map(items.map((i) => [i.id, i]));
  const sets = new Map<string, Item[]>();
  for (const it of items) {
    if (!it.set) continue;
    const list = sets.get(it.set) ?? [];
    list.push(it);
    sets.set(it.set, list);
  }
  return { items, byId, sets, scrapedAt: json.scrapedAt, source: json.source };
}

export async function loadCatalog(): Promise<Catalog> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/clothing.json`);
  if (!res.ok) throw new Error(`Could not load clothing data (${res.status})`);
  return buildCatalog(await res.json());
}

// ---- Sidebar categories -------------------------------------------------

export type CategoryId =
  | 'outfits' | 'onepieces' | 'tops' | 'bottoms' | 'socks'
  | 'footwear' | 'accessories' | 'appearance' | 'wishlist';

export interface SubTab {
  id: string;
  /** which items belong to this tab */
  match?: (it: Item) => boolean;
  /** colour slot shown in the side swatch panel for this tab */
  swatch?: EquipSlot;
}

export interface Category {
  id: CategoryId;
  subs: SubTab[];
}

const bySlot = (...slots: EquipSlot[]) => (it: Item) => slots.includes(it.equip);

export const CATEGORIES: Category[] = [
  { id: 'outfits', subs: [{ id: 'sets' }, { id: 'mine' }] },
  {
    id: 'onepieces',
    subs: [
      { id: 'onepiece', match: (it) => it.slot === 'One-Pieces' },
      { id: 'costume', match: (it) => it.slot === 'Costumes' },
    ],
  },
  { id: 'tops', subs: [{ id: 'top', match: bySlot('top') }] },
  { id: 'bottoms', subs: [{ id: 'bottom', match: bySlot('bottom') }] },
  { id: 'socks', subs: [{ id: 'socks', match: bySlot('socks') }] },
  { id: 'footwear', subs: [{ id: 'footwear', match: bySlot('footwear') }] },
  {
    id: 'accessories',
    subs: [
      { id: 'headwear', match: bySlot('headwear') },
      { id: 'face', match: bySlot('face') },
      { id: 'ear', match: bySlot('ear') },
      { id: 'hand', match: bySlot('hand') },
      { id: 'handheld', match: bySlot('handheld') },
      { id: 'back', match: bySlot('back') },
    ],
  },
  {
    id: 'appearance',
    subs: [
      { id: 'hairstyle', match: bySlot('hairstyle'), swatch: 'haircolor' },
      { id: 'eyes', match: bySlot('eyes'), swatch: 'eyecolor' },
      { id: 'brows', match: bySlot('brows') },
      { id: 'skin', match: bySlot('skin') },
    ],
  },
  { id: 'wishlist', subs: [{ id: 'want' }, { id: 'owned' }] },
];

export const QUALITY_COLOR: Record<Quality, string> = {
  Gold: '#e2a93c',
  Purple: '#a08ad0',
  Green: '#62a9bd',
  Gray: '#b8b2aa',
};

/** Approximate swatch colours for the wiki's colour names (used for fallbacks + palette). */
export const COLOR_HEX: Record<string, string> = {
  White: '#f7f3ea',
  Black: '#2f2b2a',
  Blue: '#4f7fd0',
  Brown: '#8a5a3c',
  Pink: '#f19bb8',
  Green: '#6fb36a',
  Yellow: '#f3cf4a',
  Red: '#d9534a',
  Gray: '#9a9792',
  Orange: '#ee9440',
  Purple: '#9b6cc7',
  Gold: '#d4a73a',
  Teal: '#3fa6a0',
  Silver: '#c4c8cc',
  Multicolor: 'conic-gradient(#f19bb8,#f3cf4a,#6fb36a,#4f7fd0,#9b6cc7,#f19bb8)',
};
