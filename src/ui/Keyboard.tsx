import { useState } from 'react';
import { Icon } from './Icon';

const RU = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'];
const EN = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const NUM = '1234567890';

interface Props { onType: (s: string) => void; onBackspace: () => void; onClear: () => void; onDone: () => void }

/** экранная клавиатура для киоска (русская / английская) */
export function Keyboard({ onType, onBackspace, onClear, onDone }: Props) {
  const [lang, setLang] = useState<'ru' | 'en'>('ru');
  const [caps, setCaps] = useState(false);
  const rows = lang === 'ru' ? RU : EN;
  const ch = (c: string) => (caps ? c.toUpperCase() : c);
  return (
    <div className="kb" onPointerDown={(e) => e.preventDefault()}>
      <div className="kb-row">{NUM.split('').map((c) => <button key={c} onClick={() => onType(c)}>{c}</button>)}</div>
      {rows.map((r, i) => (
        <div className="kb-row" key={i}>
          {i === 2 && <button className={'kb-wide' + (caps ? ' on' : '')} aria-label="Заглавные" onClick={() => setCaps(!caps)}>⇧</button>}
          {r.split('').map((c) => <button key={c} onClick={() => onType(ch(c))}>{ch(c)}</button>)}
          {i === 2 && <button className="kb-wide" aria-label="Стереть" onClick={onBackspace}><Icon name="backspace" size={22} /></button>}
        </div>
      ))}
      <div className="kb-row">
        <button className="kb-wide" onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}>{lang === 'ru' ? 'RU' : 'EN'}</button>
        <button onClick={() => onType('-')}>-</button>
        <button className="kb-space" onClick={() => onType(' ')}>пробел</button>
        <button onClick={() => onType('.')}>.</button>
        <button className="kb-wide" onClick={onClear}>Сброс</button>
        <button className="kb-wide kb-done" onClick={onDone}>Готово</button>
      </div>
    </div>
  );
}
