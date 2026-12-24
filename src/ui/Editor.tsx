// Editor dei Babbi: aspetto, nome e potere a regole "quando / se / cosa / a chi".
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  CATEGORIES,
  CONDITIONS,
  EFFECTS,
  LOOK_OPTIONS,
  MAX_RULES,
  NAME_MAX,
  POWER_MAX,
  TARGETS,
  TEXT_MAX,
  TRIGGERS,
  allowedConditions,
  allowedEffects,
  allowedEffects2,
  allowedLinks,
  allowedTargets,
  allowedTargets2,
  limitAllowed,
  linkRequired,
  amountSpec,
  ruleWarning,
  scaleAllowed,
  SCALES,
  STAKES,
  describeRule,
  describeRules,
  normalizeRule,
  optionalMode,
  triggerInfo,
  validateCustomBabbo,
  withAutoText,
} from '../engine';
import type { BabboLook, CustomBabboDef, CustomEffect, CustomRule, CustomTarget, NumberSpec } from '../engine';
import { LOOK_PALETTES, blankBabbo, exportLibrary, newBabboId, parseImport, randomLook } from '../persistence/library';
import { BabboCard } from './common';
import { BabboFace } from './Sprite';

const HAT_LABELS: Record<BabboLook['hat'], string> = {
  none: 'Nessuno',
  cap: 'Berretto',
  santa: 'Cappello rosso a punta',
  chef: 'Da cuoco',
  helmet: 'Casco da bici',
  hardhat: 'Elmetto da cantiere',
  beanie: 'Cuffia di lana',
  conductor: 'Da capostazione',
  headphones: 'Cuffie',
  visor: 'Visiera',
  band: 'Fascia',
  hood: 'Cappuccio',
  bucket: 'Da pescatore',
  beret: 'Basco',
  top: 'Cilindro',
};
const BEARD_LABELS: Record<BabboLook['beard'], string> = {
  none: 'Nessuna',
  full: 'Barba piena',
  mustache: 'Baffi',
  goatee: 'Pizzetto',
  stubble: 'Barba di tre giorni',
  walrus: 'Baffoni',
};
const GLASSES_LABELS: Record<BabboLook['glasses'], string> = {
  none: 'Nessuno',
  round: 'Tondi',
  sun: 'Da sole',
  square: 'Squadrati',
};
const CATEGORY_HINTS: Record<string, string> = {
  velocità: 'corre più forte',
  dadi: 'gioca con il dado',
  controllo: 'disturba gli altri',
  reazioni: 'reagisce a ciò che succede',
  punti: 'fa punti extra',
  turno: 'cambia il suo turno',
  copia: 'imita gli altri',
};

type View = { kind: 'list' } | { kind: 'edit'; draft: CustomBabboDef; isNew: boolean } | { kind: 'share' };

export function Editor({
  library,
  onChange,
  onBack,
}: {
  library: CustomBabboDef[];
  onChange: (list: CustomBabboDef[]) => void;
  onBack: () => void;
}) {
  const [view, setView] = useState<View>({ kind: 'list' });
  const [notice, setNotice] = useState('');
  const ids = library.map((b) => b.id);

  const save = (def: CustomBabboDef) => {
    const exists = library.some((b) => b.id === def.id);
    const name = def.name.trim();
    const clean = { ...def, id: exists ? def.id : newBabboId(name, ids), name, power: def.power.trim(), text: def.text.trim() };
    onChange(exists ? library.map((b) => (b.id === def.id ? clean : b)) : [...library, clean]);
    setNotice(`«${clean.name}» salvato.`);
    setView({ kind: 'list' });
  };
  const remove = (id: string) => {
    const b = library.find((x) => x.id === id);
    onChange(library.filter((x) => x.id !== id));
    setNotice(b ? `«${b.name}» eliminato.` : '');
    setView({ kind: 'list' });
  };

  if (view.kind === 'edit') {
    return (
      <EditForm
        key={view.draft.id}
        initial={view.draft}
        isNew={view.isNew}
        onSave={save}
        onDelete={view.isNew ? undefined : () => remove(view.draft.id)}
        onDuplicate={(d) => {
          const copy: CustomBabboDef = { ...structuredClone(d), id: newBabboId(d.name, ids), name: `${d.name} bis`.slice(0, NAME_MAX) };
          setNotice('');
          setView({ kind: 'edit', draft: copy, isNew: true });
        }}
        onCancel={() => setView({ kind: 'list' })}
      />
    );
  }
  if (view.kind === 'share') {
    return (
      <SharePanel
        library={library}
        onImport={(list) => {
          onChange([...library, ...list]);
        }}
        onBack={() => setView({ kind: 'list' })}
      />
    );
  }

  return (
    <main className="band editor">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← Menu
          </button>
          <h1>I miei Babbi</h1>
        </div>
        <div className="row-actions editor-actions">
          <button
            type="button"
            className="primary big"
            onClick={() => {
              setNotice('');
              setView({ kind: 'edit', draft: blankBabbo(ids), isNew: true });
            }}
          >
            Crea un Babbo
          </button>
          <button
            type="button"
            className="big"
            onClick={() => {
              setNotice('');
              setView({ kind: 'share' });
            }}
          >
            Importa o esporta
          </button>
        </div>
        {notice ? (
          <p className="toast editor-toast" role="status">
            {notice}
          </p>
        ) : null}
        {library.length === 0 ? (
          <section className="panel editor-empty">
            <h2>Inventa il tuo Babbo</h2>
            <p>
              Scegli faccia, cappello e baffi, dagli un nome e costruisci il suo potere con regole semplici: <i>quando</i> succede qualcosa,{' '}
              <i>se</i> vale una condizione, <i>cosa</i> accade e <i>a chi</i>. La descrizione si scrive da sola.
            </p>
            <p className="hint">
              I Babbi creati restano in questo browser. Li trovi nel catalogo e puoi metterli in gioco dalla schermata «Nuova partita». Per
              passarli a un amico usa «Importa o esporta».
            </p>
          </section>
        ) : (
          <>
            <p className="hint on-grass">Tocca un Babbo per modificarlo.</p>
            <div className="cards">
              {library.map((b) => (
                <BabboCard
                  key={b.id}
                  babboId={b.id}
                  def={withAutoText(b)}
                  onClick={() => {
                    setNotice('');
                    setView({ kind: 'edit', draft: structuredClone(b), isNew: false });
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

// ---------- Modulo di modifica ----------

function EditForm({
  initial,
  isNew,
  onSave,
  onDelete,
  onDuplicate,
  onCancel,
}: {
  initial: CustomBabboDef;
  isNew: boolean;
  onSave: (def: CustomBabboDef) => void;
  onDelete?: () => void;
  onDuplicate: (def: CustomBabboDef) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<CustomBabboDef>(initial);
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  const errors = validateCustomBabbo({ ...draft, name: draft.name.trim(), power: draft.power.trim() }).map((e) => e.replace(/^«[^»]*»: |^Un Babbo: /, ''));
  const preview = withAutoText(draft);
  const auto = describeRules(draft.rules);

  const set = (patch: Partial<CustomBabboDef>) => setDraft((d) => ({ ...d, ...patch }));
  const setLook = (patch: Partial<BabboLook>) => setDraft((d) => ({ ...d, look: { ...d.look, ...patch } }));
  const setRule = (i: number, patch: Partial<CustomRule>) =>
    setDraft((d) => ({ ...d, rules: d.rules.map((r, k) => (k === i ? normalizeRule({ ...r, ...patch }) : r)) }));

  const leave = () => {
    if (changed) setConfirm('leave');
    else onCancel();
  };

  return (
    <main className="band editor">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={leave}>
            ← I miei Babbi
          </button>
          <h1>{isNew ? 'Nuovo Babbo' : 'Modifica Babbo'}</h1>
        </div>
        {confirm === 'leave' ? (
          <div className="confirm-bar" role="alertdialog" aria-label="Modifiche non salvate">
            <span>Hai modifiche non salvate. Uscire lo stesso?</span>
            <button type="button" onClick={onCancel}>
              Esci senza salvare
            </button>
            <button type="button" className="primary" onClick={() => setConfirm(null)}>
              Resta
            </button>
          </div>
        ) : null}
        <div className="editor-grid">
          <aside className="editor-preview">
            <div className="panel preview-panel">
              <div className="preview-face">
                <BabboFace look={draft.look} name={draft.name} size={132} />
              </div>
              <BabboCard babboId={draft.id} def={preview} />
              <p className="hint">Così appare nel catalogo e durante il draft.</p>
            </div>
          </aside>
          <div className="editor-form">
            <section className="panel">
              <h2>Identità</h2>
              <label className="field" htmlFor="ed-name">
                <span className="label">Nome</span>
                <input id="ed-name" value={draft.name} maxLength={NAME_MAX} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label className="field" htmlFor="ed-power">
                <span className="label">Nome del potere</span>
                <input id="ed-power" value={draft.power} maxLength={POWER_MAX} onChange={(e) => set({ power: e.target.value })} />
              </label>
              <div className="two-col">
                <label className="field" htmlFor="ed-cat">
                  <span className="label">Tipo</span>
                  <select id="ed-cat" value={draft.category} onChange={(e) => set({ category: e.target.value as CustomBabboDef['category'] })}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c} – {CATEGORY_HINTS[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="ed-rating">
                  <span className="label">
                    Forza per le CPU: <output>{draft.rating}</output>/10
                  </span>
                  <input
                    id="ed-rating"
                    type="range"
                    min={1}
                    max={10}
                    value={draft.rating}
                    onChange={(e) => set({ rating: Number(e.target.value) })}
                  />
                </label>
              </div>
            </section>

            <section className="panel">
              <div className="row-between">
                <h2>Aspetto</h2>
                <button type="button" onClick={() => set({ look: randomLook() })}>
                  Aspetto a caso
                </button>
              </div>
              <ColorRow label="Pelle" id="ed-skin" value={draft.look.skin} colors={LOOK_PALETTES.skins} onPick={(c) => setLook({ skin: c })} />
              <ColorRow label="Capelli e baffi" id="ed-hair" value={draft.look.hair} colors={LOOK_PALETTES.hairs} onPick={(c) => setLook({ hair: c })} />
              <ColorRow label="Maglia" id="ed-shirt" value={draft.look.shirt} colors={LOOK_PALETTES.shirts} onPick={(c) => setLook({ shirt: c })} />
              <div className="three-col">
                <label className="field" htmlFor="ed-hat">
                  <span className="label">Cappello</span>
                  <select id="ed-hat" value={draft.look.hat} onChange={(e) => setLook({ hat: e.target.value as BabboLook['hat'] })}>
                    {LOOK_OPTIONS.hats.map((h) => (
                      <option key={h} value={h}>
                        {HAT_LABELS[h]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="ed-beard">
                  <span className="label">Barba</span>
                  <select id="ed-beard" value={draft.look.beard} onChange={(e) => setLook({ beard: e.target.value as BabboLook['beard'] })}>
                    {LOOK_OPTIONS.beards.map((b) => (
                      <option key={b} value={b}>
                        {BEARD_LABELS[b]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="ed-glasses">
                  <span className="label">Occhiali</span>
                  <select
                    id="ed-glasses"
                    value={draft.look.glasses}
                    onChange={(e) => setLook({ glasses: e.target.value as BabboLook['glasses'] })}
                  >
                    {LOOK_OPTIONS.glasses.map((g) => (
                      <option key={g} value={g}>
                        {GLASSES_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {draft.look.hat !== 'none' && draft.look.hat !== 'chef' ? (
                <ColorRow
                  label="Colore del cappello"
                  id="ed-hatc"
                  value={draft.look.hatColor ?? draft.look.shirt}
                  colors={LOOK_PALETTES.shirts}
                  onPick={(c) => setLook({ hatColor: c })}
                />
              ) : null}
              <label className="check">
                <input type="checkbox" id="ed-bald" checked={draft.look.bald === true} onChange={(e) => setLook({ bald: e.target.checked || undefined })} />
                Pelato
              </label>
            </section>

            <section className="panel">
              <h2>Potere</h2>
              <p className="hint">
                Fino a {MAX_RULES} regole. Ogni scelta mostra solo le combinazioni che funzionano in gara; la frase sotto ogni regola dice cosa farà
                davvero.
              </p>
              <ol className="rule-list">
                {draft.rules.map((r, i) => (
                  <RuleCard
                    key={i}
                    index={i}
                    rule={r}
                    onChange={(patch) => setRule(i, patch)}
                    onRemove={draft.rules.length > 1 ? () => set({ rules: draft.rules.filter((_, k) => k !== i) }) : undefined}
                  />
                ))}
              </ol>
              {draft.rules.length < MAX_RULES ? (
                <button
                  type="button"
                  onClick={() => set({ rules: [...draft.rules, normalizeRule({ when: 'stops', cond: 'sharesCell', effect: 'points', amount: 1, limit: 'perRound' })] })}
                >
                  + Aggiungi una regola
                </button>
              ) : null}
            </section>

            <section className="panel">
              <h2>Descrizione</h2>
              <p className="auto-text">
                <span className="label">Testo automatico</span>
                {auto}
              </p>
              <label className="field" htmlFor="ed-text">
                <span className="label">Testo tuo (facoltativo, sostituisce quello automatico sulle carte)</span>
                <textarea
                  id="ed-text"
                  rows={3}
                  maxLength={TEXT_MAX}
                  value={draft.text}
                  placeholder="Lascia vuoto per usare il testo automatico"
                  onChange={(e) => set({ text: e.target.value })}
                />
              </label>
              {draft.text.trim() ? (
                <button type="button" onClick={() => set({ text: '' })}>
                  Torna al testo automatico
                </button>
              ) : null}
            </section>

            <div className="panel editor-save">
              {errors.length > 0 ? (
                <ul className="errors" role="alert">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              ) : null}
              <div className="row-actions">
                <button type="button" className="primary big" disabled={errors.length > 0} onClick={() => onSave(draft)}>
                  Salva
                </button>
                <button type="button" onClick={leave}>
                  Annulla
                </button>
                {!isNew ? (
                  <button type="button" disabled={errors.length > 0} onClick={() => onDuplicate(draft)}>
                    Duplica
                  </button>
                ) : null}
                {onDelete ? (
                  confirm === 'delete' ? (
                    <span className="confirm-inline" role="alertdialog" aria-label="Conferma eliminazione">
                      <span>Eliminare «{initial.name}»? Non si può annullare.</span>
                      <button type="button" className="danger" onClick={onDelete}>
                        Sì, elimina
                      </button>
                      <button type="button" onClick={() => setConfirm(null)}>
                        No
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="danger-ghost" onClick={() => setConfirm('delete')}>
                      Elimina
                    </button>
                  )
                ) : null}
              </div>
            </div>
            <p className="hint on-grass editor-note">Le partite già iniziate tengono la versione del Babbo che avevano all'inizio.</p>
          </div>
        </div>
      </div>
    </main>
  );
}

function ColorRow({ label, id, value, colors, onPick }: { label: string; id: string; value: string; colors: string[]; onPick: (c: string) => void }) {
  return (
    <div className="field">
      <span className="label" id={`${id}-l`}>
        {label}
      </span>
      <div className="color-row" role="group" aria-labelledby={`${id}-l`}>
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className={`color-dot${c.toLowerCase() === value.toLowerCase() ? ' on' : ''}`}
            style={{ background: c }}
            aria-label={`${label}: ${c}`}
            aria-pressed={c.toLowerCase() === value.toLowerCase()}
            onClick={() => onPick(c)}
          />
        ))}
        <label className="color-custom" title="Altro colore">
          <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label={`${label}: altro colore`} />
        </label>
      </div>
    </div>
  );
}

// ---------- Una regola ----------

function numberOptions(spec: NumberSpec, label: (n: number) => string): { value: number; label: string }[] {
  const out: { value: number; label: string }[] = [];
  for (let n = spec.max; n >= spec.min; n--) {
    if (spec.noZero && n === 0) continue;
    out.push({ value: n, label: label(n) });
  }
  return out;
}

function amountLabel(rule: Pick<CustomRule, 'when' | 'effect' | 'stake'>): (n: number) => string {
  if (rule.when === 'raceStart' && rule.effect === 'move') return (n) => `casella ${n}`;
  switch (rule.effect) {
    case 'move':
      return (n) => (n > 0 ? `avanti di ${n}` : `indietro di ${-n}`);
    case 'points':
      return (n) => (n > 0 ? `+${n} ${n === 1 ? 'punto' : 'punti'}` : `−${-n} ${n === -1 ? 'punto' : 'punti'}`);
    case 'losePoints':
    case 'steal':
      return (n) => `${n} ${n === 1 ? 'punto' : 'punti'}`;
    case 'steps':
      return (n) => (n > 0 ? `${n} ${n === 1 ? 'passo' : 'passi'} in più` : `${-n} ${n === -1 ? 'passo' : 'passi'} in meno`);
    case 'minDie':
      return (n) => `almeno ${n}`;
    case 'maxDie':
      return (n) => `al massimo ${n}`;
    case 'rollBest':
    case 'rollWorst':
    case 'rollSum':
    case 'rollPair':
      return (n) => `${n} dadi`;
    case 'moveCloser':
      return (n) => `di ${n} ${n === 1 ? 'casella' : 'caselle'}`;
    case 'walk':
      return (n) => `${n} ${n === 1 ? 'passo' : 'passi'}`;
    case 'setFace':
      return (n) => `in ${n}`;
    case 'duel':
      return rule.stake === 'winnerPoints' || rule.stake === 'winnerSteals' ? (n) => `${n} ${n === 1 ? 'punto' : 'punti'}` : (n) => `di ${n} ${n === 1 ? 'casella' : 'caselle'}`;
    default:
      return (n) => String(n);
  }
}

function Select<T extends string | number>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: ReactNode;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="field" htmlFor={id}>
      <span className="label">{label}</span>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          const found = options.find((o) => String(o.value) === raw);
          if (found) onChange(found.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function RuleCard({
  index,
  rule,
  onChange,
  onRemove,
}: {
  index: number;
  rule: CustomRule;
  onChange: (patch: Partial<CustomRule>) => void;
  onRemove?: () => void;
}) {
  const t = triggerInfo(rule.when);
  const p = `ed-r${index}`;
  const otherName = t.otherName ?? 'quel Babbo';
  const conds = allowedConditions(rule.when).map((id) => {
    const c = CONDITIONS.find((x) => x.id === id);
    return { value: id, label: (c?.label ?? id).replace('quel Babbo', otherName).replace(/\bN\b/, '…') };
  });
  const effectOption = (id: CustomEffect) => ({
    value: id,
    label: (EFFECTS.find((x) => x.id === id)?.label ?? id).replace(/\bN\b/, '…'),
  });
  const targetOption = (id: CustomTarget) => ({
    value: id,
    label: id === 'trigger' ? otherName : (TARGETS.find((x) => x.id === id)?.label ?? id).replace('N caselle', '… caselle'),
  });
  const effects = allowedEffects(rule.when).map(effectOption);
  const targets = allowedTargets(rule.when, rule.effect).map(targetOption);
  const links = allowedLinks(rule);
  const effect2 = rule.effect2 ?? 'none';
  const duel = rule.effect === 'duel';
  const linkLabel = { and: 'e poi…', else: 'se non può, allora…', win: rule.effect === 'match' ? 'se esce lo stesso numero…' : duel ? 'se vince…' : 'se indovina…', lose: rule.effect === 'match' ? 'se esce un altro numero…' : duel ? 'se perde…' : 'se sbaglia…' };
  const thenLabel = { and: 'E poi', else: 'Se non può', win: rule.effect === 'match' ? 'Se è lo stesso' : duel ? 'Se vince' : 'Se indovina', lose: rule.effect === 'match' ? 'Se è un altro' : duel ? 'Se perde' : 'Se sbaglia' };
  const effects2 = allowedEffects2(rule.when, rule.effect).map(effectOption);
  const targets2 = allowedTargets2(rule, effect2).map(targetOption);
  const range2Spec = TARGETS.find((x) => x.id === rule.who2)?.range;
  const amount2Spec = EFFECTS.find((x) => x.id === rule.effect2)?.amount;
  const condSpec = CONDITIONS.find((c) => c.id === rule.cond)?.value;
  const conds2 = [
    { value: 'always' as const, label: '— nessuna —' },
    ...conds.filter((c) => c.value !== 'always' && c.value !== rule.cond).map((c) => ({ ...c, label: c.label.replace(/^se /, '') })),
  ];
  const cond2Spec = rule.cond2 ? CONDITIONS.find((c) => c.id === rule.cond2)?.value : undefined;
  const rangeSpec = TARGETS.find((x) => x.id === rule.who)?.range;
  const amount = amountSpec(rule);
  const om = optionalMode(rule.when);
  const limitValue = rule.limit;
  const warning = ruleWarning(rule);

  return (
    <li className="rule-card">
      <div className="row-between">
        <h3>Regola {index + 1}</h3>
        {onRemove ? (
          <button type="button" className="danger-ghost small" onClick={onRemove} aria-label={`Togli la regola ${index + 1}`}>
            Togli
          </button>
        ) : null}
      </div>
      <div className="rule-grid">
        <Select
          id={`${p}-when`}
          label="Quando"
          value={rule.when}
          options={TRIGGERS.map((x) => ({ value: x.id, label: x.label }))}
          onChange={(v) => onChange({ when: v })}
        />
        {conds.length > 1 ? (
          <Select id={`${p}-cond`} label="Condizione" value={rule.cond} options={conds} onChange={(v) => onChange({ cond: v })} />
        ) : null}
        {condSpec ? (
          <Select
            id={`${p}-cv`}
            label="Valore"
            value={rule.condValue ?? condSpec.def}
            options={numberOptions(condSpec, String).reverse()}
            onChange={(v) => onChange({ condValue: v })}
          />
        ) : null}
        {rule.cond !== 'always' && conds2.length > 1 ? (
          <Select
            id={`${p}-cond2`}
            label="E inoltre"
            value={rule.cond2 ?? 'always'}
            options={conds2}
            onChange={(v) => onChange({ cond2: v === 'always' ? undefined : v })}
          />
        ) : null}
        {cond2Spec ? (
          <Select
            id={`${p}-cv2`}
            label="Valore"
            value={rule.cond2Value ?? cond2Spec.def}
            options={numberOptions(cond2Spec, String).reverse()}
            onChange={(v) => onChange({ cond2Value: v })}
          />
        ) : null}
        <Select
          id={`${p}-eff`}
          label={rule.when === 'wouldTrip' ? 'Invece di inciampare' : rule.when === 'wouldGoBack' ? 'Invece di arretrare' : 'Cosa succede'}
          value={rule.effect}
          options={effects}
          onChange={(v) => onChange({ effect: v })}
        />
        {targets.length > 1 ? (
          <Select id={`${p}-who`} label="A chi" value={rule.who} options={targets} onChange={(v) => onChange({ who: v })} />
        ) : null}
        {rangeSpec ? (
          <Select
            id={`${p}-range`}
            label="Entro"
            value={rule.range ?? rangeSpec.def}
            options={numberOptions(rangeSpec, (n) => `${n} ${n === 1 ? 'casella' : 'caselle'}`).reverse()}
            onChange={(v) => onChange({ range: v })}
          />
        ) : null}
        {duel ? (
          <Select
            id={`${p}-stake`}
            label="Che cosa si gioca"
            value={rule.stake ?? 'winnerMoves'}
            options={STAKES.map((x) => ({ value: x.id, label: x.label }))}
            onChange={(v) => onChange({ stake: v })}
          />
        ) : null}
        {amount ? (
          <Select
            id={`${p}-amt`}
            label={rule.when === 'raceStart' && rule.effect === 'move' ? 'Parte dalla' : 'Quanto'}
            value={rule.amount ?? amount.def}
            options={numberOptions(amount, amountLabel(rule))}
            onChange={(v) => onChange({ amount: v })}
          />
        ) : null}
        {scaleAllowed(rule) ? (
          <Select
            id={`${p}-per`}
            label="Moltiplicato"
            value={rule.per ?? 'none'}
            options={[{ value: 'none' as const, label: '— no, quantità fissa —' }, ...SCALES.map((x) => ({ value: x.id, label: x.label }))]}
            onChange={(v) => onChange({ per: v === 'none' ? undefined : v })}
          />
        ) : null}
        {links.length > 0 ? (
          <Select
            id={`${p}-link`}
            label="Secondo effetto"
            value={rule.link ?? 'none'}
            options={[
              ...(linkRequired(rule) ? [] : [{ value: 'none' as const, label: '— nessuno —' }]),
              ...links.map((l) => ({ value: l, label: linkLabel[l] })),
            ]}
            onChange={(v) => onChange({ link: v === 'none' ? undefined : v })}
          />
        ) : null}
        {rule.link ? (
          <Select
            id={`${p}-eff2`}
            label={thenLabel[rule.link]}
            value={effect2}
            options={effects2}
            onChange={(v) => onChange({ effect2: v })}
          />
        ) : null}
        {rule.link && targets2.length > 1 ? (
          <Select id={`${p}-who2`} label="A chi (secondo effetto)" value={rule.who2 ?? 'self'} options={targets2} onChange={(v) => onChange({ who2: v })} />
        ) : null}
        {rule.link && range2Spec ? (
          <Select
            id={`${p}-range2`}
            label="Entro (secondo effetto)"
            value={rule.range2 ?? range2Spec.def}
            options={numberOptions(range2Spec, (n) => `${n} ${n === 1 ? 'casella' : 'caselle'}`).reverse()}
            onChange={(v) => onChange({ range2: v })}
          />
        ) : null}
        {rule.link && amount2Spec ? (
          <Select
            id={`${p}-amt2`}
            label="Quanto (secondo effetto)"
            value={rule.amount2 ?? amount2Spec.def}
            options={numberOptions(amount2Spec, amountLabel({ when: rule.when, effect: effect2 }))}
            onChange={(v) => onChange({ amount2: v })}
          />
        ) : null}
        {limitAllowed(rule.when) ? (
          <Select
            id={`${p}-lim`}
            label="Quante volte"
            value={limitValue}
            options={[
              ...(rule.effect === 'extraTurn' || rule.effect2 === 'extraTurn' ? [] : [{ value: 'always' as const, label: 'ogni volta' }]),
              { value: 'perRound' as const, label: 'al massimo una volta per giro' },
              { value: 'perRace' as const, label: 'un numero di volte per gara' },
            ]}
            onChange={(v) => onChange({ limit: v })}
          />
        ) : null}
        {rule.limit === 'perRace' ? (
          <Select
            id={`${p}-cnt`}
            label="Volte per gara"
            value={rule.limitCount ?? 1}
            options={Array.from({ length: 9 }, (_, k) => ({ value: k + 1, label: k === 0 ? 'una volta' : `${k + 1} volte` }))}
            onChange={(v) => onChange({ limitCount: v })}
          />
        ) : null}
      </div>
      {om === 'choice' && rule.effect !== 'offerReroll' ? (
        <label className="check">
          <input type="checkbox" id={`${p}-opt`} checked={rule.optional === true} onChange={(e) => onChange({ optional: e.target.checked })} />
          Facoltativo: chi gioca sceglie se usarlo
        </label>
      ) : null}
      {om === 'always' ? <p className="hint">Chi gioca sceglie ogni volta se usarlo.</p> : null}
      {t.kind === 'dice' ? (
        <label className="check">
          <input type="checkbox" id={`${p}-trip`} checked={rule.selfTrip === true} onChange={(e) => onChange({ selfTrip: e.target.checked })} />
          Ha un prezzo: chi la usa poi inciampa (salta il prossimo movimento)
        </label>
      ) : null}
      <p className="rule-sentence">{describeRule(rule)}</p>
      {warning ? <p className="hint">{warning}</p> : null}
    </li>
  );
}

// ---------- Importa ed esporta ----------

function SharePanel({ library, onImport, onBack }: { library: CustomBabboDef[]; onImport: (list: CustomBabboDef[]) => void; onBack: () => void }) {
  const exported = exportLibrary(library);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<{ ok: string; errors: string[] } | null>(null);
  const [copied, setCopied] = useState('');
  const exportRef = useRef<HTMLTextAreaElement>(null);

  const doImport = (source: string) => {
    const res = parseImport(source, library.map((b) => b.id));
    if (res.babbi.length > 0) onImport(res.babbi);
    setMessage({
      ok: res.babbi.length > 0 ? `Importati ${res.babbi.length} ${res.babbi.length === 1 ? 'Babbo' : 'Babbi'}: ${res.babbi.map((b) => b.name).join(', ')}.` : '',
      errors: res.errors,
    });
    if (res.babbi.length > 0) setText('');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exported);
      setCopied('Copiato negli appunti.');
    } catch {
      exportRef.current?.select();
      setCopied('Testo selezionato: copialo con Ctrl+C (o tieni premuto e scegli Copia).');
    }
  };

  const download = () => {
    try {
      const blob = new Blob([exported], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'babbi-personalizzati.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setCopied('Il download non è disponibile qui: usa «Copia».');
    }
  };

  return (
    <main className="band editor">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← I miei Babbi
          </button>
          <h1>Importa o esporta</h1>
        </div>
        <div className="setup-grid">
          <section className="panel">
            <h2>Esporta</h2>
            {library.length === 0 ? (
              <p className="hint">Non hai ancora creato Babbi da esportare.</p>
            ) : (
              <>
                <p className="hint">
                  Questo testo contiene i tuoi {library.length} {library.length === 1 ? 'Babbo' : 'Babbi'}. Mandalo a un amico o salvalo come
                  copia di sicurezza.
                </p>
                <textarea ref={exportRef} className="code" rows={10} readOnly value={exported} aria-label="Testo da esportare" />
                <div className="row-actions">
                  <button type="button" className="primary" onClick={() => void copy()}>
                    Copia
                  </button>
                  <button type="button" onClick={download}>
                    Scarica file
                  </button>
                </div>
                {copied ? (
                  <p className="hint" role="status">
                    {copied}
                  </p>
                ) : null}
              </>
            )}
          </section>
          <section className="panel">
            <h2>Importa</h2>
            <p className="hint">Incolla qui il testo ricevuto, oppure scegli un file. I Babbi importati si aggiungono ai tuoi.</p>
            <textarea
              className="code"
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder='{"format": "corsa-dei-babbi/babbi", ...}'
              aria-label="Testo da importare"
            />
            <div className="row-actions">
              <button type="button" className="primary" disabled={!text.trim()} onClick={() => doImport(text)}>
                Importa
              </button>
              <label className="file-button">
                Scegli un file
                <input
                  type="file"
                  accept=".json,application/json,text/plain"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    file
                      .text()
                      .then(doImport)
                      .catch(() => setMessage({ ok: '', errors: ['Non riesco a leggere il file.'] }));
                  }}
                />
              </label>
            </div>
            {message ? (
              <div role="status">
                {message.ok ? <p className="ok-text">{message.ok}</p> : null}
                {message.errors.length > 0 ? (
                  <ul className="errors">
                    {message.errors.slice(0, 8).map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
