import { useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import { askConfirm, store, useStore } from '../core/store';
import { activeProjectId, flushSave, listProjects, type ProjectMeta } from '../core/persist';
import { createFromTemplate, openProject, removeProject, renameProject } from '../core/projects';
import { deleteTemplate, listTemplates, renameTemplate, saveAsTemplate, type TemplateInfo } from '../core/templates';
import { appVersion, openReleases } from '../core/update';
import mireaLogo from '../assets/mirea-logo.png';

const when = (t: number) => (t
  ? new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

/** стартовый экран: продолжить последний проект, создать новый из шаблона, открыть прошлое мероприятие */
export function StartScreen() {
  const [list, setList] = useState<ProjectMeta[] | null>(null);
  const [tpls, setTpls] = useState<TemplateInfo[] | null>(null);
  const [cur, setCur] = useState(activeProjectId());
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTpl, setEditTpl] = useState<string | null>(null);
  const [editTplName, setEditTplName] = useState('');
  const [saveMode, setSaveMode] = useState(false);
  const [saveName, setSaveName] = useState('');
  const updateTag = useStore((s) => s.updateTag);

  const refresh = async () => {
    await flushSave();
    setList(await listProjects());
    setTpls(await listTemplates());
    setCur(activeProjectId());
  };
  useEffect(() => { void refresh().catch(() => { setList([]); setTpls([]); }); }, []);

  const run = (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    void fn().catch((e) => store.toast('Не удалось: ' + (e as Error).message)).finally(() => setBusy(false));
  };
  const open = (id: string) => run(() => openProject(id));
  const create = (t: TemplateInfo) => run(() => createFromTemplate(t));
  const drop = (m: ProjectMeta) => askConfirm({
    title: 'Удалить проект?',
    text: `«${m.name}» исчезнет из списка без возможности вернуть. Сохранённые файлы .dodmap не затрагиваются.`,
    ok: 'Удалить',
    run: () => run(async () => { await removeProject(m.id); await refresh(); }),
  });
  const commitRename = () => {
    const id = editId;
    const v = editName;
    setEditId(null);
    if (!id || !v.trim()) return;
    run(async () => { await renameProject(id, v); await refresh(); });
  };
  const commitTplRename = () => {
    const t = tpls?.find((x) => x.id === editTpl);
    const v = editTplName;
    setEditTpl(null);
    if (!t || !v.trim()) return;
    run(async () => { await renameTemplate(t, v); await refresh(); });
  };
  const dropTpl = (t: TemplateInfo) => askConfirm({
    title: 'Удалить шаблон?',
    text: `Шаблон «${t.name}» будет удалён. Созданные из него проекты не пострадают.`,
    ok: 'Удалить',
    run: () => run(async () => { await deleteTemplate(t); await refresh(); }),
  });
  const doSaveTpl = () => {
    const v = saveName;
    if (!v.trim()) return;
    run(async () => {
      await saveAsTemplate(store.state.project, v);
      setSaveMode(false);
      await refresh();
      store.toast('Шаблон сохранён');
    });
  };

  const active = list?.find((m) => m.id === cur) ?? null;

  return (
    <div className="start">
      <div className="start-in">
        <div className="start-head">
          <span className="logo"><img src={mireaLogo} alt="" draggable={false} /></span>
          <div><h1>Инфокарта МИРЭА</h1><p>Проекты и шаблоны · версия {appVersion}</p></div>
          {updateTag && (
            <button className="btn primary start-upd" onClick={() => void openReleases(updateTag).catch(() => store.toast('Не удалось открыть страницу обновления'))}>
              <Icon name="download" size={16} />Обновить до {updateTag}
            </button>
          )}
        </div>

        {active && (
          <div className="start-row">
            <button className="start-continue" onClick={() => open(active.id)} disabled={busy}>
              <span className="sc-ic"><Icon name="map" size={26} /></span>
              <span className="sc-txt"><small>Продолжить</small><b>{active.name}</b><em>Обновлён {when(active.updated)} · событий: {active.events}</em></span>
              <Icon name="chevR" size={22} />
            </button>
          </div>
        )}

        <h3 className="start-h3">Новый проект из шаблона</h3>
        {tpls === null ? (
          <p className="muted">Загрузка…</p>
        ) : (
          <div className="start-grid">
            {active && !saveMode && (
              <div className="start-card save-tpl" role="button" tabIndex={0} onClick={() => { setSaveName(store.state.project.name); setSaveMode(true); }} onKeyDown={(e) => { if (e.key === 'Enter') { setSaveName(store.state.project.name); setSaveMode(true); } }}>
                <h4><Icon name="save" size={17} /> Сохранить текущий как шаблон</h4>
                <div className="sc-meta">«{active.name}» без изменений станет основой для новых проектов</div>
              </div>
            )}
            {saveMode && (
              <div className="start-card on">
                <input
                  autoFocus
                  className="sc-rename"
                  value={saveName}
                  aria-label="Название шаблона"
                  onChange={(e) => setSaveName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') doSaveTpl(); if (e.key === 'Escape') setSaveMode(false); }}
                  placeholder="Название шаблона"
                />
                <div className="sc-acts">
                  <button className="btn primary" style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }} disabled={busy || !saveName.trim()} onClick={doSaveTpl}>Сохранить</button>
                  <button className="btn" style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }} onClick={() => setSaveMode(false)}>Отмена</button>
                </div>
              </div>
            )}
            {tpls.map((t) => (
              <div
                key={t.id}
                className="start-card"
                role="button"
                tabIndex={0}
                onClick={() => create(t)}
                onKeyDown={(e) => { if (e.key === 'Enter') create(t); }}
              >
                {editTpl === t.id ? (
                  <input
                    autoFocus
                    className="sc-rename"
                    value={editTplName}
                    aria-label="Название шаблона"
                    onChange={(e) => setEditTplName(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={commitTplRename}
                    onKeyDown={(e) => { if (e.key === 'Enter') commitTplRename(); if (e.key === 'Escape') setEditTpl(null); }}
                  />
                ) : (
                  <h4>{t.name}{t.builtin && <span className="sc-cur">встроенный</span>}</h4>
                )}
                <div className="sc-meta">{t.builtin ? 'Стандартный шаблон приложения' : `Сохранён ${when(t.updated)}`}</div>
                {!t.builtin && (
                  <div className="sc-acts" onClick={(e) => e.stopPropagation()}>
                    <button title="Переименовать" onClick={() => { setEditTpl(t.id); setEditTplName(t.name); }}><Icon name="edit" size={16} /></button>
                    <button className="del" title="Удалить" onClick={() => dropTpl(t)}><Icon name="trash" size={16} /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <h3 className="start-h3">Все проекты</h3>
        {list === null ? (
          <p className="muted">Загрузка…</p>
        ) : !list.length ? (
          <p className="muted">Проектов пока нет — создайте новый из шаблона.</p>
        ) : (
          <div className="start-grid">
            {list.map((m) => (
              <div
                key={m.id}
                className={'start-card' + (m.id === cur ? ' on' : '')}
                role="button"
                tabIndex={0}
                onClick={() => open(m.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') open(m.id); }}
              >
                {editId === m.id ? (
                  <input
                    autoFocus
                    className="sc-rename"
                    value={editName}
                    aria-label="Название проекта"
                    onChange={(e) => setEditName(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={commitRename}
                    onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditId(null); }}
                  />
                ) : (
                  <h4>{m.name}{m.id === cur && <span className="sc-cur">текущий</span>}</h4>
                )}
                <div className="sc-meta">Обновлён {when(m.updated)}<br />Событий: {m.events} · Меток: {m.items}</div>
                <div className="sc-acts" onClick={(e) => e.stopPropagation()}>
                  <button title="Переименовать" onClick={() => { setEditId(m.id); setEditName(m.name); }}><Icon name="edit" size={16} /></button>
                  <button className="del" title="Удалить" onClick={() => drop(m)}><Icon name="trash" size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="credit">Андрей Курилов · 2026</p>
      </div>
    </div>
  );
}
