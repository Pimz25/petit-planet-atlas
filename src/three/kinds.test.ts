import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, type Item, type RawItem } from '../lib/data';
import {
  backKind, bottomKind, DEFAULT_HAIR, faceKind, hairKind, hairSpec, hatKind, onePieceKind, shoeKind, sockKind, topKind,
} from './kinds';

const item = (name: string, slot = 'Tops'): Item =>
  ({ id: 'x', name, slot, styles: [], set: null, colors: [], source: null, price: null, quality: null, image: null, equip: 'top' }) as Item;

describe('3D template choice', () => {
  it('tops', () => {
    expect(topKind(item('Black & Purple Polka Dot Cami'))).toBe('sleeveless');
    expect(topKind(item('Black Puffer Coat'))).toBe('long');
    expect(topKind(item('Blue Collared Sweatshirt'))).toBe('long');
    expect(topKind(item('Basic Shirt'))).toBe('tee');
  });
  it('bottoms', () => {
    expect(bottomKind(item('Blue Casual Midi Skirt'))).toBe('skirt');
    expect(bottomKind(item('Black Skinny Jeans'))).toBe('pants');
    expect(bottomKind(item('Loomix Nova Capris'))).toBe('pants');
    expect(bottomKind(item('Blue Cargo Shorts'))).toBe('shorts');
  });
  it('one-pieces and costumes', () => {
    expect(onePieceKind(item('Amber Dinosaur Onesie', 'Costumes'))).toBe('onesie');
    expect(onePieceKind(item('Blue Utility Jumpsuit', 'One-Pieces'))).toBe('jumpsuit');
    expect(onePieceKind(item('Blossoming Gardenia Hanfu', 'One-Pieces'))).toBe('longdress');
    expect(onePieceKind(item('Cloud Waltz Dress', 'One-Pieces'))).toBe('dress');
  });
  it('legs and feet', () => {
    expect(sockKind(item('Black Tights'))).toBe('tights');
    expect(sockKind(item('Cloud Waltz Socks'))).toBe('socks');
    expect(shoeKind(item("Astral Dreamseeker's Boots"))).toBe('boots');
    expect(shoeKind(item('Beach Flip-Flops'))).toBe('sandals');
    expect(shoeKind(item('Cloud Waltz Shoes'))).toBe('shoes');
  });
  it('head, face and back', () => {
    expect(hatKind(item('Cloud Waltz Hairband'))).toBe('band');
    expect(hatKind(item('Black Beret'))).toBe('beret');
    expect(hatKind(item('Blue & White Visor'))).toBe('cap');
    expect(hatKind(item('Bazaar Pointed Hat'))).toBe('cone');
    expect(hatKind(item('Lumenite Miner\'s Hat'))).toBe('helmet');
    expect(hatKind(item('Blue Feather Straw Hat'))).toBe('brim');
    expect(hatKind(item('Cute Crab Hat'))).toBe('plush');
    expect(hatKind(item('Deckgraff Beanie'))).toBe('beanie');
    expect(hatKind(item('Pink Towel Turban'))).toBe('turban');
    expect(hatKind(item('Hardy Work Bandana'))).toBe('bandana');
    expect(hatKind(item('Polystar Nightcap'))).toBe('nightcap');
    expect(hatKind(item('Coffee Cup Headpiece'))).toBe('headpiece');
    expect(hatKind(item('Legato Hairpin'))).toBe('headpiece');
    expect(hatKind(item('Starry Twin Bows'))).toBe('headpiece');
    expect(faceKind(item('Stardust Glasses'))).toBe('glasses');
    expect(faceKind(item("Galactic Dreamseeker's Earring"))).toBe('earring');
    expect(faceKind(item('Wide-Awake Sleep Mask'))).toBe('decal-eyes');
    expect(faceKind(item('Hollow Bamboo Mustache'))).toBe('decal-mouth');
    expect(faceKind(item('Puffy Mushroom Freckles'))).toBe('decal-cheek');
    expect(backKind(item("Astral Dreamseeker's Cape"))).toBe('cape');
    expect(backKind(item('Cloud Waltz Wings'))).toBe('wings');
    expect(backKind(item('Bunny Backpack'))).toBe('backpack');
  });
  it('hair', () => {
    expect(hairKind(undefined)).toBe('short');
    expect(hairKind(item('Cloud Waltz Pigtails'))).toBe('pigtails');
    expect(hairKind(item('Double Space Buns'))).toBe('bun');
    expect(hairKind(item('High Ponytail'))).toBe('ponytail');
  });
});

describe('real catalogue', () => {
  const json = JSON.parse(readFileSync(new URL('../../public/data/clothing.json', import.meta.url), 'utf8')) as { items: RawItem[]; scrapedAt: string; source: string };
  const c = buildCatalog(json);
  it('every item with an image has a self-hosted copy for WebGL', () => {
    const missing = c.items.filter((i) => i.image && !i.thumb);
    expect(missing.map((i) => i.id)).toEqual([]);
  });
  it('every hairstyle gets its own look (fringe, locks, volume, extras)', () => {
    const hair = c.items.filter((i) => i.equip === 'hairstyle');
    const specs = hair.map((h) => JSON.stringify(hairSpec(h)));
    const dupes = specs.flatMap((s, i) => specs.slice(i + 1).flatMap((t, j) => (s === t ? [`${hair[i].name} = ${hair[i + 1 + j].name}`] : [])));
    expect(dupes).toEqual([]);
    expect(specs).not.toContain(JSON.stringify(DEFAULT_HAIR));
  });
  it('every thumbnail has an aspect ratio and a palette', () => {
    for (const i of c.items.filter((x) => x.thumb)) {
      expect(i.aspect, i.id).toBeGreaterThan(0);
      expect(Array.isArray(i.palette), i.id).toBe(true);
    }
  });
});
