import { expect, test } from '@playwright/test';
import { QUESTIONS } from '../src/mario/questions.ts';
import { MARIO_TIMELINE } from '../src/mario/rounds.ts';

test.use({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });

test('shared Hunt keeps the active player visible and changes after a miss', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Match & Hunt' }).click();
  await page.locator('.setup-settings > summary').click();
  await page.getByRole('button', { name: 'Two Players', exact: true }).click();
  await page.getByLabel('Player name', { exact: true }).fill('Dad');
  await page.getByLabel('Player 2 name').fill('Blaize');
  await page.getByRole('button', { name: 'Start!', exact: true }).click();
  const banner = page.locator('.pair-active-turn');
  await expect(banner).toContainText("Dad's turn");
  const ids = await page.locator('.pair-card[data-kind="icon"]').evaluateAll(cards => cards.map(card => card.getAttribute('data-pair-id')!));
  await page.locator(`.pair-card[data-pair-id="${ids[0]}"][data-kind="icon"]`).click();
  await page.locator(`.pair-card[data-pair-id="${ids[1]}"][data-kind="word"]`).click();
  await expect(banner).toContainText("Blaize's turn");
  await page.locator('.pair-card').last().scrollIntoViewIfNeeded();
  const box = await banner.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(740);
  await page.locator(`.pair-card[data-pair-id="${ids[2]}"][data-kind="icon"]`).click();
  await page.locator(`.pair-card[data-pair-id="${ids[2]}"][data-kind="word"]`).click();
  await expect(banner).toContainText("Blaize's turn");
});

test('Game Order explains when a saved phone time is outside the Top 5', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mariotrivia_order_times_v1', JSON.stringify(Array.from({ length: 5 }, (_, i) => ({
      id: `fast-${i}`, player: 'Fast', difficulty: 'explorer', challenge: 'easy', tiles: 4,
      ruleset: 'order-v3', elapsedMs: i + 1, attempts: 1, completedAt: '2026-01-01T00:00:00Z',
    }))));
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Game Order' }).click();
  await page.getByRole('button', { name: 'Start!', exact: true }).click();
  await page.getByRole('button', { name: 'Start Timer', exact: true }).click();
  const board = page.locator('[data-board="order"]');
  await expect(board).toBeVisible();
  const titles = await board.locator('button > span').allTextContents();
  const sorted = [...titles].sort((a, b) => MARIO_TIMELINE.find(game => game.title === a)!.year - MARIO_TIMELINE.find(game => game.title === b)!.year);
  for (let i = 0; i < sorted.length; i++) {
    const other = titles.indexOf(sorted[i]);
    if (i === other) continue;
    await board.locator('button').nth(i).click();
    await board.locator('button').nth(other).click();
    [titles[i], titles[other]] = [titles[other], titles[i]];
  }
  await page.getByRole('button', { name: 'Check order' }).click();
  await expect(page.getByText('Time saved. Outside the Top 5', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mariotrivia_order_times_v1')!).length)).toBe(6);
});

test('Game Order preserves old scores and saves a time without its replay when storage is full', async ({ page }) => {
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const path = '/MarioTriviaQuiz/src/mario/gameOrder.ts';
    const { saveOrderTime, getOrderTimes } = await import(path);
    const old = { id: 'old', player: 'Dad', difficulty: 'explorer', challenge: 'easy', tiles: 4, ruleset: 'order-v3', elapsedMs: 1000, attempts: 1, completedAt: '2026-01-01' };
    localStorage.setItem('mariotrivia_order_times_v1', JSON.stringify([old]));
    const setItem = Storage.prototype.setItem;
    let saved: boolean;
    try {
      Storage.prototype.setItem = function (key, value) {
        if (key === 'mariotrivia_order_times_v1' && JSON.parse(value)[0].replay) throw new DOMException('Full', 'QuotaExceededError');
        return setItem.call(this, key, value);
      };
      saved = saveOrderTime({ ...old, id: 'new', elapsedMs: 2000, replay: { version: 1, kind: 'order', title: 'Run', frames: [] } });
    } finally { Storage.prototype.setItem = setItem; }
    return { saved, records: getOrderTimes() };
  });
  expect(result.saved).toBe(true);
  expect(result.records.map((item: { id: string }) => item.id)).toEqual(['new', 'old']);
  expect(result.records[0].replay).toBeUndefined();
});

test('empty high scores uses short prompts without replay explanations or cleanup buttons', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.goto('./');
  await page.getByRole('button', { name: 'High Scores' }).click();
  await expect(page.getByText('Fastest times on this device and online', { exact: true })).toBeVisible();
  await expect(page.getByText('Finish a timed Hunt or Time Trial round to set a record.', { exact: true })).toBeVisible();
  await expect(page.getByText('Finish Game Order to set a record.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep best per setup' })).toHaveCount(0);
  await expect(page.getByText('About these times', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Replay is available for newly recorded rounds', { exact: false })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('heading', { name: 'Match & Hunt · fastest times' }).locator('..').screenshot({ path: test.info().outputPath('short-empty-scores.png') });
});

test('score details stay optional and Undo remains available when only a cleanup backup exists', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.goto('./');
  await page.evaluate(() => {
    const item = { id: 'saved-before-cleanup', player: 'Dad', difficulty: 'explorer', challenge: 'easy', tiles: 4, ruleset: 'order-v3', elapsedMs: 12000, attempts: 1, completedAt: '2026-11-14T12:00:00Z' };
    localStorage.setItem('mariotrivia_order_times_v1_cleanup_backup', JSON.stringify([item]));
  });
  await page.getByRole('button', { name: 'High Scores' }).click();
  const section = page.getByRole('heading', { name: 'Game Order · fastest times' }).locator('..');
  await expect(section.getByRole('button', { name: 'Keep best per setup' })).toHaveCount(0);
  await section.getByRole('button', { name: 'Undo cleanup' }).click();
  await expect(section.locator('li')).toContainText('Dad');
  await expect(section.locator('li')).toContainText('12.0s');
  await expect(section.getByText('Your fastest 5 times for each setup.', { exact: true })).toBeVisible();
  await expect(section.locator('details')).not.toHaveAttribute('open', '');
  await expect(section.getByText('Times are grouped by challenge and tile count.', { exact: false })).not.toBeVisible();
  await section.getByText('About these times', { exact: true }).click();
  await expect(section.getByText('Times are grouped by challenge and tile count.', { exact: false })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Keep best per setup' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mariotrivia_order_times_v1')!)[0].id)).toBe('saved-before-cleanup');
});

test('remove all local times confirms and clears timed records and backups without touching other progress', async ({ page }) => {
  await page.route('https://*.supabase.co/**', route => route.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.goto('./');
  const saved = await page.evaluate(() => {
    const order = { id: 'order', player: 'Dad', difficulty: 'explorer', challenge: 'easy', tiles: 4, ruleset: 'order-v3', elapsedMs: 12000, attempts: 1, completedAt: '2026-01-01', replay: { title: 'Order replay' } };
    const pair = { id: 'pair', player: 'Dad', difficulty: 'explorer', ruleset: 'pairs-v1', variant: 'time-trial', pairs: 12, goal: 5, target: null, unlockPairs: 0, elapsedMs: 13000, moves: 5, completedAt: '2026-01-01', replay: { title: 'Pair replay' } };
    const data: Record<string, string> = {
      mariotrivia_order_times_v1: JSON.stringify([order]),
      mariotrivia_pair_times_v1: JSON.stringify([pair]),
      mariotrivia_order_times_v1_cleanup_backup: JSON.stringify([order]),
      mariotrivia_pair_times_v1_cleanup_backup: JSON.stringify([pair]),
      mariotrivia_results_v1: JSON.stringify([{ id: 'quiz', player: 'Dad', correct: 1, total: 1 }]),
      mariotrivia_championships_v1: JSON.stringify([{ id: 'champ', player: 'Dad', points: 2, games: [] }]),
      mariotrivia_lifetime_v1: JSON.stringify([{ id: 'quiz', player: 'Dad', correct: 1, total: 1 }]),
      mushroom_online_queue_v1: JSON.stringify([{ run: 'waiting', kind: 'order' }]),
    };
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
    return data;
  });
  await page.getByRole('button', { name: 'High Scores' }).click();
  await expect(page.getByText('12.0s', { exact: true })).toBeVisible();
  await expect(page.getByText('13.0s', { exact: true })).toBeVisible();
  const remove = page.getByRole('button', { name: 'Remove all local times' });
  page.once('dialog', dialog => dialog.dismiss());
  await remove.click();
  expect(await page.evaluate(() => localStorage.getItem('mariotrivia_order_times_v1'))).toBe(saved.mariotrivia_order_times_v1);
  page.once('dialog', dialog => dialog.accept());
  await remove.click();
  await expect(page.getByText('All local timed records and replays removed.', { exact: false })).toBeVisible();
  await expect(page.getByText('12.0s', { exact: true })).toHaveCount(0);
  await expect(page.getByText('13.0s', { exact: true })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'High Scores' }).click();
  await expect(page.getByRole('button', { name: 'Undo cleanup' })).toHaveCount(0);
  const after = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])), Object.keys(saved));
  for (const key of Object.keys(saved)) {
    if (key.includes('_times_v1')) expect(after[key], key).toBeNull();
    else expect(after[key], key).toBe(saved[key]);
  }
});

test('remove all local times reports a storage failure and permits retry', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('mariotrivia_pair_times_v1', '[]');
    const remove = Storage.prototype.removeItem;
    (window as typeof window & { restoreRemove?: () => void }).restoreRemove = () => { Storage.prototype.removeItem = remove; };
    Storage.prototype.removeItem = function (key) {
      if (key === 'mariotrivia_pair_times_v1') throw new DOMException('Blocked', 'SecurityError');
      return remove.call(this, key);
    };
  });
  await page.getByRole('button', { name: 'High Scores' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove all local times' }).click();
  await expect(page.getByText('Some timed records could not be removed.', { exact: false })).toBeVisible();
  await page.evaluate(() => (window as typeof window & { restoreRemove?: () => void }).restoreRemove!());
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove all local times' }).click();
  await expect(page.getByText('All local timed records and replays removed.', { exact: false })).toBeVisible();
});

for (const game of ['Quiz Battle', 'Game Order', 'Match & Hunt', 'Clue Match Up', 'Clue Duel', 'Track Finder', 'Category Finder']) {
  test(`${game} has phone-sized controls and no horizontal overflow`, async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Play Games' }).click();
    await page.getByRole('button', { name: game, exact: false }).click();
    await expect(page.locator('.setup-settings')).not.toHaveAttribute('open', '');
    const start = await page.getByRole('button', { name: 'Start!', exact: true }).boundingBox();
    expect(start!.y + start!.height).toBeLessThanOrEqual(740);
    await page.locator('.setup-settings > summary').click();
    for (const stage of ['setup', 'play']) {
      if (stage === 'play') await page.getByRole('button', { name: 'Start!', exact: true }).click();
      const sizes = await page.locator('button:visible').evaluateAll(buttons => buttons.map(button => {
        const rect = button.getBoundingClientRect();
        return { label: button.textContent, width: rect.width, height: rect.height };
      }));
      expect(sizes.filter(size => size.width < 44 || size.height < 44), stage).toEqual([]);
      // Native controls can use a browser-specific default (including a serif
      // font in WebKit). Keep tiles and buttons in the game's readable font.
      const gameFont = await page.locator('.mario-app').evaluate(node => getComputedStyle(node).fontFamily);
      const controlFonts = await page.locator('button:visible, input:visible, select:visible, textarea:visible')
        .evaluateAll(nodes => [...new Set(nodes.map(node => getComputedStyle(node).fontFamily))]);
      expect(controlFonts, `${stage} control fonts`).toEqual([gameFont]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), stage).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath(`phone-${game.replaceAll(' ', '-')}.png`), fullPage: true });
  });
}

test('phone quiz keeps feedback and Next reachable, resets focus and scroll for three questions', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Quiz Battle' }).click();
  await page.getByRole('button', { name: 'Start!', exact: true }).click();
  for (let round = 0; round < 3; round++) {
    const prompt = await page.locator('.quiz-panel h1').innerText();
    const answer = QUESTIONS.find(question => question.prompt === prompt)!.answer;
    await page.locator('.answer-grid').getByText(answer, { exact: true }).click();
    await expect(page.locator('.feedback h2')).toBeFocused();
    await expect(page.locator('.feedback')).toContainText('Fun fact:');
    const next = page.getByRole('button', { name: 'Next question' });
    const bounds = await next.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(740);
    await next.click();
    await expect(page.locator('.quiz-panel h1')).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('.feedback-actions')).toHaveCount(0);
  }
});

test('phone timed Hunt keeps Next above the board and hides repeated instructions on the next go', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Match & Hunt' }).click();
  await page.locator('.setup-settings > summary').click();
  await page.getByRole('group', { name: 'Hunt timer' }).getByRole('button', { name: 'On' }).click();
  await page.getByRole('group', { name: 'Hunt target mode' }).getByRole('button', { name: 'Choose' }).click();
  await page.getByRole('group', { name: 'Target unlock' }).getByRole('button', { name: '0', exact: true }).click();
  const target = await page.getByLabel('Target name').inputValue();
  await page.getByRole('button', { name: 'Start!', exact: true }).click();
  for (let round = 0; round < 2; round++) {
    await expect(page.locator('.game-help')).toHaveCount(0);
    await expect(page.locator('.order-leaderboard details')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Match & Hunt Top 5' })).toBeVisible();
    await page.getByRole('button', { name: 'Start Timer', exact: true }).click();
    await page.locator(`.pair-card[data-pair-id="${target}"][data-kind="icon"]`).click();
    await page.locator(`.pair-card[data-pair-id="${target}"][data-kind="word"]`).click();
    const next = page.getByRole('button', { name: 'Next board' });
    const bounds = await next.boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(740);
    await next.click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('.pair-card')).toHaveCount(0);
    await expect(page.getByText('How to play', { exact: true })).toHaveCount(0);
  }
});

test('phone settings summary restores names, difficulty and matching rules after reload', async ({ page }) => {
  // This test checks restored settings, not real-time countdown scheduling.
  // Drive the countdown explicitly so a busy runner cannot consume its budget.
  await page.clock.install();
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Match & Hunt' }).click();
  await page.locator('.setup-settings > summary').click();
  await page.getByLabel('Player name', { exact: true }).fill('Blaize');
  await expect(page.getByRole('group', { name: 'Difficulty', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Two Players', exact: true }).click();
  await page.getByLabel('Player 2 name').fill('Dad');
  await page.getByRole('group', { name: 'Matching mode' }).getByRole('button', { name: 'Time Trial' }).click();
  await page.getByRole('group', { name: 'Board pairs' }).getByRole('button', { name: '16', exact: true }).click();
  await page.getByRole('group', { name: 'Matches to find' }).getByRole('button', { name: '3', exact: true }).click();
  await page.locator('.setup-settings > summary').click();
  await expect(page.getByLabel('Selected settings')).toContainText('Blaize vs Dad');
  await expect(page.getByLabel('Selected settings')).not.toContainText('Pro');
  await expect(page.getByLabel('Selected settings')).toContainText('Time Trial · 16 pairs · find 3 · 3 rounds');
  await page.reload();
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Match & Hunt' }).click();
  await expect(page.locator('.setup-settings')).not.toHaveAttribute('open', '');
  await expect(page.getByLabel('Selected settings')).toContainText('Blaize vs Dad');
  await expect(page.getByLabel('Selected settings')).not.toContainText('Pro');
  await expect(page.getByLabel('Selected settings')).toContainText('16 pairs · find 3');
  await page.getByRole('button', { name: 'Start!', exact: true }).click();
  await expect(page.locator('.quiz-panel h1')).toContainText('3');
  await page.clock.pauseAt(new Date(Date.now() + 60000));
  await page.getByRole('button', { name: 'Start Timer', exact: true }).click();
  await expect(page.locator('.timer-countdown strong')).toHaveText('3');
  await page.clock.runFor(3000);
  await expect(page.locator('.pair-card')).toHaveCount(32);
});

test('phone championship summary preserves choices and prevents starting with fewer than two games', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Championship', exact: false }).click();
  await expect(page.locator('.setup-settings')).not.toHaveAttribute('open', '');
  await expect(page.getByLabel('Selected settings')).toContainText('7 games');
  await page.screenshot({ path: test.info().outputPath('phone-championship-compact.png'), fullPage: true });
  await page.locator('.setup-settings > summary').click();
  await page.getByRole('button', { name: 'Quick', exact: true }).click();
  for (const game of ['Game Order', 'Match & Hunt', 'Clue Match Up', 'Clue Duel', 'Track Finder', 'Category Finder']) {
    await page.locator('.champ-game-toggle').filter({ hasText: game }).click();
  }
  await page.locator('.setup-settings > summary').click();
  await expect(page.getByRole('button', { name: 'Start Solo Championship' })).toBeDisabled();
  await expect(page.getByLabel('Selected settings')).toContainText('Quick · 1 game');
  await page.locator('.setup-settings > summary').click();
  await page.locator('.champ-game-toggle').filter({ hasText: 'Track Finder' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Play Games' }).click();
  await page.getByRole('button', { name: 'Championship', exact: false }).click();
  await expect(page.getByLabel('Selected settings')).toContainText('Quick · 2 games');
  await expect(page.getByRole('button', { name: 'Start Solo Championship' })).toBeEnabled();
});
