import { useMemo } from 'react';
import { qrPath } from '../core/qr';

export function Qr({ text, color = '#0B3F8F', bg = '#fff', size, className }: { text: string; color?: string; bg?: string; size?: number | string; className?: string }) {
  const q = useMemo(() => { try { return qrPath(text); } catch { return null; } }, [text]);
  if (!q) return <div className={className} style={{ width: size, height: size, display: 'grid', placeItems: 'center', background: bg, color: '#b3302a', fontSize: 12, textAlign: 'center', padding: 8 }}>Ссылка слишком длинная для QR</div>;
  const pad = 2;
  return (
    <svg className={className} width={size} height={size} viewBox={`${-pad} ${-pad} ${q.size + pad * 2} ${q.size + pad * 2}`} role="img" aria-label={'QR-код: ' + text} shapeRendering="crispEdges">
      <rect x={-pad} y={-pad} width={q.size + pad * 2} height={q.size + pad * 2} fill={bg} />
      <path d={q.d} fill={color} />
    </svg>
  );
}
