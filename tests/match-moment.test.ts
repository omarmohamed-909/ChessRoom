import { expect, it } from 'vitest';
import { snapshot, type GameKind, type RoundRecord } from '../packages/shared/src/index';
import { createRoom } from '../apps/server/src/engine';
import { gameText } from '../apps/web/src/lib/i18n';
import { matchMoment } from '../apps/web/src/lib/matchMoment';
import { resultCardSvg } from '../apps/web/src/lib/resultCard';

function round(game: GameKind, name = 'سلمى'): RoundRecord {
  return {
    game,
    rule: 1,
    vote: { selected: 1, counts: [2, 4], minority: ['a', 'b'], tied: false },
    standings: [{ id: 'a', name, rank: 1, points: 10, value: 12 }],
  };
}

it.each(['tiles', 'zone', 'doors', 'batteries'] as const)(
  'shares the last minority win in %s',
  (game) => {
    const history = [round(game, 'Omar'), round(game)];
    for (const lang of ['ar', 'en'] as const) {
      const moment = matchMoment({ history, players: [] }, lang);
      expect(moment).toContain('سلمى');
      expect(moment).toContain(gameText[lang][game].title);
      expect(moment).toContain(lang === 'ar' ? '٤–٢' : '4–2');
    }
  },
);

it('labels joint leaders and escapes the same caption in the downloaded card', () => {
  const state = snapshot(createRoom('ABCDEF', 'a', 'First', 'classic', 0), 0);
  const record = round('zone', 'Player <A> & B');
  record.standings.push({ ...record.standings[0], id: 'c', name: 'Other' });
  state.history = [record];
  expect(matchMoment(state, 'ar')).toContain('صدارة مشتركة');
  expect(matchMoment(state, 'en')).toContain('tied for first');
  expect(resultCardSvg(state, 'en')).toContain('Player &lt;A&gt; &amp; B lost the vote');
});

it('skips tied votes and abstaining leaders and uses the actual score and round count', () => {
  const state = snapshot(createRoom('ABCDEF', 'a', 'First', 'classic', 0), 0);
  state.players[0].playing = true;
  state.players[0].score = 20;
  const tie = round('doors');
  tie.vote = { selected: 1, counts: [1, 1], tied: true, minority: [] };
  const abstained = round('zone');
  abstained.vote.minority = ['b', 'c'];
  state.history = [tie, abstained];
  expect(matchMoment(state, 'en')).toBe('Top score of 20 points across 2 rounds');
  expect(matchMoment(state, 'ar')).toBe('أعلى نتيجة ٢٠ نقطة في جولتين');
  state.history.unshift(round('tiles'));
  expect(matchMoment(state, 'en')).toContain('won Floor is falling');
});
