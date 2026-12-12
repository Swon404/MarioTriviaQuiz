import { expect, test } from '@playwright/test';
import { getRank, getNextRank, playerProgress, RANKS, MILESTONES } from '../src/mario/scoring.ts';

const RESULTS = 'mariotrivia_results_v1';
const LIFETIME = 'mariotrivia_lifetime_v1';
const PROFILE = 'mariotrivia_profile_v1';
const sample = { id: 'original', player: 'Ada', topic: 'mixed', difficulty: 'explorer', correct: 1, total: 1, points: 100, bestStreak: 7, elapsedMs: 1000, completedAt: '2026-10-04T10:00:00Z' };

test('quicker progression unlocks at the agreed boundaries without downgrading earned ranks or milestones', () => {
  const thresholds = [0, 20, 60, 120, 240, 400];
  for (let index = 1; index < thresholds.length; index++) {
    expect(getRank(thresholds[index] - 1).name).toBe(RANKS[index - 1].name);
    expect(getNextRank(thresholds[index] - 1)?.minEP).toBe(thresholds[index]);
    expect(getRank(thresholds[index]).name).toBe(RANKS[index].name);
  }
  expect(getRank(0).name).toBe('Rookie Racer');
  expect(getNextRank(400)).toBeNull();
  for (const [points, milestones] of [[99, [false, false]], [100, [true, false]], [499, [true, false]], [500, [true, true]]] as const) {
    const record = Object.freeze({ ...sample, points });
    const progress = playerProgress([record], 'Ada');
    expect(progress.totalEP).toBe(points);
    expect(progress.milestoneUnlocks.slice(5, 7)).toEqual(milestones);
    expect(progress.bestStreak).toBe(7);
    expect(progress.milestoneUnlocks[7]).toBe(true);
  }
  expect(MILESTONES[5].description).toBe('Earn 100 points');
  expect(MILESTONES[6].description).toBe('Earn 500 points');
  const earlier = [0, 50, 150, 300, 500, 800];
  const regressions = Array.from({ length: 2001 }, (_, points) => points).filter(points => {
    const oldRank = earlier.filter(value => points >= value).length - 1;
    const newRank = RANKS.findIndex(rank => rank.name === getRank(points).name);
    const milestones = playerProgress([{ ...sample, points }], 'Ada').milestoneUnlocks;
    return newRank < oldRank || (points >= 500 && !milestones[5]) || (points >= 2000 && !milestones[6]);
  });
  expect(regressions).toEqual([]);
});

test('Lifetime migrates old results and preserves points, streak and milestones beyond 200 games', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(({ sample, RESULTS, PROFILE }) => {
    localStorage.setItem(PROFILE, 'Ada');
    localStorage.setItem(RESULTS, JSON.stringify(Array.from({ length: 200 }, (_, index) => index === 0 ? sample : { ...sample, id: `old-${index}`, points: 1, correct: 0, bestStreak: 0 }).reverse()));
  }, { sample, RESULTS, PROFILE });
  await page.reload();
  await expect(page.getByText('299 points', { exact: true })).toBeVisible();
  const state = await page.evaluate(async ({ sample, RESULTS, LIFETIME }) => {
    const path = '/MarioTriviaQuiz/src/mario/storage.ts';
    const { saveResult } = await import(path);
    saveResult({ ...sample, id: 'new', points: 1, bestStreak: 0, correct: 0 });
    saveResult({ ...sample, points: 99999 }); // old ID has already been awarded
    saveResult({ ...sample, id: 'new', points: 99999 });
    return { recent: JSON.parse(localStorage.getItem(RESULTS)!), lifetime: JSON.parse(localStorage.getItem(LIFETIME)!) };
  }, { sample, RESULTS, LIFETIME });
  expect(state.recent).toHaveLength(201);
  expect(state.recent.some((result: { id: string }) => result.id === 'original')).toBe(true);
  expect(state.lifetime).toHaveLength(201);
  expect(state.lifetime[0]).not.toHaveProperty('elapsedMs');
  await page.reload();
  await expect(page.getByText('300 points', { exact: true })).toBeVisible();
  await expect(page.getByText('Castle Champion', { exact: true })).toBeVisible();
  await expect(page.getByText('🔥 Best streak: 7', { exact: true })).toBeVisible();
  await expect(page.getByText('🏆 201 games', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /milestones/ }).click();
  await expect(page.locator('.milestone-done').filter({ hasText: 'Perfect Game' })).toHaveCount(1);
  await expect(page.locator('.milestone-done').filter({ hasText: 'Rising Star' })).toContainText('Earn 100 points');
  await expect(page.locator('.milestone-locked').filter({ hasText: 'Super Star' })).toContainText('Earn 500 points');
});

test('Shared results preserve both players awards and Player 2 perfect-game milestone', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async ({ sample, PROFILE }) => {
    const path = '/MarioTriviaQuiz/src/mario/storage.ts';
    const { saveResult } = await import(path);
    const result = { ...sample, points: 5, correct: 1, total: 2, bestStreak: 1, opponent: 'Ben', opponentPoints: 20, opponentCorrect: 2, opponentBestStreak: 2, format: 'two-player' };
    saveResult(result);
    saveResult(result);
    localStorage.setItem(PROFILE, 'Ben');
  }, { sample, PROFILE });
  await page.reload();
  await expect(page.getByText('20 points', { exact: true })).toBeVisible();
  await expect(page.getByText('🏆 1 game', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /milestones/ }).click();
  await expect(page.locator('.milestone-done').filter({ hasText: 'Perfect Game' })).toHaveCount(1);
  await page.evaluate(key => localStorage.setItem(key, 'Ada'), PROFILE);
  await page.reload();
  await expect(page.getByText('5 points', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /milestones/ }).click();
  await expect(page.locator('.milestone-locked').filter({ hasText: 'Perfect Game' })).toHaveCount(1);
});

test('Damaged lifetime records are preserved, with recoverable results and a warning', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(({ sample, RESULTS, LIFETIME, PROFILE }) => {
    localStorage.setItem(PROFILE, 'Ada');
    localStorage.setItem(RESULTS, JSON.stringify([sample]));
    localStorage.setItem(LIFETIME, '{damaged');
  }, { sample, RESULTS, LIFETIME, PROFILE });
  await page.reload();
  await expect(page.getByText('100 points', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  expect(await page.evaluate(key => localStorage.getItem(key), LIFETIME)).toBe('{damaged');
  await page.evaluate(async sample => {
    const path = '/MarioTriviaQuiz/src/mario/storage.ts';
    const { saveResult } = await import(path);
    saveResult({ ...sample, id: 'another', points: 10 });
  }, sample);
  await page.reload();
  await expect(page.getByText('110 points', { exact: true })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), LIFETIME)).toBe('{damaged');
});

test('Full storage retains awards in the tab and retries persistence when storage recovers', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(key => localStorage.setItem(key, 'Ada'), PROFILE);
  await page.reload();
  await page.evaluate(async sample => {
    const path = '/MarioTriviaQuiz/src/mario/storage.ts';
    const { saveResult } = await import(path);
    const original = Storage.prototype.setItem;
    (window as typeof window & { restoreStorage?: () => void }).restoreStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    saveResult(sample);
    saveResult(sample);
  }, sample);
  await page.getByRole('button', { name: 'Voice Settings' }).click();
  await expect(page.getByRole('alert')).toContainText('Keep this tab open');
  await expect(page.getByText('100 points', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    (window as typeof window & { restoreStorage?: () => void }).restoreStorage!();
    const path = '/MarioTriviaQuiz/src/mario/lifetimeProgress.ts';
    const { lifetimeProgress } = await import(path);
    lifetimeProgress([], 'Ada');
  });

  await page.reload();
  await expect(page.getByText('100 points', { exact: true })).toBeVisible();
  await expect(page.getByText('🏆 1 game', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('failed result and championship writes retry without duplicating awards', async ({ page }) => {
    await page.goto('./');
    const result = await page.evaluate(async sample => {
      const path = '/MarioTriviaQuiz/src/mario/storage.ts';
      const { saveResult, saveChampionshipResult, retryPendingResults } = await import(path);
      const original = Storage.prototype.setItem;
      const championship = { id: 'champ', player: 'Ada', topic: 'mixed', difficulty: 'explorer', size: 'quick', games: [], points: 2, completedAt: sample.completedAt };
      try {
        Storage.prototype.setItem = function (key, value) {
          if (key === 'mariotrivia_results_v1' || key === 'mariotrivia_championships_v1') throw new DOMException('Full', 'QuotaExceededError');
          return original.call(this, key, value);
        };
        saveResult(sample);
        saveResult({ ...sample, points: 999 });
        saveChampionshipResult(championship);
      } finally { Storage.prototype.setItem = original; }
      const retried = retryPendingResults();
      saveResult(sample);
      saveChampionshipResult(championship);
      return { retried, results: JSON.parse(localStorage.getItem('mariotrivia_results_v1')!), championships: JSON.parse(localStorage.getItem('mariotrivia_championships_v1')!), lifetime: JSON.parse(localStorage.getItem('mariotrivia_lifetime_v1')!) };
    }, sample);
    expect(result.retried).toBe(true);
    expect(result.results).toHaveLength(1);
    expect(result.results[0].points).toBe(100);
    expect(result.championships).toHaveLength(1);
    expect(result.lifetime).toHaveLength(1);
});

test('damaged scores are preserved while other leaderboard writes can succeed', async ({ page }) => {
  await page.goto('./');
  const state = await page.evaluate(async sample => {
    const path = '/MarioTriviaQuiz/src/mario/storage.ts';
    const { saveResult, saveChampionshipResult, retryPendingResults, pendingScoreStorageProblem } = await import(path);
    localStorage.setItem('mariotrivia_results_v1', '{damaged');
    saveResult(sample);
    saveChampionshipResult({ id: 'champ', player: 'Ada', topic: 'mixed', difficulty: 'explorer', size: 'quick', games: [], points: 2, completedAt: sample.completedAt });
    const damaged = localStorage.getItem('mariotrivia_results_v1');
    const championships = JSON.parse(localStorage.getItem('mariotrivia_championships_v1')!);
    const warning = pendingScoreStorageProblem();
    localStorage.setItem('mariotrivia_results_v1', '[]');
    retryPendingResults();
    return { damaged, championships, warning, remaining: pendingScoreStorageProblem(), results: JSON.parse(localStorage.getItem('mariotrivia_results_v1')!) };
  }, sample);
  expect(state.damaged).toBe('{damaged');
  expect(state.championships).toHaveLength(1);
  expect(state.warning).toBe(true);
  expect(state.remaining).toBe(false);
  expect(state.results).toHaveLength(1);
});
