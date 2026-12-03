import type { Session, StatDef, StatValue, WorldDef } from '../core/types';
import { fmtNum } from '../core/state';

function StatRow({ def, value }: { def: StatDef; value: StatValue }) {
  if (def.display === 'bar' && typeof value === 'number') {
    const min = def.min ?? 0;
    const max = def.max ?? 100;
    const pct = Math.max(0, Math.min(100, ((value - min) / (max - min || 1)) * 100));
    const level = def.inverse ? (pct >= 70 ? 'bad' : pct >= 40 ? 'mid' : 'good') : pct < 25 ? 'bad' : pct < 50 ? 'mid' : 'good';
    return (
      <div className="stat stat-bar" data-testid={`stat-${def.key}`}>
        <div className="stat-line">
          <span>{def.key}</span>
          <b>
            {fmtNum(value)}
            {def.unit ?? ''}
          </b>
        </div>
        <div className="bar">
          <div className={`bar-fill bar-${level}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }
  return (
    <div className="stat stat-num" data-testid={`stat-${def.key}`}>
      <span>{def.key}</span>
      <b className={typeof value === 'number' && value < 0 ? 'neg' : ''}>
        {typeof value === 'number' ? fmtNum(value) : String(value)}
        {typeof value === 'number' ? (def.unit ?? '') : ''}
      </b>
    </div>
  );
}

export function StatusPanel({ session, world }: { session: Session; world: WorldDef }) {
  const { state } = session;
  const known = new Set(world.stats.map((d) => d.key));
  const extra = Object.entries(state.stats).filter(([k]) => !known.has(k));
  const bars = world.stats.filter((d) => d.display === 'bar' && d.key in state.stats);
  const nums = world.stats.filter((d) => d.display !== 'bar' && d.key in state.stats);
  const rels = Object.entries(state.relationships).sort((a, b) => b[1].value - a[1].value);
  const flags = Object.entries(state.flags).filter(([k]) => !k.startsWith('_'));

  return (
    <div className="status" data-testid="status-panel">
      <div className="status-date">
        <span>📅 {state.date}</span>
        {session.generation > 1 && <span className="tag">第 {session.generation} 代</span>}
      </div>

      {(nums.length > 0 || extra.length > 0) && (
        <div className="stat-grid">
          {nums.map((d) => (
            <StatRow key={d.key} def={d} value={state.stats[d.key]} />
          ))}
          {extra.map(([k, v]) => (
            <StatRow key={k} def={{ key: k, display: typeof v === 'number' ? 'number' : 'text', initial: v }} value={v} />
          ))}
        </div>
      )}
      {bars.length > 0 && (
        <div className="stat-bars">
          {bars.map((d) => (
            <StatRow key={d.key} def={d} value={state.stats[d.key]} />
          ))}
        </div>
      )}

      {rels.length > 0 && (
        <section className="status-section">
          <h3>人物关系</h3>
          <ul className="rel-list">
            {rels.map(([name, r]) => (
              <li key={name} className="rel" data-testid="relationship">
                <div className="rel-head">
                  <span className="rel-name">{name}</span>
                  {r.note && <span className="rel-note">{r.note}</span>}
                  <b className={r.value < 0 ? 'neg' : r.value >= 50 ? 'pos' : ''}>{r.value > 0 ? `+${r.value}` : r.value}</b>
                </div>
                <div className="rel-bar">
                  <div className={`rel-fill ${r.value < 0 ? 'rel-neg' : ''}`} style={r.value < 0 ? { right: '50%', width: `${Math.abs(r.value) / 2}%` } : { left: '50%', width: `${r.value / 2}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {flags.length > 0 && (
        <section className="status-section">
          <h3>档案与物品</h3>
          <div className="flag-list">
            {flags.map(([k, v]) => (
              <span key={k} className="flag" data-testid="flag">
                {v === true ? `◆ ${k}` : (
                  <>
                    <small>{k}</small> {String(v)}
                  </>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      {session.summary && (
        <section className="status-section">
          <h3>前情提要</h3>
          <p className="summary-text">{session.summary}</p>
        </section>
      )}
    </div>
  );
}
