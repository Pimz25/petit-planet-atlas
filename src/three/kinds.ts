// Which 3D template each item uses. Pure functions (unit-tested).
import type { Item } from '../lib/data';

export type TopKind = 'tee' | 'long' | 'sleeveless';
export type BottomKind = 'shorts' | 'skirt' | 'pants';
export type OnePieceKind = 'dress' | 'longdress' | 'jumpsuit' | 'onesie';
export type SockKind = 'socks' | 'tights';
export type ShoeKind = 'shoes' | 'boots' | 'sandals';
export type HatKind =
  | 'brim' | 'cone' | 'cap' | 'beret' | 'band' | 'helmet'
  | 'beanie' | 'turban' | 'bandana' | 'nightcap' | 'headpiece' | 'plush';
export type FaceKind = 'glasses' | 'earring' | 'decal-eyes' | 'decal-cheek' | 'decal-mouth';
export type BackKind = 'backpack' | 'cape' | 'wings';
export type HairKind = 'short' | 'bob' | 'long' | 'pigtails' | 'ponytail' | 'bun' | 'curly';

const has = (name: string, re: RegExp) => re.test(name);

export function topKind(it: Item): TopKind {
  const n = it.name;
  if (has(n, /\b(cami|tank|vest|bustier|sleeveless)\b/i)) return 'sleeveless';
  if (has(n, /(jacket|coat|hoodie|cardigan|sweater|sweatshirt|armor|armour|uniform|blazer|parka|puffer|robe|pajama|kimono|long[- ]sleeve|knit|fleece|top coat)/i)) return 'long';
  return 'tee';
}

export function bottomKind(it: Item): BottomKind {
  const n = it.name;
  if (has(n, /skirt/i)) return 'skirt';
  if (has(n, /(pants|trousers|jeans|leggings|joggers|slacks|bottoms|overalls|capris|greaves)/i)) return 'pants';
  return 'shorts';
}

export function onePieceKind(it: Item): OnePieceKind {
  const n = it.name;
  if (it.slot === 'Costumes') return 'onesie';
  if (has(n, /(jumpsuit|overalls|romper|coverall|outfit)/i)) return 'jumpsuit';
  if (has(n, /(onesie|\bsuit\b|spacesuit|mummy)/i)) return 'onesie';
  if (has(n, /(hanfu|gown|robe|kimono|qipao|long dress|maxi)/i)) return 'longdress';
  return 'dress';
}

export function sockKind(it: Item): SockKind {
  return has(it.name, /(tights|stockings|leggings|pantyhose)/i) ? 'tights' : 'socks';
}

export function shoeKind(it: Item): ShoeKind {
  const n = it.name;
  if (has(n, /boot/i)) return 'boots';
  if (has(n, /(flip-?flops|sandals|slides|geta)/i)) return 'sandals';
  return 'shoes';
}

export function hatKind(it: Item): HatKind {
  const n = it.name;
  if (has(n, /(headband|hairband|ears|headphones|crown|tiara|wreath|halo)/i)) return 'band';
  if (has(n, /(hairpin|clip|hair bow|\bbows?\b)/i)) return 'headpiece'; // pinned in the hair, no band
  if (has(n, /beret/i)) return 'beret';
  if (has(n, /(\bcap\b|visor)/i)) return 'cap';
  if (has(n, /helmet/i)) return 'helmet';
  if (has(n, /(pointed|witch|wizard|party hat|cone)/i)) return 'cone';
  if (has(n, /miner/i)) return 'helmet';
  if (has(n, /(straw|sun ?hat|bucket|fedora|cowboy|top hat|bonnet|brim|boater|explorer|farming)/i)) return 'brim';
  if (has(n, /beanie/i)) return 'beanie';
  if (has(n, /turban/i)) return 'turban';
  if (has(n, /(bandana|kerchief)/i)) return 'bandana';
  if (has(n, /(nightcap|sleep(ing)? cap)/i)) return 'nightcap';
  if (has(n, /(headpiece|flower|blossom|leaf)/i)) return 'headpiece'; // an ornament worn on top
  return 'plush'; // novelty hats (animals, food…): the icon itself, fitted to the head
}

export function faceKind(it: Item): FaceKind {
  const n = it.name;
  if (has(n, /(glasses|monocle|goggles|spectacles)/i)) return 'glasses';
  if (has(n, /earring/i)) return 'earring'; // the wiki files some earrings under Face
  if (has(n, /(sleep mask|eye ?mask|blindfold)/i)) return 'decal-eyes';
  if (has(n, /(facial mask|face mask|\bmask\b|mustache|moustache)/i)) return 'decal-mouth';
  return 'decal-cheek';
}

export function backKind(it: Item): BackKind {
  const n = it.name;
  if (has(n, /cape|cloak|tailcoat/i)) return 'cape';
  if (has(n, /wing/i)) return 'wings';
  return 'backpack';
}

export function hairKind(it: Item | undefined): HairKind {
  if (!it) return 'short';
  const n = it.name;
  if (has(n, /\bbuns?\b|updo|chignon/i)) return 'bun';
  if (has(n, /(pigtail|twin[- ]?tail|braids)/i)) return 'pigtails';
  if (has(n, /ponytail/i)) return 'ponytail';
  if (has(n, /(curl|puff|afro|locs|perm|wav)/i)) return 'curly';
  if (has(n, /(bob|shaggy)/i)) return 'bob';
  if (has(n, /(long|tresses|straight|flowing|cascade)/i)) return 'long';
  return 'short';
}

// ---- hairstyles -----------------------------------------------------------
// Every hairstyle gets its own combination of fringe, volume, side locks and
// extras, read from its name, so switching hairstyles always shows a change.
// Names without a known keyword still get a stable variation (hash of the id).

export type Fringe = 'clumps' | 'blunt' | 'parted' | 'swept' | 'spiky' | 'none';
export type Locks = 'short' | 'bob' | 'flip' | 'long' | 'none';
export type HairExtra =
  | 'none' | 'pigtails-high' | 'pigtails-low' | 'braids' | 'ponytail' | 'bun' | 'double-bun'
  | 'curly' | 'long' | 'side-curls' | 'puff' | 'locs-short' | 'locs-long' | 'waves' | 'quills';

export interface HairSpec {
  fringe: Fringe;
  /** direction of a swept fringe: 1 towards the character's left */
  sweep: 1 | -1;
  /** extra radius for fuller hair */
  volume: number;
  locks: Locks;
  extra: HairExtra;
  ahoge: boolean;
  spikes: boolean;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const DEFAULT_HAIR: HairSpec = { fringe: 'clumps', sweep: 1, volume: 0, locks: 'short', extra: 'none', ahoge: false, spikes: false };

export function hairSpec(it: Item | undefined): HairSpec {
  if (!it) return DEFAULT_HAIR;
  const n = it.name.toLowerCase();
  const h = hash(it.id);
  const kind = hairKind(it);

  let extra: HairExtra = 'none';
  if (kind === 'bun') extra = /(double|twin|space)/.test(n) ? 'double-bun' : 'bun';
  else if (kind === 'pigtails') extra = /braid/.test(n) ? 'braids' : /high/.test(n) || /waltz/.test(n) ? 'pigtails-high' : 'pigtails-low';
  else if (kind === 'ponytail') extra = 'ponytail';
  else if (kind === 'curly') extra = /princess|twin/.test(n) ? 'side-curls' : /puff|afro/.test(n) ? 'puff' : /locs/.test(n) ? (/short/.test(n) ? 'locs-short' : 'locs-long') : 'curly';
  else if (kind === 'long') extra = /(tresses|wav)/.test(n) ? 'waves' : 'long';
  if (/sonic/.test(n)) extra = 'quills';
  if (/twin-tailed|princess curls/.test(n)) extra = 'side-curls';

  let fringe: Fringe;
  if (/slick/.test(n)) fringe = 'none';
  else if (/(bowl|with fringe|bangs|blunt)/.test(n)) fringe = 'blunt';
  else if (/(curtain|side-part|part|tresses|pleiades)/.test(n)) fringe = 'parted';
  else if (/(spiky|rebel|choppy|passionate|solar|shaggy)/.test(n)) fringe = 'spiky';
  else if (/(side|swept|flippy|silky|messy|bob|sonic)/.test(n)) fringe = 'swept';
  else fringe = (['clumps', 'swept', 'parted', 'blunt'] as const)[h % 4];

  let locks: Locks = 'short';
  if (/flippy/.test(n)) locks = 'flip';
  else if (kind === 'bob') locks = 'bob';
  else if (/pleiades/.test(n)) locks = 'flip';
  else if (extra === 'long' || extra === 'waves') locks = 'long';
  else if (/(crop|slick|spiky)/.test(n)) locks = 'none';

  const volume = extra === 'puff' ? 0.09 : /(puff|curl|locs|flare|shaggy|messy|cloud)/.test(n) ? 0.035 : ((h >> 3) % 3) * 0.008;
  return {
    fringe,
    sweep: /left/.test(n) ? 1 : /right/.test(n) ? -1 : (h >> 5) % 2 ? 1 : -1,
    volume,
    locks,
    extra,
    ahoge: /(perky|ahoge|sprig|starry|choppy|pleiades)/.test(n),
    spikes: /(rebel|solar|passionate)/.test(n), // 'spiky front' is spiky at the front only
  };
}
