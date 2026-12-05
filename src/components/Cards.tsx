import { useState } from 'preact/hooks';
import { COLOR_HEX, type Item, imageUrl, QUALITY_COLOR } from '../lib/data';
import type { Ownership } from '../lib/outfit';
import { Icons } from './icons';

export function colorFill(name: string | undefined): string {
  return (name && COLOR_HEX[name]) || '#d9cbb2';
}

/** Image with a coloured placeholder when the wiki has no picture (or it fails). */
export function ItemImage({ item, class: cls }: { item: Item; class?: string }) {
  const [broken, setBroken] = useState(false);
  const src = imageUrl(item);
  if (!src || broken) {
    const [a, b] = [colorFill(item.colors[0]), colorFill(item.colors[1] ?? item.colors[0])];
    return (
      <span class={`fallback ${cls ?? ''}`} style={{ background: `linear-gradient(135deg, ${a} 0 50%, ${b} 50% 100%)` }}>
        <span>{item.name}</span>
      </span>
    );
  }
  return (
    <img
      class={cls}
      src={src}
      alt={item.name}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}

function StatusDot({ status }: { status?: Ownership }) {
  if (!status) return null;
  const I = status === 'owned' ? Icons.bag : Icons.wishlist;
  return (
    <span class={`status-dot ${status}`} title={status === 'owned' ? 'Owned' : 'Want to buy'}>
      <I />
    </span>
  );
}

export function HangerCard(props: {
  item: Item;
  worn: boolean;
  status?: Ownership;
  onClick: () => void;
  onInfo: () => void;
}) {
  const { item, worn, status } = props;
  const q = QUALITY_COLOR[item.quality ?? 'Gray'];
  return (
    <div class={`hanger ${worn ? 'worn' : ''}`} style={{ '--q': q }}>
      <button class="hanger-hit" onClick={props.onClick} aria-pressed={worn} title={item.name}>
        <span class="hanger-ring" />
        <span class="hanger-tag" />
        <ItemImage item={item} class="hanger-img" />
        {worn && (
          <span class="worn-check">
            <Icons.check />
          </span>
        )}
        <span class="hanger-name">{item.name}</span>
      </button>
      <StatusDot status={status} />
      <button class="mini-info" onClick={props.onInfo} aria-label={`Details: ${item.name}`}>
        <Icons.info />
      </button>
    </div>
  );
}

/** Rounded "blob" frame used for appearance options (hair, eyes, brows, skin). */
export function BlobCard(props: { item: Item; worn: boolean; onClick: () => void; onInfo: () => void; status?: Ownership }) {
  const { item, worn } = props;
  let inner;
  if (item.equip === 'brows' && !item.image) {
    inner = <BrowGlyph name={item.name} />;
  } else if (!item.image && (item.equip === 'hairstyle' || item.equip === 'eyes')) {
    const G = item.equip === 'hairstyle' ? Icons.hairstyle : Icons.eyes;
    inner = <G class="blob-img glyph" />;
  } else {
    inner = <ItemImage item={item} class="blob-img" />;
  }
  return (
    <div class={`blob ${worn ? 'worn' : ''}`}>
      <button class="blob-hit" onClick={props.onClick} aria-pressed={worn} title={item.name}>
        <span class="blob-frame" />
        {inner}
        {worn && (
          <span class="worn-check">
            <Icons.check />
          </span>
        )}
        <span class="blob-name">{item.name}</span>
      </button>
      <StatusDot status={props.status} />
      <button class="mini-info" onClick={props.onInfo} aria-label={`Details: ${item.name}`}>
        <Icons.info />
      </button>
    </div>
  );
}

function BrowGlyph({ name }: { name: string }) {
  const n = name.toLowerCase();
  let d = 'M10 34 Q40 14 70 32';
  let w = 7;
  if (n.includes('dot')) { d = 'M30 28a10 8 0 1 0 20 0a10 8 0 1 0 -20 0'; w = 0; }
  else if (n.includes('triangle')) { d = 'M16 36 L62 18 L54 36 Z'; w = 0; }
  else if (n.includes('droopy')) { d = 'M10 22 Q40 18 70 36'; }
  else if (n.includes('straight')) { d = 'M10 28 L70 26'; w = 8; }
  else if (n.includes('thick')) { d = 'M10 36 Q40 10 70 34'; w = 12; }
  else if (n.includes('thin')) { d = 'M8 34 Q40 12 72 32'; w = 4; }
  else if (n.includes('short')) { d = 'M20 34 Q40 18 60 34'; w = 8; }
  return (
    <svg class="blob-img brow-glyph" viewBox="0 0 80 50" aria-hidden="true">
      <path d={d} stroke="#5a3d2e" stroke-width={w} fill={w ? 'none' : '#5a3d2e'} stroke-linecap="round" />
    </svg>
  );
}

export function SetCard(props: { name: string; pieces: Item[]; complete: boolean; onClick: () => void; count: string }) {
  const preview = [...props.pieces]
    .filter((p) => imageUrl(p))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 3);
  const q = QUALITY_COLOR[props.pieces.find((p) => p.quality)?.quality ?? 'Gray'];
  return (
    <div class={`hanger set ${props.complete ? 'worn' : ''}`} style={{ '--q': q }}>
      <button class="hanger-hit" onClick={props.onClick} title={props.name}>
        <span class="hanger-ring" />
        <span class="hanger-tag" />
        <span class="set-stack">
          {preview.map((p, i) => (
            <img key={p.id} src={imageUrl(p)!} alt="" loading="lazy" class={`stack-${i}`} draggable={false} />
          ))}
        </span>
        {props.complete && (
          <span class="worn-check">
            <Icons.check />
          </span>
        )}
        <span class="hanger-name">
          {props.name}
          <small>{props.count}</small>
        </span>
      </button>
    </div>
  );
}

const ORDER = ['onepiece', 'top', 'bottom', 'headwear', 'footwear'];
function rank(it: Item) {
  const i = ORDER.indexOf(it.equip);
  return i === -1 ? 99 : i;
}
