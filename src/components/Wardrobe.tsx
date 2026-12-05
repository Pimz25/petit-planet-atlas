// Left side: sub-tabs, search and the item grid for the active category.
import { useMemo } from 'preact/hooks';
import { CATEGORIES, type Catalog, type Item, type SubTab } from '../lib/data';
import { t, type StringKey } from '../lib/i18n';
import { wearSet } from '../lib/outfit';
import {
  activeFilterCount, category, emptyFilters, filters, type Filters, focused, openInfo,
  outfit, query, saved, subTab, target, tryOn, wishlist,
} from '../state';
import { BlobCard, HangerCard, SetCard } from './Cards';
import { DollSnapshot } from './Doll3D';
import { Icon, Icons } from './icons';

const SUB_ICON: Record<string, string> = {
  onepiece: 'onepieces', costume: 'sparkle', sets: 'sets', mine: 'mine', want: 'want', owned: 'owned',
};

export function currentSub(): SubTab {
  const cat = CATEGORIES.find((c) => c.id === category.value)!;
  const id = subTab.value[cat.id];
  return cat.subs.find((s) => s.id === id) ?? cat.subs[0];
}

export function passesFilters(it: Item, f: Filters, status: Record<string, string>): boolean {
  if (f.styles.length && !f.styles.some((s) => (s === 'Unknown' ? !it.styles.length : it.styles.includes(s)))) return false;
  if (f.colors.length && !f.colors.some((c) => it.colors.includes(c))) return false;
  if (f.qualities.length && !f.qualities.includes(it.quality ?? 'Unknown')) return false;
  if (f.sources.length && !f.sources.includes(it.source ?? 'Unknown')) return false;
  if (f.sets.length && !f.sets.includes(it.set ?? 'Unknown')) return false;
  if (f.status.length && !f.status.includes((status[it.id] as 'want' | 'owned') ?? 'none')) return false;
  return true;
}

function matchesQuery(it: Item, q: string) {
  const hay = `${it.name} ${it.set ?? ''} ${it.source ?? ''} ${it.styles.join(' ')} ${it.colors.join(' ')}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function Wardrobe({ catalog }: { catalog: Catalog }) {
  const cat = CATEGORIES.find((c) => c.id === category.value)!;
  const sub = currentSub();
  const q = query.value.trim().toLowerCase();
  const f = filters.value;
  const wl = wishlist.value;
  const worn = new Set(Object.values(outfit.value));

  const items = useMemo(() => {
    let list: Item[];
    if (q) list = catalog.items.filter((it) => matchesQuery(it, q));
    else if (sub.id === 'want' || sub.id === 'owned') list = catalog.items.filter((it) => wl[it.id] === sub.id);
    else if (sub.match) list = catalog.items.filter(sub.match);
    else list = [];
    return list.filter((it) => passesFilters(it, f, wl));
  }, [catalog, q, sub.id, f, wl]);

  const setList = useMemo(() => {
    if (q || sub.id !== 'sets') return [];
    return [...catalog.sets.entries()]
      .filter(([, pieces]) => pieces.some((p) => passesFilters(p, f, wl)))
      .sort((a, b) => a[0].localeCompare(b[0]));
  }, [catalog, q, sub.id, f, wl]);

  const showSubs = cat.subs.length > 1 && !q;
  const isAppearance = !q && cat.id === 'appearance';

  let body;
  if (!q && sub.id === 'sets') {
    body = setList.length ? (
      <div class="grid">
        {setList.map(([name, pieces]) => {
          const wearable = pieces.filter((p) => !['haircolor', 'eyecolor', 'skin'].includes(p.equip));
          const complete = wearable.length > 0 && wearable.every((p) => worn.has(p.id));
          return (
            <SetCard
              key={name}
              name={name}
              pieces={pieces}
              complete={complete}
              count={t('set.pieces', { n: pieces.length })}
              onClick={() => {
                outfit.value = wearSet(outfit.value, pieces);
                focused.value = null;
              }}
            />
          );
        })}
      </div>
    ) : (
      <Empty text={t('noMatches')} />
    );
  } else if (!q && sub.id === 'mine') {
    body = saved.value.length ? (
      <div class="grid saved-grid">
        {saved.value.map((s) => (
          <div class="saved-card" key={s.id}>
            <button
              class="saved-hit"
              onClick={() => {
                outfit.value = s.outfit;
                if (s.target) target.value = s.target;
                focused.value = null;
              }}
              title={t('v.wear')}
            >
              <DollSnapshot outfit={s.outfit} catalog={catalog} class="doll mini" />
              <span class="saved-name">{s.name}</span>
            </button>
            <button
              class="saved-del"
              aria-label={t('v.delete')}
              onClick={() => (saved.value = saved.value.filter((x) => x.id !== s.id))}
            >
              <Icons.close />
            </button>
          </div>
        ))}
      </div>
    ) : (
      <Empty text={t('empty.mine')} />
    );
  } else if (items.length) {
    body = (
      <div class={`grid ${isAppearance ? 'blob-grid' : ''}`}>
        {items.map((it) =>
          ['hairstyle', 'eyes', 'brows', 'skin', 'haircolor', 'eyecolor'].includes(it.equip) ? (
            <BlobCard key={it.id} item={it} worn={worn.has(it.id)} status={wl[it.id]} onClick={() => tryOn(it)} onInfo={() => openInfo(it.id)} />
          ) : (
            <HangerCard key={it.id} item={it} worn={worn.has(it.id)} status={wl[it.id]} onClick={() => tryOn(it)} onInfo={() => openInfo(it.id)} />
          ),
        )}
      </div>
    );
  } else {
    const emptyKey: StringKey =
      activeFilterCount.value ? 'noMatches' : sub.id === 'want' ? 'empty.want' : sub.id === 'owned' ? 'empty.owned' : 'noItems';
    body = <Empty text={t(emptyKey)} clear={activeFilterCount.value > 0} />;
  }

  return (
    <section class="wardrobe" aria-label="Items">
      {showSubs && (
        <div class="subtabs" role="tablist">
          {cat.subs.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={s.id === sub.id}
              class={`subtab ${s.id === sub.id ? 'active' : ''}`}
              title={t(`sub.${s.id}` as StringKey)}
              onClick={() => (subTab.value = { ...subTab.value, [cat.id]: s.id })}
            >
              <Icon name={SUB_ICON[s.id] ?? s.id} />
            </button>
          ))}
        </div>
      )}
      <label class="search">
        <Icons.search />
        <input
          type="search"
          placeholder={t('search')}
          value={query.value}
          onInput={(e) => (query.value = (e.target as HTMLInputElement).value)}
        />
      </label>
      {q && <p class="result-count">{t('searchResults', { n: items.length, q: query.value.trim() })}</p>}
      <div class="grid-scroll">{body}</div>
    </section>
  );
}

function Empty({ text, clear }: { text: string; clear?: boolean }) {
  return (
    <div class="empty">
      <Icons.hanger />
      <p>{text}</p>
      {clear && (
        <button class="pill small" onClick={() => (filters.value = emptyFilters())}>
          {t('clearFilters')}
        </button>
      )}
    </div>
  );
}

/** Dark colour panel shown for Hairstyle / Eyes, like the in-game picker. */
export function SwatchPanel({ catalog }: { catalog: Catalog }) {
  const sub = currentSub();
  if (!sub.swatch || query.value.trim()) return null;
  const slot = sub.swatch;
  const options = catalog.items.filter((i) => i.equip === slot);
  const current = outfit.value[slot];
  const clear = () => {
    const next = { ...outfit.value };
    delete next[slot];
    outfit.value = next;
  };
  return (
    <aside class="swatch-panel" aria-label={t(`swatch.${slot}` as StringKey)}>
      <h3>{t(`swatch.${slot}` as StringKey)}</h3>
      <div class="swatches">
        <button class={`swatch default ${!current ? 'worn' : ''}`} onClick={clear} title={t('swatch.default')}>
          <span />
          {!current && <i class="worn-check"><Icons.check /></i>}
        </button>
        {options.map((o) => (
          <button
            key={o.id}
            class={`swatch ${current === o.id ? 'worn' : ''}`}
            style={{ '--c': o.swatch ?? '#ccc' }}
            title={o.name}
            onClick={() => tryOn(o)}
            onContextMenu={(e) => {
              e.preventDefault();
              openInfo(o.id);
            }}
          >
            <span />
            {current === o.id && <i class="worn-check"><Icons.check /></i>}
          </button>
        ))}
      </div>
      <p class="swatch-name">{options.find((o) => o.id === current)?.name ?? t('swatch.default')}</p>
    </aside>
  );
}
