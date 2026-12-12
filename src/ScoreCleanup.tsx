import { useState } from 'react';
import { hasCleanupBackup, keepBestTimes, undoScoreCleanup, type TimedGame } from './mario/scoreCleanup.ts';

export default function ScoreCleanup({ kind, onChange, hasRecords = true }: { kind: TimedGame; onChange: () => void; hasRecords?: boolean }) {
  const [message, setMessage] = useState('');
  const canUndo = hasCleanupBackup(kind);
  if (!hasRecords && !canUndo && !message) return null;
  return <div className="score-cleanup">
    {hasRecords && <button className="back-btn" onClick={() => {
      if (!window.confirm('Keep only the fastest time for each setup? You can restore removed times and replays with Undo cleanup. Your points will not change.')) return;
      const result = keepBestTimes(kind);
      setMessage(result.ok ? `${result.removed} ${result.removed === 1 ? 'time' : 'times'} removed. Your points are unchanged.` : 'Could not tidy scores. Check this device’s storage.');
      onChange();
    }}>Keep best per setup</button>}
    {canUndo && <button className="back-btn" onClick={() => {
      setMessage(undoScoreCleanup(kind) ? 'Removed times restored. New records are kept too.' : 'Restore could not be completed. Your backup is still available.');
      onChange();
    }}>Undo cleanup</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
