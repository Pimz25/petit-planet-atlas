// App-wide state (signals) persisted to localStorage.
import { computed, effect, signal } from '@preact/signals';
import { APPEARANCE_SLOTS, type Catalog, type CategoryId, type EquipSlot, type Item } from './lib/data';
import type { Outfit, Ownership, Wishlist } from './lib/outfit';
import { wear } from './lib/outfit';

const KEY = 'ppw:v1:';

function load<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(KEY + name);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persist<T>(name: string, s: { value: T }) {
  effect(() => {
    try {
      localStorage.setItem(KEY + name, JSON.stringify(s.value));
    } catch {
      /* storage full or disabled: ignore */
    }
  });
}

export interface SavedOutfit {
  id: string;
  name: string;
  outfit: Outfit;
  target: string | null;
  created: number;
}

export interface Filters {
  styles: string[];
  colors: string[];
  qualities: string[];
  sources: string[];
  sets: string[];
  status: ('want' | 'owned' | 'none')[];
}

export const emptyFilters = (): Filters => ({ styles: [], colors: [], qualities: [], sources: [], sets: [], status: [] });

export const catalog = signal<Catalog | null>(null);
export const outfit = signal<Outfit>(load('outfit', {}));
export const target = signal<string | null>(load('target', null));
export const wishlist = signal<Wishlist>(load('wishlist', {}));
export const saved = signal<SavedOutfit[]>(load('saved', []));

export const category = signal<CategoryId>('tops');
export const subTab = signal<Record<string, string>>({});
export const query = signal('');
export const filters = signal<Filters>(emptyFilters());
/** the item whose name is shown top-right and opened by the (i) button */
export const focused = signal<string | null>(null);

export type Panel = null | 'filter' | 'style' | 'save' | 'compare' | 'menu' | 'info';
export const panel = signal<Panel>(null);
export const infoItem = signal<string | null>(null);
export const focusMode = signal(false);

persist('outfit', outfit);
persist('target', target);
persist('wishlist', wishlist);
persist('saved', saved);

export const activeFilterCount = computed(() => {
  const f = filters.value;
  return f.styles.length + f.colors.length + f.qualities.length + f.sources.length + f.sets.length + f.status.length;
});

export function tryOn(item: Item) {
  const before = outfit.value[item.equip];
  outfit.value = wear(outfit.value, item);
  focused.value = before === item.id ? null : item.id;
}

/** The outfit before the last reset, while its "Undo" is offered. */
export const undoOutfit = signal<Outfit | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | undefined;

/** Take off all clothes and accessories; appearance (hair, eyes, skin…) stays. */
export function resetOutfit() {
  const before = outfit.value;
  const kept: Outfit = {};
  for (const [slot, id] of Object.entries(before)) if (APPEARANCE_SLOTS.includes(slot as EquipSlot)) kept[slot as EquipSlot] = id;
  if (Object.keys(kept).length === Object.keys(before).length) return; // nothing to take off
  outfit.value = kept;
  focused.value = null;
  undoOutfit.value = before;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => (undoOutfit.value = null), 6000);
}

export function undoReset() {
  if (undoOutfit.value) outfit.value = undoOutfit.value;
  undoOutfit.value = null;
  clearTimeout(undoTimer);
}

export function setOwnership(id: string, state: Ownership | null) {
  const next = { ...wishlist.value };
  if (state) next[id] = state;
  else delete next[id];
  wishlist.value = next;
}

export function openInfo(id: string) {
  infoItem.value = id;
  panel.value = 'info';
}
