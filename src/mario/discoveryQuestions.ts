import type { Category, Difficulty, Topic, TriviaQuestion } from './questions.ts';

const sources = {
  wonder: 'https://www.nintendo.com/au/news-and-articles/ask-the-developer-vol-11-super-mario-bros-wonder-chapter-3/',
  world: 'https://www.nintendo.com/en-ca/whatsnew/ask-the-developer-vol-18-mario-kart-world-part-3/',
} as const;

type Entry = readonly [id: string, topic: Topic, difficulty: Difficulty, category: Category, source: keyof typeof sources,
  prompt: string, answer: string, wrong1: string, wrong2: string, wrong3: string, explanation: string, fact: string];

const entries: readonly Entry[] = [
  ['wonder-seed-shop', 'mario', 'explorer', 'games', 'wonder',
    'In Super Mario Bros. Wonder, what can you use to buy a Wonder Seed at a Poplin Shop?',
    'Flower coins', 'Kart tyres', 'Power Moons', 'Gold trophies',
    'Collect flower coins and visit a Poplin Shop. A purchased Seed can help open another course.',
    'Some Wonder Seeds are also earned by reaching the end of a course.'],
  ['wonder-commentary', 'mario', 'scientist', 'games', 'wonder',
    'Which Super Mario Bros. Wonder characters grew out of an experiment with live commentary?',
    'Talking Flowers', 'Yoshis', 'Poplins', 'Goombas',
    'The team turned the commentary idea into flowers that speak during courses.',
    'You can turn their chatter off in the game’s options.'],
  ['wonder-rhythm', 'mario', 'professor', 'games', 'wonder',
    'Which Super Mario Bros. Wonder badge grew from ideas for the Ninji Jump Party course?',
    'Rhythm Jump Badge', 'Sensor Badge', 'Jet Run Badge', 'Grappling Vine Badge',
    'The rhythm-based course inspired a badge that brings a similar idea to other courses.',
    'The sound and level-design teams worked together on elements that move to music.'],
  ['world-waves', 'kart', 'explorer', 'games', 'world',
    'In Mario Kart World, what can racers use waves on the water for?',
    'Jumping', 'Buying outfits', 'Changing the race rules', 'Hiding coins',
    'Watch the water: waves can become places to jump.',
    'Some enemies can create waves when they attack.'],
  ['world-whitecaps', 'kart', 'scientist', 'games', 'world',
    'Why did Mario Kart World’s developers add white foam to wave crests?',
    'To make jump timing easier to judge', 'To show where items are hidden', 'To mark the finish line', 'To make water slow down karts',
    'The visible crest helps racers see where to time a jump.',
    'Waves can also appear after a vehicle moves through the water.'],
  ['world-suspension', 'kart', 'professor', 'games', 'world',
    'In Mario Kart World, what helps the Standard Kart’s tyres react to uneven ground?',
    'Suspension movement', 'A second steering wheel', 'A hidden propeller', 'An automatic item box',
    'The kart’s suspension lets its tyres move with the surface and the driver’s actions.',
    'The developers also included everyday vehicles alongside racing karts.'],
];

export const DISCOVERY_QUESTIONS: readonly TriviaQuestion[] = entries.map(([id, topic, difficulty, category, source, prompt, answer, wrong1, wrong2, wrong3, explanation, funFact]) => ({
  id: `discovery-${id}`, knowledgeId: `discovery-${id}`, topic, difficulty, category,
  prompt, answer, choices: [answer, wrong1, wrong2, wrong3], explanation, funFact, sourceUrl: sources[source],
  sourceReview: { checkedOn: '2026-12-11', status: 'source-checked', gameVersion: source === 'wonder' ? 'Super Mario Bros. Wonder — Nintendo Switch' : 'Mario Kart World — Nintendo Switch 2' },
}));
