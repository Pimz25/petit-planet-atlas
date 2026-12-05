import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { APPEARANCE_SLOTS, CATEGORIES, type Catalog, type EquipSlot, loadCatalog } from './lib/data';
import { t, type StringKey } from './lib/i18n';
import { analyse, decodeShare } from './lib/outfit';
import {
  activeFilterCount, catalog, category, focusMode, focused, openInfo, outfit, panel,
  query, resetOutfit, target, undoOutfit, undoReset, wishlist,
} from './state';
import { Doll3D } from './components/Doll3D';
import { Icon, Icons } from './components/icons';
import { ComparePanel, FilterPanel, InfoPanel, MenuPanel, SavePanel, StylePanel } from './components/Panels';
import { currentSub, SwatchPanel, Wardrobe } from './components/Wardrobe';

const loadFailed = signal(false);

export function App() {
  useEffect(() => {
    // Opening a share link (#o=...&t=...) loads that outfit, then cleans the URL.
    const applyHash = (c: Catalog) => {
      const shared = decodeShare(location.hash, c);
      if (!shared) return;
      outfit.value = shared.outfit;
      if (shared.target) target.value = shared.target;
      focused.value = null;
      history.replaceState(null, '', location.pathname + location.search);
    };
    const onHash = () => catalog.value && applyHash(catalog.value);
    window.addEventListener('hashchange', onHash);
    loadCatalog()
      .then((c) => {
        applyHash(c);
        catalog.value = c;
      })
      .catch((e) => {
        console.error(e);
        loadFailed.value = true;
      });
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const c = catalog.value;
  if (!c) {
    const failed = loadFailed.value;
    return (
      <div class="loading">
        <Icons.hanger />
        <p>{failed ? t('loadError') : t('loading')}</p>
      </div>
    );
  }
  return <DressUp catalog={c} />;
}

function DressUp({ catalog: c }: { catalog: Catalog }) {
  const cat = CATEGORIES.find((x) => x.id === category.value)!;
  const sub = currentSub();
  const q = query.value.trim();
  const crumb = q
    ? t('search').replace('…', '')
    : cat.subs.length > 1
      ? `${t(`cat.${cat.id}` as StringKey)}/${t(`sub.${sub.id}` as StringKey)}`
      : t(`cat.${cat.id}` as StringKey);

  // Item named top-right: the one just tried on, else what is worn in this tab.
  const slotOfTab = sub.match ? c.items.find((i) => sub.match!(i))?.equip : undefined;
  const nameId = focused.value ?? (slotOfTab ? outfit.value[slotOfTab] : undefined);
  const named = nameId ? c.byId.get(nameId) : undefined;
  const a = target.value ? analyse(outfit.value, c, target.value, wishlist.value) : null;

  return (
    <div class={`dress-up ${focusMode.value ? 'focus' : ''}`}>
      <div class="stars" aria-hidden="true" />

      <header class="crumb">
        <span class="crumb-logo">
          <Icons.hanger />
        </span>
        <div>
          <small>{t('dressUp')}</small>
          <h1>{crumb}</h1>
        </div>
      </header>

      <nav class="sidebar" aria-label="Categories">
        {CATEGORIES.map((x) => (
          <button
            key={x.id}
            class={`side-btn ${x.id === cat.id && !q ? 'active' : ''}`}
            onClick={() => {
              category.value = x.id;
              query.value = '';
            }}
            title={t(`cat.${x.id}` as StringKey)}
            aria-label={t(`cat.${x.id}` as StringKey)}
            aria-current={x.id === cat.id}
          >
            <Icon name={x.id} />
          </button>
        ))}
      </nav>

      <Wardrobe catalog={c} />

      <main class="stage">
        <Doll3D outfit={outfit.value} catalog={c} />
      </main>

      <div class="top-right">
        <button class="round-btn" onClick={() => (panel.value = 'menu')} aria-label={t('menu')}>
          <Icons.menu />
        </button>
        {named && (
          <button class="item-name" onClick={() => openInfo(named.id)}>
            <span>{named.name}</span>
            <i class="info-dot">
              <Icons.info />
            </i>
          </button>
        )}
        {a && a.score !== null && (
          <button class="score-chip" onClick={() => (panel.value = 'style')}>
            {target.value} · <b>{a.score}%</b>
          </button>
        )}
      </div>

      <SwatchPanel catalog={c} />

      <div class="bottom-left">
        <button class="round-btn" onClick={() => (panel.value = 'filter')} aria-label={t('filter')} title={t('filter')}>
          <Icons.filter />
          {activeFilterCount.value > 0 && <span class="badge">{activeFilterCount.value}</span>}
        </button>
        <button class="round-btn" onClick={() => (panel.value = 'compare')} aria-label={t('compare')} title={t('compare')}>
          <Icons.compare />
        </button>
        <button
          class="round-btn"
          onClick={resetOutfit}
          aria-label={t('resetOutfit')}
          title={t('resetOutfit')}
          disabled={!Object.keys(outfit.value).some((s) => !APPEARANCE_SLOTS.includes(s as EquipSlot))}
        >
          <Icons.reset />
        </button>
      </div>

      {undoOutfit.value && (
        <div class="undo-chip" role="status">
          {t('outfitReset')}
          <button onClick={undoReset}>{t('undo')}</button>
        </div>
      )}

      <div class="bottom-right">
        <button
          class="toggle-ui"
          onClick={() => (focusMode.value = !focusMode.value)}
          aria-pressed={focusMode.value}
          aria-label={t('focusView')}
          title={t('focusView')}
        >
          <Icons.eye />
        </button>
        <button class="pill big" onClick={() => (panel.value = 'style')}>
          <Icons.sparkle /> {t('styleCheck')}
        </button>
        <button class="pill big" onClick={() => (panel.value = 'save')}>
          <span class="pill-dot" /> {t('save')}
        </button>
      </div>

      {panel.value === 'filter' && <FilterPanel catalog={c} />}
      {panel.value === 'info' && <InfoPanel catalog={c} />}
      {panel.value === 'style' && <StylePanel catalog={c} />}
      {panel.value === 'save' && <SavePanel />}
      {panel.value === 'compare' && <ComparePanel catalog={c} />}
      {panel.value === 'menu' && <MenuPanel catalog={c} />}
    </div>
  );
}
