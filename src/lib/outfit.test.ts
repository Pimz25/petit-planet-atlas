import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, classify, type RawItem } from './data';
import { analyse, decodeShare, encodeShare, wear, wearSet } from './outfit';

const raw = (over: Partial<RawItem>): RawItem => ({
  id: 'x', name: 'X', slot: 'Tops', styles: [], set: null, colors: [], source: null,
  price: null, quality: 'Green', image: null, ...over,
});

const catalog = buildCatalog({
  scrapedAt: 'now',
  source: 'test',
  items: [
    raw({ id: 'top-a', name: 'Top A', slot: 'Tops', styles: ['Romantic'], set: 'Cloud', colors: ['Blue'] }),
    raw({ id: 'skirt-a', name: 'Skirt A', slot: 'Bottoms', styles: ['Cool'], set: 'Cloud', colors: ['White'] }),
    raw({ id: 'shoes-a', name: 'Shoes A', slot: 'Footwear', styles: [], set: 'Cloud' }),
    raw({ id: 'dress', name: 'Dress', slot: 'One-Pieces', styles: ['Romantic', 'Fancy'], colors: ['Blue'] }),
    raw({ id: 'onesie', name: 'Onesie', slot: 'Costumes', styles: ['Playful'] }),
    raw({ id: 'hair', name: 'Hair', slot: 'Hairstyle' }),
  ],
});
const item = (id: string) => catalog.byId.get(id)!;

describe('classify', () => {
  it('splits wiki Accessories into game sub-tabs', () => {
    const c = (name: string) => classify(raw({ slot: 'Accessories', name }));
    expect(c('Aqua Star Earrings')).toBe('ear');
    expect(c("Astral Dreamseeker's Hat")).toBe('headwear');
    expect(c('Mint Headphones')).toBe('headwear');
    expect(c('Starcrest Gloves')).toBe('hand');
    expect(c('Cloud Waltz Wings')).toBe('back');
    expect(c('StarDash Backpack')).toBe('back');
    expect(c('Chic Pink Cat-Eye Sunglasses')).toBe('face');
    expect(c('Golden Star Face Paint')).toBe('face');
    expect(c('Classic Lantern')).toBe('handheld');
    expect(c('Blues Umbrella')).toBe('handheld');
  });
  it('maps direct slots', () => {
    expect(classify(raw({ slot: 'Costumes' }))).toBe('onepiece');
    expect(classify(raw({ slot: 'Eye Style' }))).toBe('eyes');
  });
});

describe('wear', () => {
  it('one-piece removes top and bottom', () => {
    let o = wear({}, item('top-a'));
    o = wear(o, item('skirt-a'));
    o = wear(o, item('dress'));
    expect(o).toEqual({ onepiece: 'dress' });
  });
  it('top removes one-piece / costume', () => {
    let o = wear({}, item('onesie'));
    o = wear(o, item('top-a'));
    expect(o).toEqual({ top: 'top-a' });
  });
  it('clicking a worn item takes it off', () => {
    const o = wear(wear({}, item('top-a')), item('top-a'));
    expect(o).toEqual({});
  });
  it('wearSet puts on all pieces', () => {
    const o = wearSet({ onepiece: 'dress' }, catalog.sets.get('Cloud')!);
    expect(o).toEqual({ top: 'top-a', bottom: 'skirt-a', footwear: 'shoes-a' });
  });
});

describe('analyse', () => {
  const o = { top: 'top-a', bottom: 'skirt-a', footwear: 'shoes-a', hairstyle: 'hair' };
  it('scores only items with a known style and ignores appearance', () => {
    const a = analyse(o, catalog, 'Romantic');
    expect(a.clothing.map((i) => i.id).sort()).toEqual(['shoes-a', 'skirt-a', 'top-a']);
    expect(a.verdicts.get('top-a')).toBe('match');
    expect(a.verdicts.get('skirt-a')).toBe('off');
    expect(a.verdicts.get('shoes-a')).toBe('unknown');
    expect(a.score).toBe(50);
  });
  it('reports set progress and shopping list', () => {
    const a = analyse({ top: 'top-a' }, catalog, null, { 'top-a': 'owned' });
    expect(a.score).toBeNull();
    expect(a.sets[0].worn.length).toBe(1);
    expect(a.sets[0].missing.map((i) => i.id)).toEqual(['shoes-a', 'skirt-a']);
    expect(a.toBuy).toEqual([]);
  });
});

describe('share links', () => {
  it('round-trips', () => {
    const hash = encodeShare({ top: 'top-a', bottom: 'skirt-a' }, 'Cool');
    expect(decodeShare('#' + hash, catalog)).toEqual({ outfit: { top: 'top-a', bottom: 'skirt-a' }, target: 'Cool' });
  });
  it('ignores unknown ids and styles', () => {
    expect(decodeShare('#o=nope,top-a&t=Evil', catalog)).toEqual({ outfit: { top: 'top-a' }, target: null });
  });
});

describe('real data', () => {
  const json = JSON.parse(readFileSync('public/data/clothing.json', 'utf8'));
  const real = buildCatalog(json);
  it('has unique ids and every item lands in a slot', () => {
    expect(real.byId.size).toBe(real.items.length);
    expect(real.items.length).toBeGreaterThan(600);
  });
  it('colour slots have swatches', () => {
    const colourItems = real.items.filter((i) => ['haircolor', 'eyecolor', 'skin'].includes(i.equip));
    expect(colourItems.every((i) => /^#[0-9a-f]{6}$/.test(i.swatch ?? ''))).toBe(true);
  });
});
