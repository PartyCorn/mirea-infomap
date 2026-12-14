import { useMemo, useRef } from 'react';
import { Icon } from '../ui/Icon';
import { Area, Card, ChipInput, Del, Pick, Select, Text, Time } from './forms';
import { store, uid, useStore, askConfirm } from '../core/store';
import { buildEvents } from '../core/schedule';
import { partnerViews } from '../core/career';
import { listPoints, resolveRef, floorTitle } from '../map/nav';
import { parseCsv, toCsv } from '../core/csv';
import { saveFileAs } from '../core/platform';
import { toMin, readClock } from '../core/time';
import type { Project, ScheduleEvent } from '../core/types';

const edit = (fn: (p: Project) => Project) => store.commit(fn);
const patchEvent = (id: string, patch: Partial<ScheduleEvent>) => edit((p) => ({ ...p, schedule: p.schedule.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

const HEAD = ['Начало', 'Конец', 'Категория', 'Место', 'Название', 'Спикер', 'Описание', 'Статус', 'Перенесено из', 'Резерв'];

function placeLabel(p: Project, id: string) {
  const loc = resolveRef(p, id);
  if (!loc) return '';
  const it = p.items.find((i) => i.id === id);
  return it ? it.name : loc.title;
}

/** «Аудитория 301» → «301»: тип места вырезается только из начала названия */
const shortPlace = (s: string) => s.replace(/^\s*(аудитория|стенд\s+компани\p{L}*|стенд|компани\p{L}*)\s+/iu, '').trim() || s;

function exportCsv() {
  const p = store.state.project;
  const rows = [HEAD, ...p.schedule.map((e) => [e.start, e.end, p.categories.find((c) => c.id === e.category)?.label ?? e.category, placeLabel(p, e.locationId), e.title, e.speaker ?? '', e.description ?? '', e.status === 'moved' ? 'перенос' : e.status === 'cancelled' ? 'отмена' : '', e.movedFrom ?? '', placeLabel(p, e.backupLocationId ?? '')])];
  void saveFileAs(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'programma.csv');
}

async function importCsv(file: File) {
  const rows = parseCsv(await file.text());
  if (rows.length < 2) { store.toast('В файле нет строк программы'); return; }
  const p = store.state.project;
  const col = (name: string) => rows[0].findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const idx = Object.fromEntries(HEAD.map((h) => [h, col(h)]));
  if (idx['Начало'] < 0 || idx['Название'] < 0) { store.toast('Нужны столбцы «Начало» и «Название». Скачайте образец кнопкой «В CSV».'); return; }
  const points = listPoints(p);
  const named = new Map<string, string>();
  for (const it of p.items) { named.set(it.name.toLowerCase(), it.id); if (it.marker?.label) named.set(it.marker.label.toLowerCase(), it.id); }
  for (const pt of points) if (pt.placeId) named.set(pt.title.toLowerCase(), pt.placeId);
  const unknown = new Set<string>();
  const out: ScheduleEvent[] = rows.slice(1).map((r) => {
    const g = (h: string) => (idx[h] >= 0 ? (r[idx[h]] ?? '').trim() : '');
    const catText = g('Категория').toLowerCase();
    const cat = p.categories.find((c) => c.label.toLowerCase() === catText || c.id === catText || c.filter.toLowerCase() === catText) ?? p.categories[0];
    const where = g('Место');
    const locationId = named.get(where.toLowerCase()) ?? '';
    if (where && !locationId) unknown.add(where);
    const backupWhere = g('Резерв');
    const backupLocationId = named.get(backupWhere.toLowerCase()) ?? '';
    if (backupWhere && !backupLocationId) unknown.add(backupWhere);
    const st = g('Статус').toLowerCase();
    return { id: uid(), title: g('Название'), start: g('Начало') || p.event.start, end: g('Конец') || g('Начало') || p.event.start, category: cat?.id ?? '', locationId, backupLocationId: backupLocationId || undefined, speaker: g('Спикер') || undefined, description: g('Описание') || undefined, status: st.startsWith('перен') ? 'moved' : st.startsWith('отмен') ? 'cancelled' : 'normal', movedFrom: g('Перенесено из') || undefined } as ScheduleEvent;
  }).filter((e) => e.title);
  askConfirm({
    title: 'Заменить программу?', ok: 'Заменить',
    text: `Из файла будет загружено событий: ${out.length}. Текущая программа заменится. ${unknown.size ? `Не найдены места: ${[...unknown].slice(0, 6).join(', ')}${unknown.size > 6 ? '…' : ''} — укажите их вручную.` : ''}`,
    run: () => edit((pr) => ({ ...pr, schedule: out })),
  });
}

export function ScheduleEditor() {
  const project = useStore((s) => s.project);
  const sel = useStore((s) => s.scheduleSel);
  const csv = useRef<HTMLInputElement>(null);
  const views = useMemo(() => buildEvents(project, readClock()), [project]);
  const curId = views.some((v) => v.ev.id === sel) ? sel : views[0]?.ev.id ?? null;
  const cur = project.schedule.find((e) => e.id === curId) ?? null;
  const points = useMemo(() => listPoints(project), [project]);
  const placeOptions: Array<[string, string]> = [['', '— не выбрано —'], ...points.map((pt) => [pt.itemId ?? pt.placeId ?? '', `${pt.title} · ${floorTitle(pt.floorId)}`] as [string, string])];
  const allPrograms = useMemo(() => Array.from(new Set(project.directions.groups.flatMap((g) => g.programs))).sort((a, b) => a.localeCompare(b, 'ru')), [project.directions.groups]);

  const addCat = (name: string) => { const id = uid(); edit((p) => ({ ...p, categories: [...p.categories, { id, label: name, filter: name }] })); patchEvent(cur?.id ?? '', { category: id }); };
  const renameCat = (name: string) => { const id = cur?.category; if (!id) return; edit((p) => ({ ...p, categories: p.categories.map((c) => (c.id === id ? { ...c, label: name } : c)) })); };

  const add = () => {
    const id = uid();
    edit((p) => ({ ...p, schedule: [...p.schedule, { id, title: 'Новое мероприятие', start: p.event.start, end: p.event.start, category: p.categories[0]?.id ?? '', locationId: '', status: 'normal' }] }));
    store.set({ scheduleSel: id });
  };
  const dup = (e: ScheduleEvent) => { const id = uid(); edit((p) => ({ ...p, schedule: [...p.schedule, { ...e, id, title: e.title + ' (копия)' }] })); store.set({ scheduleSel: id }); };
  const del = (e: ScheduleEvent) => askConfirm({ title: 'Удалить мероприятие?', text: `«${e.title}» будет удалено. Можно отменить кнопкой «Отменить».`, ok: 'Удалить', run: () => { edit((p) => ({ ...p, schedule: p.schedule.filter((x) => x.id !== e.id) })); store.set({ scheduleSel: null }); } });
  const shiftAll = (d: number) => edit((p) => ({ ...p, schedule: p.schedule.map((e) => { const f = (t: string) => { const m = Math.max(0, Math.min(1439, toMin(t) + d)); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }; return { ...e, start: f(e.start), end: f(e.end) }; }) }));

  return (
    <div className="sched">
      <aside className="sched-list">
        <div className="sched-tools">
          <button className="btn primary" onClick={add}><Icon name="plus" size={17} />Мероприятие</button>
          <button className="btn icon" title="Загрузить из CSV" aria-label="Загрузить из CSV" onClick={() => csv.current?.click()}><Icon name="upload" size={17} /></button>
          <button className="btn icon" title="Сохранить в CSV" aria-label="Сохранить в CSV" onClick={exportCsv}><Icon name="download" size={17} /></button>
          <span className="tools-sp"></span>
          <button className="btn tiny" title="Сдвинуть всю программу на 5 минут раньше" onClick={() => shiftAll(-5)}>−5 мин</button>
          <button className="btn tiny" title="Сдвинуть всю программу на 5 минут позже" onClick={() => shiftAll(5)}>+5 мин</button>
          <input ref={csv} type="file" hidden accept=".csv,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f); }} />
        </div>
        <ul className="list layers">
          {views.map(({ ev, loc }) => (
            <li key={ev.id} className={ev.id === curId ? 'sel' : ''}>
              <button className="name" onClick={() => store.set({ scheduleSel: ev.id })}>
                <b className="mono">{ev.start}</b>
                <span className="t">{ev.title || '(без названия)'}</span>
                {ev.status !== 'normal' && <span className={'chip' + (ev.status === 'moved' ? ' moved' : '')}>{ev.status === 'moved' ? 'перенос' : 'отмена'}</span>}
                {ev.backupLocationId && <span className="chip backup" title={`Резервная аудитория: ${placeLabel(project, ev.backupLocationId)}`}>резерв</span>}
                {loc
                  ? <span className="where"><Icon name="pin" size={12} /><span>{shortPlace(ev.locationText || placeLabel(project, ev.locationId))}</span></span>
                  : <span className="miss">без места</span>}
              </button>
            </li>
          ))}
          {!views.length && <li className="muted">Программа пуста. Добавьте мероприятие или загрузите CSV.</li>}
        </ul>
      </aside>

      <div className="sched-form">
        {!cur ? <p className="muted">Выберите мероприятие слева.</p> : (
          <Card title="Мероприятие" actions={<div className="btn-row"><button className="btn" onClick={() => dup(cur)}><Icon name="copy" size={18} />Копия</button><Del onClick={() => del(cur)} /></div>}>
            <Text label="Название" wide value={cur.title} onCommit={(v) => patchEvent(cur.id, { title: v })} />
            <div className="fields3">
              <Time label="Начало" value={cur.start} onCommit={(v) => patchEvent(cur.id, { start: v, end: toMin(cur.end) < toMin(v) ? v : cur.end })} />
              <Time label="Конец" value={cur.end} onCommit={(v) => patchEvent(cur.id, { end: v })} />
              <Select label="Категория" value={cur.category} onChange={(v) => patchEvent(cur.id, { category: v })} options={project.categories.map((c) => [c.id, c.label])} onAdd={addCat} onEdit={renameCat} />
            </div>
            <Select label="Место на карте (аудитория, стенд, зал)" wide value={cur.locationId} onChange={(v) => patchEvent(cur.id, { locationId: v })} options={placeOptions} placeholder="— место не указано —" />
            <Select label="Резервная аудитория (необязательно)" wide value={cur.backupLocationId ?? ''} onChange={(v) => patchEvent(cur.id, { backupLocationId: v || undefined })} options={placeOptions} placeholder="— нет —" />
            <Text label="Своя подпись места (необязательно)" wide value={cur.locationText ?? ''} onCommit={(v) => patchEvent(cur.id, { locationText: v || undefined })} />
            <div className="fields3">
              <Pick label="Статус" value={cur.status} onChange={(v) => patchEvent(cur.id, { status: v as ScheduleEvent['status'] })} options={[['normal', 'Обычное'], ['moved', 'Перенос'], ['cancelled', 'Отменено']]} />
              {cur.status === 'moved' && <Text label="Перенесено из" value={cur.movedFrom ?? ''} onCommit={(v) => patchEvent(cur.id, { movedFrom: v || undefined })} />}
              <Pick label="Партнёр" value={cur.partnerId ?? ''} onChange={(v) => patchEvent(cur.id, { partnerId: v || undefined })} options={[['', '—'], ...partnerViews(project).map((p) => [p.id, p.name] as [string, string])]} />
            </div>
            <Text label="Спикер / кафедра" wide value={cur.speaker ?? ''} onCommit={(v) => patchEvent(cur.id, { speaker: v || undefined })} />
            <Area label="Описание" value={cur.description ?? ''} onCommit={(v) => patchEvent(cur.id, { description: v || undefined })} />
            <div className="f wide"><span>Образовательные программы (вводятся вручную, для фильтра во вкладке «Направления»)</span>
              <ChipInput value={cur.programs ?? []} suggestions={allPrograms} onChange={(v) => patchEvent(cur.id, { programs: v.length ? v : undefined })} />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

