// Pure outfit logic: slot rules, analysis and share-link encoding.
import { APPEARANCE_SLOTS, type Catalog, type EquipSlot, type Item, STYLES } from './data';

export type Outfit = Partial<Record<EquipSlot, string>>;
export type Ownership = 'want' | 'owned';
export type Wishlist = Record<string, Ownership>;

/**
 * Put an item on. Clicking an item that is already worn takes it off.
 * One-pieces/costumes and tops/bottoms are mutually exclusive.
 */
export function wear(outfit: Outfit, item: Item, toggle = true): Outfit {
  const next: Outfit = { ...outfit };
  if (toggle && next[item.equip] === item.id) {
    delete next[item.equip];
    return next;
  }
  next[item.equip] = item.id;
  if (item.equip === 'onepiece') {
    delete next.top;
    delete next.bottom;
  } else if (item.equip === 'top' || item.equip === 'bottom') {
    delete next.onepiece;
  }
  return next;
}

/** Wear every piece of a set (later pieces win their slot). */
export function wearSet(outfit: Outfit, pieces: Item[]): Outfit {
  let next = outfit;
  // one-pieces first so a set's separate top/bottom can still win if present
  const ordered = [...pieces].sort((a, b) => Number(b.equip === 'onepiece') - Number(a.equip === 'onepiece'));
  const taken = new Set<EquipSlot>();
  for (const p of ordered) {
    if (taken.has(p.equip)) continue; // set has two variants for one slot: keep first
    taken.add(p.equip);
    next = wear(next, p, false);
  }
  return next;
}

export function wornItems(outfit: Outfit, catalog: Catalog): Item[] {
  return Object.values(outfit)
    .map((id) => (id ? catalog.byId.get(id) : undefined))
    .filter((x): x is Item => Boolean(x));
}

export type Verdict = 'match' | 'off' | 'unknown';

export interface SetProgress {
  name: string;
  worn: Item[];
  missing: Item[];
}

export interface Analysis {
  clothing: Item[];
  verdicts: Map<string, Verdict>;
  score: number | null; // 0–100, null when nothing can be judged
  styleCounts: [string, number][];
  colors: [string, number][];
  sets: SetProgress[];
  toBuy: Item[];
  owned: Item[];
  leading: string | null;
}

export function analyse(outfit: Outfit, catalog: Catalog, target: string | null, wishlist: Wishlist = {}): Analysis {
  const clothing = wornItems(outfit, catalog).filter((it) => !APPEARANCE_SLOTS.includes(it.equip));
  const verdicts = new Map<string, Verdict>();
  let match = 0;
  let off = 0;
  for (const it of clothing) {
    let v: Verdict = 'unknown';
    if (target && it.styles.length) v = it.styles.includes(target) ? 'match' : 'off';
    if (v === 'match') match++;
    if (v === 'off') off++;
    verdicts.set(it.id, v);
  }
  const score = match + off ? Math.round((match / (match + off)) * 100) : null;

  const styleTally = new Map<string, number>();
  for (const it of clothing) for (const s of it.styles) styleTally.set(s, (styleTally.get(s) ?? 0) + 1);
  const styleCounts = [...styleTally].sort((a, b) => b[1] - a[1] || STYLES.indexOf(a[0] as never) - STYLES.indexOf(b[0] as never));

  const colorTally = new Map<string, number>();
  for (const it of clothing) for (const c of it.colors) colorTally.set(c, (colorTally.get(c) ?? 0) + 1);
  const colors = [...colorTally].sort((a, b) => b[1] - a[1]);

  const setNames = [...new Set(clothing.map((i) => i.set).filter((s): s is string => Boolean(s)))];
  const wornIds = new Set(clothing.map((i) => i.id));
  const sets = setNames.map((name) => {
    const pieces = catalog.sets.get(name) ?? [];
    return {
      name,
      worn: pieces.filter((p) => wornIds.has(p.id)),
      missing: pieces.filter((p) => !wornIds.has(p.id) && !APPEARANCE_SLOTS.includes(p.equip)),
    };
  });

  return {
    clothing,
    verdicts,
    score,
    styleCounts,
    colors,
    sets,
    toBuy: clothing.filter((i) => wishlist[i.id] !== 'owned'),
    owned: clothing.filter((i) => wishlist[i.id] === 'owned'),
    leading: styleCounts[0]?.[0] ?? null,
  };
}

// ---- Share links --------------------------------------------------------

export function encodeShare(outfit: Outfit, target: string | null): string {
  const params = new URLSearchParams();
  const ids = Object.values(outfit).filter(Boolean) as string[];
  if (ids.length) params.set('o', ids.join(','));
  if (target) params.set('t', target);
  return params.toString();
}

export function decodeShare(hash: string, catalog: Catalog): { outfit: Outfit; target: string | null } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const o = params.get('o');
  const t = params.get('t');
  if (!o && !t) return null;
  let outfit: Outfit = {};
  for (const id of (o ?? '').split(',')) {
    const it = catalog.byId.get(id.trim());
    if (it) outfit = wear(outfit, it, false);
  }
  const target = t && (STYLES as readonly string[]).includes(t) ? t : null;
  return { outfit, target };
}
