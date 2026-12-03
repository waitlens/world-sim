import { useMemo, useState } from 'react';
import type { MapDef } from '../core/types';
import { project } from '../worlds/ww2map';

interface Props {
  map: MapDef;
  provinces: Record<string, string>;
  playerOwner?: string;
  /** 点击「进攻」时把指令填入输入框 */
  onCommand?: (text: string) => void;
}

interface Shape {
  id: string;
  name: string;
  paths: string[];
  label: [number, number];
  showLabel: boolean;
}

function area(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function centroid(pts: [number, number][]): [number, number] {
  let x = 0;
  let y = 0;
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const f = x1 * y2 - x2 * y1;
    x += (x1 + x2) * f;
    y += (y1 + y2) * f;
    a += f;
  }
  if (Math.abs(a) < 1e-6) return pts[0];
  return [x / (3 * a), y / (3 * a)];
}

const FONT = 19;

export function MapView({ map, provinces, playerOwner, onCommand }: Props) {
  const [selected, setSelected] = useState<string | null>(null);

  const shapes = useMemo<Shape[]>(
    () =>
      map.regions.map((r) => {
        const polys = r.polys.map((p) => p.map((pt) => project(pt, map.width, map.height)));
        const main = polys[0];
        return {
          id: r.id,
          name: r.name,
          paths: polys.map((p) => p.map(([x, y]) => `${x},${y}`).join(' ')),
          label: r.label ? project(r.label, map.width, map.height) : centroid(main),
          showLabel: area(main) > r.name.length * FONT * FONT * 3.2,
        };
      }),
    [map],
  );

  const owners = useMemo(() => new Map(map.owners.map((o) => [o.id, o])), [map]);
  const ownerOf = (id: string) => owners.get(provinces[id] ?? map.regions.find((r) => r.id === id)?.owner ?? '') ?? map.owners[map.owners.length - 1];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of map.regions) {
      const o = provinces[r.id] ?? r.owner;
      c[o] = (c[o] ?? 0) + 1;
    }
    return c;
  }, [map, provinces]);

  const sel = selected ? shapes.find((s) => s.id === selected) : null;
  const selOwner = sel ? ownerOf(sel.id) : null;

  return (
    <div className="map" data-testid="map">
      <svg viewBox={`0 0 ${map.width} ${map.height}`} className="map-svg" role="img" aria-label="战略地图">
        <defs>
          <linearGradient id="sea" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#10243d" />
            <stop offset="1" stopColor="#0a1626" />
          </linearGradient>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={map.width} height={map.height} fill="url(#sea)" />
        <rect width={map.width} height={map.height} fill="url(#grid)" />
        {shapes.map((s) => {
          const o = ownerOf(s.id);
          const mine = o.id === playerOwner;
          return (
            <g key={s.id} className={`region ${selected === s.id ? 'region-selected' : ''} ${mine ? 'region-mine' : ''}`} onClick={() => setSelected(selected === s.id ? null : s.id)}>
              {s.paths.map((d, i) => (
                <polygon key={i} points={d} fill={o.color} data-region={i === 0 ? s.id : undefined} data-owner={o.id}>
                  <title>
                    {s.name}（{o.name}）
                  </title>
                </polygon>
              ))}
            </g>
          );
        })}
        {shapes.map(
          (s) =>
            s.showLabel && (
              <text key={s.id} x={s.label[0]} y={s.label[1]} className="map-label" fontSize={FONT} textAnchor="middle" dominantBaseline="middle">
                {s.name}
              </text>
            ),
        )}
      </svg>

      <div className="map-info" data-testid="map-info">
        {sel && selOwner ? (
          <>
            <span className="legend-dot" style={{ background: selOwner.color }} />
            <strong>{sel.name}</strong>
            <span className="muted">归属：{selOwner.name}</span>
            {onCommand && selOwner.id !== playerOwner && (
              <button className="btn btn-sm btn-primary" onClick={() => onCommand(`进攻 ${sel.name}`)} data-testid="map-attack">
                填入「进攻」
              </button>
            )}
          </>
        ) : (
          <span className="muted">点按地图上的地区查看归属</span>
        )}
      </div>

      <div className="map-legend" data-testid="map-legend">
        {map.owners.map((o) => (
          <span key={o.id} className={`legend-item ${o.id === playerOwner ? 'legend-me' : ''}`}>
            <span className="legend-dot" style={{ background: o.color }} />
            {o.name}
            {o.offMap && !counts[o.id] ? <small>地图外</small> : <small>{counts[o.id] ?? 0}</small>}
          </span>
        ))}
      </div>
    </div>
  );
}
