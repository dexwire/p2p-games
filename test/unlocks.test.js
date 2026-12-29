// What the quests unlock, and buying it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRAS, PARTS, STARTER, checked, partOf } from '../src/builds.js';
import { CHAPTERS } from '../src/campaign.js';
import { ITEMS } from '../src/cosmetics.js';
import { createLand } from '../src/land.js';
import { QUESTS, createQuests, createTask, settle, stepQuests, talkTo } from '../src/quests.js';
import { hintOf, isUnlocked, pictureOf, unlock } from '../src/unlocks.js';
import { BOSS_NAMES } from '../src/bosses.js';
import { BOSS, FINISH, GOODS, GRAND, SHOPPER, award, beat, isWon, questsDone, wordsFor } from '../src/trophies.js';
import { buy, choose, walletOf } from '../src/wallet.js';

const { villagers } = createLand();
const giverOf = (id) => villagers[QUESTS.find((q) => q.gives.includes(id)).giver].folk;

test('everything there is to buy is unlocked by exactly one quest, and every quest unlocks something', () => {
  const all = [...ITEMS, ...EXTRAS].map((i) => i.id);
  assert.deepEqual(QUESTS.flatMap((q) => q.gives).sort(), all.sort());
  assert.ok(QUESTS.every((q) => q.gives.length > 0));
  assert.equal(new Set(QUESTS.map((q) => `${q.giver} ${q.biome} ${q.thing}`)).size, QUESTS.length);
});

test('creatures are unlocked by their own people, the smallest size by a gnome, and fire by a goblin at the volcano', () => {
  assert.deepEqual([0, 1, 3].map((i) => giverOf(`creature:${i}`)), ['kobold', 'owl', 'gnome']);
  assert.equal(giverOf('size:0'), 'gnome');
  const fire = QUESTS.find((q) => q.gives.includes('special:0'));
  assert.ok(villagers[fire.giver].folk === 'goblin' && fire.biome === 'volcano' && fire.gives.includes('flames'));
});

test('the adventure alone unlocks every creature, weapon but the hammer, special move and size', () => {
  const won = new Set(CHAPTERS.flatMap((c) => c.tasks).filter((t) => t.quest).flatMap((t) => createTask(...t.quest).gives));
  for (const { id } of EXTRAS) if (!id.startsWith('color') && id !== 'weapon:1') assert.ok(won.has(id), id);
});

test('a rock monster is won from the monsters below the volcano, and brings no way to move', () => {
  const quest = QUESTS.find((q) => q.gives.includes('creature:4'));
  assert.ok(quest.biome === 'magma' && quest.thing === null);
  assert.deepEqual(partOf('creature', 4).brings, []);
});

test('something locked can not be bought, whatever the gold. Then a quest is paid, and it can', () => {
  const crown = ITEMS.find((i) => i.id === 'crown'), wallet = { gold: 1000, owned: new Set(), wearing: {} };
  assert.equal(choose(wallet, crown, isUnlocked('crown')), 'locked');
  assert.ok(wallet.gold === 1000 && wallet.owned.size === 0);
  const quest = QUESTS.find((q) => q.gives.includes('crown'));
  assert.deepEqual(unlock(quest), ['crown']);
  assert.deepEqual(unlock(quest), [], 'only new things are announced');
  assert.equal(choose(wallet, crown, isUnlocked('crown')), 'buy');
  const owl = partOf('creature', 1);
  assert.equal(buy(wallet, owl, false), 'locked');
  assert.equal(buy({ ...wallet, gold: owl.price - 1 }, owl, true), 'poor');
  assert.equal(buy(wallet, owl, true), 'buy');
  assert.ok(wallet.owned.has('creature:1') && wallet.owned.has('move:1') && !wallet.owned.has('move:3'), 'a creature brings its own way to move');
  assert.equal(choose({ gold: 0, owned: new Set(['bow']), wearing: {} }, ITEMS.find((i) => i.id === 'bow'), false), 'wear', 'what someone has already stays theirs');
});

test('whoever had a creature before movement was a choice of its own keeps its movement', async () => {
  const kept = { 'adventure-valley-unlocked': '["creature:1","crown","color:10"]', 'bonk-buddies-wallets': '[{"gold":5,"owned":["creature:1","crown"],"wearing":{}}]' };
  globalThis.localStorage = { getItem: (key) => kept[key] ?? null, setItem: () => {} };
  const { isUnlocked: open } = await import('../src/unlocks.js?old');
  const { walletOf } = await import('../src/wallet.js?old');
  assert.ok(open('move:1') && open('crown') && open('creature:4') && !open('move:0'));
  assert.deepEqual([...walletOf(0).owned], ['creature:1', 'move:1', 'crown']);
  delete globalThis.localStorage;
});

test('the character to begin with is free and sound, and everything has a picture and a hint without words', () => {
  assert.ok(checked(STARTER) && PARTS.every(({ part }) => partOf(part, STARTER[part]).free));
  for (const { id } of [...ITEMS, ...EXTRAS]) {
    assert.ok(pictureOf(id).length > 0);
    const [, face, hint] = hintOf(id, villagers).match(/^(<img.*?>|🧔) (.*)$/u);
    assert.match(face, /pictures\/(kobold|owl|goblin|gnome)\.webp|🧔/u);
    assert.match(hint, /^\S+ \S+$/);
    assert.doesNotMatch(hint, /[a-z]/i);
  }
});

test('a villager with several quests has them one after the other', () => {
  const quests = createQuests(() => 0), quest = quests.find((q) => q.turns.length > 1), seen = [];
  assert.equal(quests.length, new Set(QUESTS.map((q) => q.giver)).size);
  for (let i = 0; i <= quest.turns.length; i++) {
    seen.push(`${quest.biome} ${quest.thing}`);
    quest.state = 'ready';
    talkTo(quest);
    stepQuests([quest], [], 60, () => 0);
    assert.equal(quest.state, 'open');
  }
  assert.ok(seen[0] !== seen[1] && seen[0] === seen.at(-1));
});

test('a villager with several quests asks for those never done before first', () => {
  const done = new Set(), isDone = (q) => done.has(q.gives[0]), everywhere = () => true;
  const several = createQuests().filter((q) => q.turns.length > 1);
  assert.ok(several.length > 3);
  for (const { giver, turns } of several) {
    for (const old of turns) {
      done.clear();
      done.add(old.gives[0]);
      const quest = createQuests(Math.random, isDone).find((q) => q.giver === giver);
      for (let left = turns.length - 1; left > 0; left--) {
        assert.ok(!isDone(quest), 'something new as long as there is any');
        quest.state = 'ready';
        done.add(quest.gives[0]);
        talkTo(quest);
        stepQuests([quest], [], 60, Math.random, isDone);
      }
      assert.ok(isDone(quest) && quest.state === 'open', 'then the old ones again');
      // In the adventure: an old one, until the place of the new one opens
      const fresh = turns.find((q) => q !== old);
      done.clear();
      done.add(old.gives[0]);
      if (fresh.biome === old.biome) continue;
      assert.ok(settle(quest, (biome) => biome === old.biome, Math.random, isDone));
      assert.equal(quest.biome, old.biome);
      assert.ok(settle(quest, everywhere, Math.random, isDone));
      assert.ok(!isDone(quest));
      quest.state = 'active';
      done.add(quest.gives[0]);
      const { biome } = quest;
      settle(quest, everywhere, Math.random, isDone);
      assert.equal(quest.biome, biome, 'a quest someone has taken stays');
    }
  }
});

test('there is a trophy for the adventure, one for each hero who made it through alone, and one for doing every quest', () => {
  assert.ok([0, 1, 2, 3, GRAND, FINISH].every((i) => !isWon(i)));
  award(FINISH);
  assert.ok(isWon(FINISH) && [0, 1, 2, 3].every((i) => !isWon(i)), 'finishing it together is not a trophy for one hero');
  award(2);
  assert.deepEqual([0, 1, 2, 3].map(isWon), [false, false, true, false]);
  QUESTS.slice(1).forEach(unlock);
  assert.ok(!isWon(GRAND) && questsDone() === QUESTS.length - 1);
  assert.equal(wordsFor(GRAND), `📜 ${QUESTS.length - 1} / ${QUESTS.length}`);
  unlock(QUESTS[0]);
  assert.ok(isWon(GRAND));
});

test('the trophy for the bosses needs all five, and beating one twice counts once', () => {
  assert.ok(!isWon(BOSS));
  for (const name of BOSS_NAMES.slice(1)) beat(name);
  beat(BOSS_NAMES[1]);
  assert.ok(!isWon(BOSS));
  beat(BOSS_NAMES[0]);
  assert.ok(isWon(BOSS));
});

test('the trophy for buying everything counts what all players have together', () => {
  assert.equal(new Set(GOODS).size, ITEMS.length + EXTRAS.length);
  assert.equal(wordsFor(SHOPPER), `🛍️ 0 / ${GOODS.length}`);
  const [first, second] = [walletOf(0), walletOf(1)];
  GOODS.slice(1).forEach((id, i) => (i % 2 ? first : second).owned.add(id));
  first.owned.add(GOODS[1]).add(GOODS[2]);
  assert.ok(!isWon(SHOPPER));
  assert.equal(wordsFor(SHOPPER), `🛍️ ${GOODS.length - 1} / ${GOODS.length}`);
  second.gold = 1000;
  assert.equal(choose(second, ITEMS[0]), 'buy');
  assert.ok(isWon(SHOPPER));
});

test('the first trophy from before there was one for the adventure is not lost', async () => {
  const kept = new Map([['adventure-valley-trophies', '[3,1]']]);
  globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const old = await import('../src/trophies.js?old');
  assert.deepEqual([0, 1, 2, 3, FINISH].map(old.isWon), [false, true, false, false, true]);
  old.award(3);
  const now = await import('../src/trophies.js?now');
  assert.deepEqual([0, 1, 2, 3, FINISH].map(now.isWon), [false, true, false, true, true]);
  delete globalThis.localStorage;
});
