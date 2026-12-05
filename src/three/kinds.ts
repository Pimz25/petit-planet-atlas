// Which 3D template each item uses. Pure functions (unit-tested).
import type { Item } from '../lib/data';

export type TopKind = 'tee' | 'long' | 'sleeveless';
export type BottomKind = 'shorts' | 'skirt' | 'pants';
export type OnePieceKind = 'dress' | 'longdress' | 'jumpsuit' | 'onesie';
export type SockKind = 'socks' | 'tights';
export type ShoeKind = 'shoes' | 'boots' | 'sandals';
export type HatKind = 'brim' | 'cone' | 'cap' | 'beret' | 'band' | 'helmet' | 'dome';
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
  if (has(n, /(headband|hairband|hair bow|\bbows?\b|ears|headphones|crown|tiara|hairpin|clip|wreath|halo)/i)) return 'band';
  if (has(n, /beret/i)) return 'beret';
  if (has(n, /(\bcap\b|visor)/i)) return 'cap';
  if (has(n, /helmet/i)) return 'helmet';
  if (has(n, /(pointed|witch|wizard|party hat|cone)/i)) return 'cone';
  if (has(n, /miner/i)) return 'helmet';
  if (has(n, /(straw|sun ?hat|bucket|fedora|cowboy|top hat|bonnet|brim|boater|explorer|farming)/i)) return 'brim';
  return 'dome'; // plush / novelty hats that hug the head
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
