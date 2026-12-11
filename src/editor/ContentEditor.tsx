import { useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { IconPick } from '../ui/IconPick';
import { Add, Area, Card, Del, move, Pick, Text } from './forms';
import { store, uid, useStore } from '../core/store';
import { partnerView, parsePartnerName } from '../core/career';
import { fileToAsset } from '../core/io';
import { listPoints, floorTitle, pointTitle } from '../map/nav';
import type { DirectionGroup, Institute, Partner, Project, QuickChip, SocialLink } from '../core/types';

const edit = (fn: (p: Project) => Project) => store.commit(fn);
type Sub = 'event' | 'directions' | 'career';

export function ContentEditor() {
  const [sub, setSub] = useState<Sub>('event');
  const tabs: Array<[Sub, string]> = [['event', 'Мероприятие'], ['directions', 'Направления'], ['career', 'Карьера и партнёры']];
  return (
    <div className="content-ed">
      <div className="seg wide">{tabs.map(([k, t]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{t}</button>)}</div>
      <div className="content-body">
        {sub === 'event' && <EventTab />}
        {sub === 'directions' && <DirectionsEd />}
        {sub === 'career' && <CareerEd />}
      </div>
    </div>
  );
}

function EventTab() {
  const p = useStore((s) => s.project);
  const e = p.event;
  const logo = useRef<HTMLInputElement>(null);
  const up = (patch: Partial<typeof e>) => edit((pr) => ({ ...pr, event: { ...pr.event, ...patch } }));
  return (
    <>
      <Card title="Шапка">
        <Text label="Название" wide value={e.title} onCommit={(v) => up({ title: v })} />
        <Text label="Подзаголовок (кампус, дата, время)" wide value={e.subtitle} onCommit={(v) => up({ subtitle: v })} />
        <div className="fields3">
          <label className="f"><span>Дата</span><input type="date" value={e.date} onChange={(ev) => up({ date: ev.target.value })} /></label>
          <label className="f"><span>Начало дня</span><input type="time" value={e.start} onChange={(ev) => ev.target.value && up({ start: ev.target.value })} /></label>
          <label className="f"><span>Конец дня</span><input type="time" value={e.end} onChange={(ev) => ev.target.value && up({ end: ev.target.value })} /></label>
        </div>
        <p className="muted">Если дата указана, статусы «Идёт сейчас» считаются только в этот день. Пустая дата — статусы по времени суток (удобно для проверки).</p>
        <div className="btn-row">
          <button className="btn" onClick={() => logo.current?.click()}><Icon name="upload" size={18} />Логотип…</button>
          {e.logoAssetId && <button className="btn" onClick={() => up({ logoAssetId: undefined })}>Убрать логотип</button>}
          <input ref={logo} type="file" hidden accept="image/*,.svg" onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; try { const a = await fileToAsset(f); edit((pr) => ({ ...pr, assets: { ...pr.assets, [a.id]: a }, event: { ...pr.event, logoAssetId: a.id } })); } catch (err) { store.toast((err as Error).message); } }} />
        </div>
        {e.logoAssetId && p.assets[e.logoAssetId] && <img className="prev" src={p.assets[e.logoAssetId].data} alt="Логотип мероприятия" />}
      </Card>

      <Card title="Категории событий" actions={<Add label="Категория" onClick={() => edit((pr) => ({ ...pr, categories: [...pr.categories, { id: uid(), label: 'Новая', filter: 'Другое' }] }))} />}>
        <p className="muted">«Подпись» видна на карточке, «Вкладка» — кнопка-фильтр над списком (категории с одной вкладкой объединяются).</p>
        {p.categories.map((c, i) => (
          <div className="row3" key={c.id}>
            <Text label="Подпись" value={c.label} onCommit={(v) => edit((pr) => ({ ...pr, categories: pr.categories.map((x) => (x.id === c.id ? { ...x, label: v } : x)) }))} />
            <Text label="Вкладка фильтра" value={c.filter} onCommit={(v) => edit((pr) => ({ ...pr, categories: pr.categories.map((x) => (x.id === c.id ? { ...x, filter: v } : x)) }))} />
            <div className="btn-row"><button className="mini" aria-label="Выше" onClick={() => edit((pr) => ({ ...pr, categories: move(pr.categories, i, -1) }))}><Icon name="up" size={18} /></button><Del onClick={() => edit((pr) => ({ ...pr, categories: pr.categories.filter((x) => x.id !== c.id) }))} /></div>
          </div>
        ))}
      </Card>

      <QuickEd />
      <LinksEd />
    </>
  );
}

function QuickEd() {
  const quick = useStore((s) => s.project.quick);
  const set = (id: string, patch: Partial<QuickChip>) => edit((pr) => ({ ...pr, quick: pr.quick.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <Card title="Быстрые кнопки на карте" actions={<Add label="Кнопка" onClick={() => edit((pr) => ({ ...pr, quick: [...pr.quick, { id: uid(), label: 'Новая', icon: 'pin', match: '' }] }))} />}>
      <p className="muted">Кнопка строит маршрут до ближайшей подходящей точки. «Совпадение» — тег метки (wc, canteen, stairs) или часть названия («гардероб»).</p>
      {quick.map((q, i) => (
        <div className="row4" key={q.id}>
          <Text label="Название" value={q.label} onCommit={(v) => set(q.id, { label: v })} />
          <IconPick label="Значок" value={q.icon} reset="pin" onChange={(v) => set(q.id, { icon: v })} />
          <Text label="Совпадение" value={q.match} onCommit={(v) => set(q.id, { match: v })} />
          <div className="btn-row"><button className="mini" aria-label="Выше" onClick={() => edit((pr) => ({ ...pr, quick: move(pr.quick, i, -1) }))}><Icon name="up" size={18} /></button><Del onClick={() => edit((pr) => ({ ...pr, quick: pr.quick.filter((x) => x.id !== q.id) }))} /></div>
        </div>
      ))}
    </Card>
  );
}

function LinksEd() {
  const links = useStore((s) => s.project.links);
  const set = (id: string, patch: Partial<SocialLink>) => edit((pr) => ({ ...pr, links: pr.links.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <Card title="Ссылки внизу (показываются QR-кодом)" actions={<Add label="Ссылка" onClick={() => edit((pr) => ({ ...pr, links: [...pr.links, { id: uid(), label: 'Ссылка', icon: 'globe', url: 'https://' }] }))} />}>
      {links.map((l) => (
        <div className="row4" key={l.id}>
          <Text label="Название" value={l.label} onCommit={(v) => set(l.id, { label: v })} />
          <IconPick label="Значок" value={l.icon} reset="globe" onChange={(v) => set(l.id, { icon: v })} />
          <Text label="Адрес" value={l.url} onCommit={(v) => set(l.id, { url: v })} />
          <Del onClick={() => edit((pr) => ({ ...pr, links: pr.links.filter((x) => x.id !== l.id) }))} />
        </div>
      ))}
    </Card>
  );
}

function DirectionsEd() {
  const dir = useStore((s) => s.project.directions);
  const setG = (id: string, patch: Partial<DirectionGroup>) => edit((pr) => ({ ...pr, directions: { ...pr.directions, groups: pr.directions.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) } }));
  const setI = (id: string, patch: Partial<Institute>) => edit((pr) => ({ ...pr, directions: { ...pr.directions, institutes: pr.directions.institutes.map((g) => (g.id === id ? { ...g, ...patch } : g)) } }));
  return (
    <>
      <Card title="Образовательные программы по зонам" actions={<Add label="Зона" onClick={() => edit((pr) => ({ ...pr, directions: { ...pr.directions, groups: [...pr.directions.groups, { id: uid(), title: 'Новая зона', programs: [], roomIds: [] }] } }))} />}>
        {dir.groups.map((g, i) => (
          <div className="sub" key={g.id}>
            <div className="row-head"><Text label="Заголовок зоны" value={g.title} onCommit={(v) => setG(g.id, { title: v })} />
              <div className="btn-row"><button className="mini" aria-label="Выше" onClick={() => edit((pr) => ({ ...pr, directions: { ...pr.directions, groups: move(pr.directions.groups, i, -1) } }))}><Icon name="up" size={18} /></button><Del onClick={() => edit((pr) => ({ ...pr, directions: { ...pr.directions, groups: pr.directions.groups.filter((x) => x.id !== g.id) } }))} /></div></div>
            <Area label="Программы (по одной в строке)" rows={4} value={g.programs.join('\n')} onCommit={(v) => setG(g.id, { programs: v.split('\n').map((x) => x.trim()).filter(Boolean) })} />
          </div>
        ))}
      </Card>
      <Card title="Учебные подразделения" actions={<Add label="Подразделение" onClick={() => edit((pr) => ({ ...pr, directions: { ...pr.directions, institutes: [...pr.directions.institutes, { id: uid(), abbr: 'ИНС', title: 'Название института', color: '#0B3F8F' }] } }))} />}>
        {dir.institutes.map((x) => (
          <div className="row5" key={x.id}>
            <Text label="Сокращение" value={x.abbr} onCommit={(v) => setI(x.id, { abbr: v })} />
            <Text label="Название" value={x.title} onCommit={(v) => setI(x.id, { title: v })} />
            <label className="f"><span>Цвет</span><input type="color" value={x.color} onChange={(e) => setI(x.id, { color: e.target.value })} /></label>
            <Text label="Сайт (QR)" value={x.url ?? ''} onCommit={(v) => setI(x.id, { url: v || undefined })} />
            <Del onClick={() => edit((pr) => ({ ...pr, directions: { ...pr.directions, institutes: pr.directions.institutes.filter((y) => y.id !== x.id) } }))} />
          </div>
        ))}
      </Card>
    </>
  );
}

function CareerEd() {
  const career = useStore((s) => s.project.career);
  const project = useStore((s) => s.project);
  const file = useRef<HTMLInputElement>(null);
  const target = useRef('');
  const [openId, setOpenId] = useState<string | null>(null);
  const setP = (id: string, patch: Partial<Partner>) => edit((pr) => ({ ...pr, career: { ...pr.career, partners: pr.career.partners.map((x) => (x.id === id ? { ...x, ...patch } : x)) } }));
  const pts = listPoints(project).filter((p) => p.itemId);

  /** связь со стендом: имя берётся с карты (без «стенд»/«компания»), остальное всегда читается с метки */
  const link = (pt: Partner, itemId: string) => {
    if (!itemId) { setP(pt.id, { itemId: undefined }); return; }
    const it = project.items.find((i) => i.id === itemId);
    setP(pt.id, { itemId, name: it ? parsePartnerName(pointTitle(it)) || pt.name : pt.name, nameCustom: false });
  };

  return (
    <>
      <Card title="Профессии (чипы на вкладке «Карьера»)">
        <Area value={career.professions.join('\n')} rows={5} onCommit={(v) => edit((pr) => ({ ...pr, career: { ...pr.career, professions: v.split('\n').map((x) => x.trim()).filter(Boolean) } }))} />
        <p className="muted">По одной профессии в строке.</p>
      </Card>
      <Card title="Стенды партнёров" actions={<Add label="Партнёр" onClick={() => {
        const id = uid();
        edit((pr) => ({ ...pr, career: { ...pr.career, partners: [...pr.career.partners, { id, name: '', abbr: 'К', color: '#0B3F8F', zone: '' }] } }));
        setOpenId(id);
      }} />}>
        <p className="muted">Выберите стенд на карте — буквы, цвет, крыло и логотип подтянутся с метки вживую. Название можно поправить вручную: после этого оно перестанет следовать за стендом. Стрелки меняют порядок в списке.</p>
        {career.partners.map((pt, i) => {
          const stand = pt.itemId ? project.items.find((x) => x.id === pt.itemId) : undefined;
          const v = partnerView(project, pt);
          const open = openId === pt.id;
          return (
            <div className="sub" key={pt.id}>
              <div className="prow">
                <span className="mini-pair">
                  <button className="mini" aria-label="Выше" disabled={i === 0} onClick={() => edit((pr) => ({ ...pr, career: { ...pr.career, partners: move(pr.career.partners, i, -1) } }))}><Icon name="up" size={16} /></button>
                  <button className="mini" aria-label="Ниже" disabled={i === career.partners.length - 1} onClick={() => edit((pr) => ({ ...pr, career: { ...pr.career, partners: move(pr.career.partners, i, 1) } }))}><Icon name="down" size={16} /></button>
                </span>
                <Text label="Название" value={v.name} placeholder="Название компании" onCommit={(x) => setP(pt.id, { name: x, nameCustom: true })} />
                <Pick label="Стенд" value={pt.itemId ?? ''} onChange={(x) => link(pt, x)} options={[['', '— не выбрано —'], ...pts.map((q) => [q.itemId!, `${q.title} · ${floorTitle(q.floorId)}`] as [string, string])]} />
                <button className="mini" aria-label={open ? 'Свернуть' : 'Подробнее'} aria-expanded={open} onClick={() => setOpenId(open ? null : pt.id)}><Icon name={open ? 'up' : 'down'} size={18} /></button>
                <Del onClick={() => edit((pr) => ({ ...pr, career: { ...pr.career, partners: pr.career.partners.filter((x) => x.id !== pt.id) } }))} />
              </div>
              {open && (
                <>
                  {stand ? (
                    <p className="muted partner-derived">{v.abbr} · {v.zone || 'крыло не указано'} · <span style={{ color: v.color }}>■</span> цвет метки — всё с карты</p>
                  ) : (
                    <div className="row5">
                      <Text label="Буквы в логотипе" value={pt.abbr} onCommit={(x) => setP(pt.id, { abbr: x })} />
                      <label className="f"><span>Цвет</span><input type="color" value={pt.color} onChange={(e) => setP(pt.id, { color: e.target.value })} /></label>
                      <Text label="Где (текст)" value={pt.zone} onCommit={(x) => setP(pt.id, { zone: x })} />
                    </div>
                  )}
                  <Area label="О компании (необязательно)" rows={2} value={pt.about ?? ''} onCommit={(x) => setP(pt.id, { about: x || undefined })} />
                  {!stand && (
                    <div className="btn-row"><button className="btn" onClick={() => { target.current = pt.id; file.current?.click(); }}><Icon name="upload" size={18} />Логотип-картинка…</button>{pt.assetId && <button className="btn" onClick={() => setP(pt.id, { assetId: undefined })}>Убрать картинку</button>}</div>
                  )}
                  {v.assetId && project.assets[v.assetId] && <img className="prev" src={project.assets[v.assetId].data} alt={`Логотип ${v.name}`} />}
                </>
              )}
            </div>
          );
        })}
        <input ref={file} type="file" hidden accept="image/*,.svg" onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; try { const a = await fileToAsset(f); edit((pr) => ({ ...pr, assets: { ...pr.assets, [a.id]: a }, career: { ...pr.career, partners: pr.career.partners.map((x) => (x.id === target.current ? { ...x, assetId: a.id } : x)) } })); } catch (err) { store.toast((err as Error).message); } }} />
      </Card>
    </>
  );
}

