import { getOrderTimes, ORDER_RULES, orderUsesSharedPool, orderTimeKey } from './mario/gameOrder.ts';
import ReplayViewer from './ReplayViewer.tsx';
import { useState } from 'react';
import ScoreCleanup from './ScoreCleanup.tsx';

export default function OrderLeaderboards() {
  const [, refresh] = useState(0);
  const records = getOrderTimes();
  const keyFor = orderTimeKey;
  return <section><h3>Game Order · fastest times</h3>
    {!records.length ? <p>Finish Game Order to set a record.</p> : <>
      <p>Your fastest 5 times for each setup.</p>
      <details><summary>About these times</summary><p>Times are grouped by challenge and tile count. Older game rules have separate tables. Tap Replay to watch a saved run.</p></details>
    </>}
    <ScoreCleanup kind="order" hasRecords={records.length > 0} onChange={() => refresh(value => value + 1)} />
    {[...new Set(records.map(keyFor))].map(key => {
      const group = records.filter(item => keyFor(item) === key).sort((a, b) => a.elapsedMs - b.elapsedMs || a.attempts - b.attempts);
      const first = group[0];
      return <section className="order-leaderboard" key={key}><h4>{!orderUsesSharedPool(first.ruleset) ? `${({ explorer: 'Rookie', scientist: 'Pro', professor: 'Legend' })[first.difficulty]} · ` : ''}{ORDER_RULES[first.challenge].label} · {first.tiles} tiles · {first.ruleset ?? 'Legacy'}</h4><ol>{group.slice(0, 5).map(item => <li key={item.id}><span>{item.player}</span><strong>{(item.elapsedMs / 1000).toFixed(1)}s</strong><ReplayViewer replay={item.replay} /></li>)}</ol></section>;
    })}
  </section>;
}
