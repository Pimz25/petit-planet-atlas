// UI strings. Item names, sets and sources stay in English (they come from the wiki).
// To add a language: copy the `en` block, translate the values, add it to LANGS.
import { signal } from '@preact/signals';

const en = {
  appName: 'Petit Planet Wardrobe',
  dressUp: 'Dress Up',
  'cat.outfits': 'Outfits',
  'cat.onepieces': 'One-Pieces',
  'cat.tops': 'Tops',
  'cat.bottoms': 'Bottoms',
  'cat.socks': 'Socks',
  'cat.footwear': 'Footwear',
  'cat.accessories': 'Accessories',
  'cat.appearance': 'Appearance',
  'cat.wishlist': 'Wishlist',
  'sub.sets': 'Sets',
  'sub.mine': 'My Outfits',
  'sub.onepiece': 'One-Pieces',
  'sub.costume': 'Costumes',
  'sub.top': 'Tops',
  'sub.bottom': 'Bottoms',
  'sub.socks': 'Socks',
  'sub.footwear': 'Footwear',
  'sub.headwear': 'Headwear',
  'sub.face': 'Face Accessories',
  'sub.ear': 'Ear Accessories',
  'sub.hand': 'Hand Accessories',
  'sub.handheld': 'Handhelds',
  'sub.back': 'Back Accessories',
  'sub.hairstyle': 'Hairstyle',
  'sub.eyes': 'Eyes',
  'sub.brows': 'Brows',
  'sub.skin': 'Skin Tone',
  'sub.want': 'Want to Buy',
  'sub.owned': 'Owned',
  'swatch.haircolor': 'Hair Color',
  'swatch.eyecolor': 'Eye Color',
  'swatch.default': 'Default',
  search: 'Search all items…',
  searchResults: '{n} results for “{q}”',
  noItems: 'Nothing here yet.',
  noMatches: 'No items match these filters.',
  clearFilters: 'Clear filters',
  'empty.mine': 'Saved outfits show up here. Press “Save” to keep the current look.',
  'empty.want': 'Tap ♡ on an item’s info card to add it to your shopping list.',
  'empty.owned': 'Mark items you already have as Owned to track what is left to buy.',
  styleCheck: 'Style Check',
  save: 'Save',
  filter: 'Filter',
  compare: 'Compare',
  menu: 'Menu',
  focusView: 'Hide panels',
  rotate: 'Rotate',
  resetOutfit: 'Reset outfit to default',
  outfitReset: 'Outfit reset',
  undo: 'Undo',
  resetView: 'Face front',
  rotateHint: 'Drag the character to turn it',
  info: 'Item details',
  // filters
  'f.title': 'Filter',
  'f.style': 'Style',
  'f.color': 'Color',
  'f.quality': 'Quality',
  'f.source': 'Source',
  'f.set': 'Set',
  'f.any': 'Any',
  'f.status': 'Status',
  'f.status.want': 'Want',
  'f.status.owned': 'Owned',
  'f.status.none': 'Not marked',
  'f.done': 'Done',
  'f.reset': 'Reset',
  'f.unknown': 'Unknown',
  // item info
  'i.slot': 'Slot',
  'i.style': 'Style',
  'i.set': 'Set',
  'i.colors': 'Colors',
  'i.source': 'Source',
  'i.price': 'Price',
  'i.quality': 'Quality',
  'i.pending': 'Pending in-game',
  'i.noPrice': 'No price yet',
  'i.want': 'Want to buy',
  'i.owned': 'Owned',
  'i.wear': 'Try on',
  'i.takeOff': 'Take off',
  'i.wiki': 'View on wiki',
  'i.setPieces': 'Other pieces in this set',
  // style check
  's.title': 'Style Check',
  's.target': 'Target style',
  's.pickTarget': 'Pick the style you are going for to score this outfit.',
  's.score': 'Style match',
  's.noScore': 'No item in this outfit has a known style yet.',
  's.empty': 'Put something on to see the analysis.',
  's.match': 'Matches',
  's.off': 'Off-style',
  's.unknown': 'Style not listed yet',
  's.items': 'Items',
  's.styles': 'Style mix',
  's.palette': 'Color palette',
  's.sets': 'Sets',
  's.setOf': '{a} of {b} pieces',
  's.missing': 'Missing: ',
  's.complete': 'Complete!',
  's.buy': 'Shopping',
  's.buyCount': '{n} item(s) you do not own yet',
  's.allOwned': 'You own every piece of this outfit.',
  's.reads': 'This outfit leans {style}.',
  's.offHint': 'Swap the flagged items to raise the score.',
  // save
  'v.title': 'Save outfit',
  'v.name': 'Outfit name',
  'v.placeholder': 'My cozy look',
  'v.save': 'Save to My Outfits',
  'v.saved': 'Saved!',
  'v.share': 'Share link',
  'v.copy': 'Copy link',
  'v.copied': 'Copied!',
  'v.emptyOutfit': 'The outfit is empty. Try something on first.',
  'v.delete': 'Delete',
  'v.wear': 'Wear',
  'v.untitled': 'Untitled outfit',
  // compare
  'c.title': 'Compare outfits',
  'c.current': 'Current outfit',
  'c.score': 'Match for {style}',
  'c.noTarget': 'Pick a target style in Style Check to compare scores.',
  'c.pieces': '{n} pieces',
  'c.toBuy': '{n} to buy',
  'c.needSaved': 'Save at least one outfit to compare it with the current one.',
  // menu
  'm.title': 'About',
  'm.language': 'Language',
  'm.data': 'Item data from {source}, updated {date}. {n} items.',
  'm.fanmade': 'Fan-made tool. Not affiliated with HoYoverse. Item images belong to their owners and are loaded from the wiki.',
  'm.reset': 'Clear current outfit',
  'm.close': 'Close',
  'set.pieces': '{n} pieces',
  loading: 'Loading wardrobe…',
  loadError: 'Could not load the item list. Check your connection and reload.',
  close: 'Close',
};

export type StringKey = keyof typeof en;
type Dict = Record<StringKey, string>;

export const LANGS: { id: string; label: string; dict: Partial<Dict> }[] = [
  { id: 'en', label: 'English', dict: en },
];

const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('ppw:v1:lang') : null;
export const lang = signal<string>(LANGS.some((l) => l.id === stored) ? (stored as string) : 'en');

export function setLang(id: string) {
  lang.value = id;
  localStorage.setItem('ppw:v1:lang', id);
  document.documentElement.lang = id;
}

export function t(key: StringKey, vars?: Record<string, string | number>): string {
  const dict = LANGS.find((l) => l.id === lang.value)?.dict ?? en;
  let s = dict[key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
