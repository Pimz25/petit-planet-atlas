// Overlay panels: filter, item info, style check, save/share, compare, menu.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { type Catalog, type Item, QUALITIES, QUALITY_COLOR, STYLES } from '../lib/data';
import { LANGS, lang, setLang, t, type StringKey } from '../lib/i18n';
import { analyse, encodeShare, type Outfit } from '../lib/outfit';
import {
  emptyFilters, filters, type Filters, focused, infoItem, outfit, panel, saved,
  setOwnership, target, tryOn, wishlist,
} from '../state';
import { colorFill, ItemImage } from './Cards';
import { DollSnapshot } from './Doll3D';
import { Icons } from './icons';

function Sheet(props: { title: string; children: ComponentChildren; class?: string; dark?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (panel.value = null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && (panel.value = null)}>
      <div class={`sheet ${props.dark ? 'dark' : ''} ${props.class ?? ''}`} role="dialog" aria-modal="true" aria-label={props.title}>
        <header class="sheet-head">
          <h2>{props.title}</h2>
          <button class="round-btn" onClick={() => (panel.value = null)} aria-label={t('close')}>
            <Icons.close />
          </button>
        </header>
        <div class="sheet-body">{props.children}</div>
      </div>
    </div>
  );
}

function Chip(props: { on: boolean; onClick: () => void; children: ComponentChildren; color?: string; title?: string }) {
  return (
    <button class={`chip ${props.on ? 'on' : ''}`} onClick={props.onClick} aria-pressed={props.on} title={props.title}>
      {props.color && <span class="chip-dot" style={{ background: props.color }} />}
      {props.children}
    </button>
  );
}

// ---- Filter -------------------------------------------------------------

export function FilterPanel({ catalog }: { catalog: Catalog }) {
  const f = filters.value;
  const opts = useMemo(() => {
    const colors = new Map<string, number>();
    const sources = new Map<string, number>();
    for (const it of catalog.items) {
      for (const c of it.colors) colors.set(c, (colors.get(c) ?? 0) + 1);
      if (it.source) sources.set(it.source, (sources.get(it.source) ?? 0) + 1);
    }
    const byCount = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    return { colors: byCount(colors), sources: byCount(sources), sets: [...catalog.sets.keys()].sort() };
  }, [catalog]);

  const toggle = (key: keyof Filters, v: string) => {
    const cur = f[key] as string[];
    filters.value = { ...f, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
  };

  return (
    <Sheet title={t('f.title')} class="filter-sheet">
      <fieldset>
        <legend>{t('f.style')}</legend>
        {[...STYLES, 'Unknown'].map((s) => (
          <Chip key={s} on={f.styles.includes(s)} onClick={() => toggle('styles', s)}>
            {s === 'Unknown' ? t('f.unknown') : s}
          </Chip>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('f.color')}</legend>
        {opts.colors.map((c) => (
          <Chip key={c} on={f.colors.includes(c)} onClick={() => toggle('colors', c)} color={colorFill(c)}>
            {c}
          </Chip>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('f.quality')}</legend>
        {QUALITIES.map((q) => (
          <Chip key={q} on={f.qualities.includes(q)} onClick={() => toggle('qualities', q)} color={QUALITY_COLOR[q]}>
            {q}
          </Chip>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('f.status')}</legend>
        {(['want', 'owned', 'none'] as const).map((s) => (
          <Chip key={s} on={f.status.includes(s)} onClick={() => toggle('status', s)}>
            {t(`f.status.${s}` as StringKey)}
          </Chip>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('f.source')}</legend>
        {opts.sources.map((s) => (
          <Chip key={s} on={f.sources.includes(s)} onClick={() => toggle('sources', s)}>
            {s}
          </Chip>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('f.set')}</legend>
        <select
          multiple
          size={6}
          onChange={(e) =>
            (filters.value = { ...f, sets: [...(e.target as HTMLSelectElement).selectedOptions].map((o) => o.value) })
          }
        >
          {opts.sets.map((s) => (
            <option key={s} value={s} selected={f.sets.includes(s)}>
              {s}
            </option>
          ))}
        </select>
      </fieldset>
      <footer class="sheet-foot">
        <button class="pill ghost" onClick={() => (filters.value = emptyFilters())}>
          {t('f.reset')}
        </button>
        <button class="pill" onClick={() => (panel.value = null)}>
          {t('f.done')}
        </button>
      </footer>
    </Sheet>
  );
}

// ---- Item info ----------------------------------------------------------

export function InfoPanel({ catalog }: { catalog: Catalog }) {
  const it = infoItem.value ? catalog.byId.get(infoItem.value) : undefined;
  if (!it) return null;
  const status = wishlist.value[it.id];
  const worn = outfit.value[it.equip] === it.id;
  const others = it.set ? (catalog.sets.get(it.set) ?? []).filter((p) => p.id !== it.id) : [];
  const row = (k: StringKey, v: ComponentChildren) => (
    <div class="info-row">
      <dt>{t(k)}</dt>
      <dd>{v}</dd>
    </div>
  );
  const pending = <span class="muted">{t('i.pending')}</span>;
  return (
    <Sheet title={it.name} class="info-sheet">
      <div class="info-top">
        <div class="info-img" style={{ '--q': QUALITY_COLOR[it.quality ?? 'Gray'] }}>
          <ItemImage item={it} />
        </div>
        <dl>
          {row('i.slot', it.slot)}
          {row('i.quality', it.quality ? <span class="q-tag" style={{ '--q': QUALITY_COLOR[it.quality] }}>{it.quality}</span> : pending)}
          {row('i.style', it.styles.length ? it.styles.join(', ') : pending)}
          {row('i.set', it.set ?? pending)}
          {row('i.colors', it.colors.length ? (
            <span class="color-list">
              {it.colors.map((c) => (
                <span key={c}><i style={{ background: colorFill(c) }} />{c}</span>
              ))}
            </span>
          ) : pending)}
          {row('i.source', it.source ?? pending)}
          {row('i.price', it.price ?? <span class="muted">{t('i.noPrice')}</span>)}
        </dl>
      </div>
      <div class="info-actions">
        <button class={`pill ${worn ? 'ghost' : ''}`} onClick={() => tryOn(it)}>
          {worn ? t('i.takeOff') : t('i.wear')}
        </button>
        <button class={`toggle ${status === 'want' ? 'on' : ''}`} onClick={() => setOwnership(it.id, status === 'want' ? null : 'want')}>
          <Icons.wishlist /> {t('i.want')}
        </button>
        <button class={`toggle ${status === 'owned' ? 'on' : ''}`} onClick={() => setOwnership(it.id, status === 'owned' ? null : 'owned')}>
          <Icons.bag /> {t('i.owned')}
        </button>
      </div>
      {others.length > 0 && (
        <>
          <h3 class="sub-head">{t('i.setPieces')}</h3>
          <div class="mini-row">
            {others.map((p) => (
              <button key={p.id} class="mini-item" title={p.name} onClick={() => (infoItem.value = p.id)}>
                <ItemImage item={p} />
              </button>
            ))}
          </div>
        </>
      )}
      <p class="wiki-link">
        <a href={catalog.source} target="_blank" rel="noopener">
          {t('i.wiki')} ↗
        </a>
      </p>
    </Sheet>
  );
}

// ---- Style check --------------------------------------------------------

export function ScoreRing({ score, size = 96 }: { score: number | null; size?: number }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const pct = score ?? 0;
  const tone = score === null ? '#8c847a' : score >= 75 ? '#7cc47a' : score >= 50 ? '#f4c443' : '#ef8a5b';
  return (
    <svg class="score-ring" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={score === null ? '–' : `${score}%`}>
      <circle cx="50" cy="50" r={r} stroke="rgba(255,255,255,.15)" stroke-width="10" fill="none" />
      <circle
        cx="50" cy="50" r={r} stroke={tone} stroke-width="10" fill="none" stroke-linecap="round"
        stroke-dasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 50 50)"
      />
      <text x="50" y="57" text-anchor="middle" font-size={score === 100 ? 20 : 23} font-weight="800" fill="currentColor">
        {score === null ? '–' : `${score}%`}
      </text>
    </svg>
  );
}

export function StylePanel({ catalog }: { catalog: Catalog }) {
  const a = analyse(outfit.value, catalog, target.value, wishlist.value);
  const total = a.styleCounts.reduce((s, [, n]) => s + n, 0);
  const colorTotal = a.colors.reduce((s, [, n]) => s + n, 0);
  const groups: [string, Item[]][] = [
    ['off', a.clothing.filter((i) => a.verdicts.get(i.id) === 'off')],
    ['match', a.clothing.filter((i) => a.verdicts.get(i.id) === 'match')],
    ['unknown', a.clothing.filter((i) => a.verdicts.get(i.id) === 'unknown')],
  ];
  return (
    <Sheet title={t('s.title')} dark class="style-sheet">
      <h3 class="sub-head">{t('s.target')}</h3>
      <div class="chips">
        {STYLES.map((s) => (
          <Chip key={s} on={target.value === s} onClick={() => (target.value = target.value === s ? null : s)}>
            {s}
          </Chip>
        ))}
      </div>

      {!a.clothing.length ? (
        <p class="hint">{t('s.empty')}</p>
      ) : (
        <>
          <div class="score-box">
            <ScoreRing score={target.value ? a.score : null} />
            <div>
              <strong>{t('s.score')}</strong>
              <p>
                {!target.value ? t('s.pickTarget') : a.score === null ? t('s.noScore') : groups[0][1].length ? t('s.offHint') : '✨'}
              </p>
              {a.leading && <p class="muted">{t('s.reads', { style: a.leading })}</p>}
            </div>
          </div>

          <h3 class="sub-head">{t('s.items')}</h3>
          <ul class="verdicts">
            {groups.flatMap(([v, list]) =>
              list.map((it) => (
                <li key={it.id} class={`v-${target.value ? v : 'unknown'}`}>
                  <button class="v-item" onClick={() => {
                    infoItem.value = it.id;
                    panel.value = 'info';
                  }}>
                    <ItemImage item={it} class="v-img" />
                    <span>
                      <b>{it.name}</b>
                      <small>{it.styles.join(', ') || t('s.unknown')}</small>
                    </span>
                  </button>
                  {target.value && <em>{t(`s.${v}` as StringKey)}</em>}
                </li>
              )),
            )}
          </ul>

          {total > 0 && (
            <>
              <h3 class="sub-head">{t('s.styles')}</h3>
              <div class="bars">
                {a.styleCounts.map(([s, n]) => (
                  <div class={`bar ${s === target.value ? 'target' : ''}`} key={s}>
                    <span>{s}</span>
                    <i style={{ width: `${(n / a.styleCounts[0][1]) * 100}%` }} />
                    <b>{n}</b>
                  </div>
                ))}
              </div>
            </>
          )}

          {colorTotal > 0 && (
            <>
              <h3 class="sub-head">{t('s.palette')}</h3>
              <div class="palette" role="img" aria-label={a.colors.map(([c]) => c).join(', ')}>
                {a.colors.map(([c, n]) => (
                  <span key={c} style={{ flex: n, background: colorFill(c) }} title={`${c} × ${n}`} />
                ))}
              </div>
              <p class="palette-legend">{a.colors.map(([c, n]) => `${c} ${n}`).join(' · ')}</p>
            </>
          )}

          {a.sets.length > 0 && (
            <>
              <h3 class="sub-head">{t('s.sets')}</h3>
              <ul class="sets">
                {a.sets.map((s) => (
                  <li key={s.name}>
                    <b>{s.name}</b> — {t('s.setOf', { a: s.worn.length, b: s.worn.length + s.missing.length })}
                    {s.missing.length ? (
                      <div class="mini-row">
                        {s.missing.map((p) => (
                          <button key={p.id} class="mini-item" title={p.name} onClick={() => tryOn(p)}>
                            <ItemImage item={p} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span class="good"> {t('s.complete')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 class="sub-head">{t('s.buy')}</h3>
          <p>{a.toBuy.length ? t('s.buyCount', { n: a.toBuy.length }) : t('s.allOwned')}</p>
        </>
      )}
    </Sheet>
  );
}

// ---- Save & share -------------------------------------------------------

export function shareUrl(o: Outfit, tgt: string | null) {
  return `${location.origin}${location.pathname}#${encodeShare(o, tgt)}`;
}

export function SavePanel() {
  const empty = Object.keys(outfit.value).length === 0;
  const [name, setName] = useState('');
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = shareUrl(outfit.value, target.value);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      (document.getElementById('share-url') as HTMLInputElement | null)?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <Sheet title={t('v.title')} class="save-sheet">
      {empty ? (
        <p class="hint">{t('v.emptyOutfit')}</p>
      ) : (
        <>
          <label class="field">
            <span>{t('v.name')}</span>
            <input value={name} placeholder={t('v.placeholder')} maxLength={40} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </label>
          <button
            class="pill"
            disabled={done}
            onClick={() => {
              saved.value = [
                { id: crypto.randomUUID?.() ?? String(Date.now()), name: name.trim() || t('v.untitled'), outfit: outfit.value, target: target.value, created: Date.now() },
                ...saved.value,
              ];
              setDone(true);
            }}
          >
            {done ? t('v.saved') : t('v.save')}
          </button>
          <h3 class="sub-head">{t('v.share')}</h3>
          <div class="share-row">
            <input id="share-url" readOnly value={url} onFocus={(e) => (e.target as HTMLInputElement).select()} />
            <button class="pill" onClick={copy}>
              <Icons.link /> {copied ? t('v.copied') : t('v.copy')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ---- Compare ------------------------------------------------------------

export function ComparePanel({ catalog }: { catalog: Catalog }) {
  const options = [{ id: 'current', name: t('c.current'), outfit: outfit.value }, ...saved.value];
  const [left, setLeft] = useState('current');
  const [right, setRight] = useState(saved.value[0]?.id ?? 'current');
  const pick = (id: string) => options.find((o) => o.id === id) ?? options[0];
  const col = (id: string, set: (v: string) => void) => {
    const o = pick(id);
    const a = analyse(o.outfit, catalog, target.value, wishlist.value);
    return (
      <div class="compare-col">
        <select value={id} onChange={(e) => set((e.target as HTMLSelectElement).value)}>
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <DollSnapshot outfit={o.outfit} catalog={catalog} class="doll compare-doll" />
        {target.value ? (
          <div class="compare-score">
            <ScoreRing score={a.score} size={64} />
            <span>{t('c.score', { style: target.value })}</span>
          </div>
        ) : null}
        <div class="palette small">
          {a.colors.map(([c, n]) => (
            <span key={c} style={{ flex: n, background: colorFill(c) }} title={c} />
          ))}
        </div>
        <p>
          {t('c.pieces', { n: a.clothing.length })} · {t('c.toBuy', { n: a.toBuy.length })}
        </p>
        {a.leading && <p class="muted">{t('s.reads', { style: a.leading })}</p>}
        {id !== 'current' && (
          <button
            class="pill small"
            onClick={() => {
              outfit.value = o.outfit;
              focused.value = null;
              panel.value = null;
            }}
          >
            {t('v.wear')}
          </button>
        )}
      </div>
    );
  };
  return (
    <Sheet title={t('c.title')} class="compare-sheet">
      {!target.value && <p class="hint">{t('c.noTarget')}</p>}
      {saved.value.length === 0 && <p class="hint">{t('c.needSaved')}</p>}
      <div class="compare-cols">
        {col(left, setLeft)}
        {col(right, setRight)}
      </div>
    </Sheet>
  );
}

// ---- Menu ---------------------------------------------------------------

export function MenuPanel({ catalog }: { catalog: Catalog }) {
  const date = new Date(catalog.scrapedAt).toLocaleDateString(lang.value, { year: 'numeric', month: 'short', day: 'numeric' });
  return (
    <Sheet title={t('m.title')} class="menu-sheet">
      <label class="field">
        <span>{t('m.language')}</span>
        <select value={lang.value} onChange={(e) => setLang((e.target as HTMLSelectElement).value)}>
          {LANGS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <p>
        {t('m.data', { source: 'petitplanetwiki.net', date, n: catalog.items.length })}{' '}
        <a href={catalog.source} target="_blank" rel="noopener">↗</a>
      </p>
      <p class="muted">{t('m.fanmade')}</p>
      <button
        class="pill ghost"
        onClick={() => {
          outfit.value = {};
          focused.value = null;
          panel.value = null;
        }}
      >
        {t('m.reset')}
      </button>
    </Sheet>
  );
}

