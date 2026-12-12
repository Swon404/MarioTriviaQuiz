import { getPairTimes, pairTimeKey, type PairTime } from './mario/pairTimes.ts';
import { ICON_PAIRS } from './mario/pairCatalog.ts';
import ReplayViewer from './ReplayViewer.tsx';
import { useState } from 'react';
import ScoreCleanup from './ScoreCleanup.tsx';

export function PairTimeList({ records, currentId }: { records: PairTime[]; currentId?: string }) {
  return records.length ? <ol>{records.map(item => <li key={item.id} className={item.id === currentId ? 'current-time' : undefined}><span>{item.player}{item.target && <small>{ICON_PAIRS.find(pair => pair.id === item.target)?.name ?? item.target}</small>}{item.id === currentId && <small>This run</small>}</span><strong>{(item.elapsedMs / 1000).toFixed(1)}s</strong><ReplayViewer replay={item.replay} /></li>)}</ol> : <p>No times yet for these settings.</p>;
}
export default function PairLeaderboards() {
  const [, refresh] = useState(0);
  const records = getPairTimes();
  return <section><h3>Match &amp; Hunt · fastest times</h3>
    {!records.length ? <p>Finish a timed Hunt or Time Trial round to set a record.</p> : <>
      <p>Your fastest 5 times for each setup.</p>
      <details><summary>About these times</summary><p>First attempts only—no Shroomer or practice runs. Different targets count together when the settings match. Tap Replay to watch a saved run.</p></details>
    </>}
    <ScoreCleanup kind="pairs" hasRecords={records.length > 0} onChange={() => refresh(value => value + 1)} />
    {[...new Set(records.map(pairTimeKey))].map(key => {
      const group = records.filter(item => pairTimeKey(item) === key).sort((a, b) => a.elapsedMs - b.elapsedMs || a.moves - b.moves);
      const first = group[0];
      return <section className="order-leaderboard" key={key}><h4>{first.variant === 'hunt' ? 'Hunt' : 'Time Trial'} · {first.pairs} pairs</h4><p>{first.target ? `All targets · unlock after ${first.unlockPairs} pairs` : `Find ${first.goal} pairs`} · {first.ruleset}</p><PairTimeList records={group.slice(0, 5)} /></section>;
    })}
  </section>;
}
