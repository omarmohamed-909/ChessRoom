import { leadingTeam, teamTotals, type Snapshot } from '@chaos/shared';
import { gameText, type Lang } from './i18n';
import { teamName } from './teams';

export function podiumPlayers(state: Pick<Snapshot, 'finalists' | 'players'>) {
  return state.finalists ?? state.players.filter((p) => p.playing);
}

/** Use the recorded vote, even if a player left before the podium. */
export function matchMoment(state: Pick<Snapshot, 'history' | 'players' | 'finalists' | 'teamSize'>, lang: Lang) {
  const ar = lang === 'ar';
  const number = (n: number) => n.toLocaleString(ar ? 'ar-EG' : 'en', { useGrouping: false });
  if (state.teamSize) {
    const totals = teamTotals(podiumPlayers(state));
    const winner = leadingTeam(totals);
    if (!winner) {
      return ar
        ? `الفريقين اتعادلوا بـ${number(totals.blue)} نقطة لكل فريق`
        : `Both teams tied with ${totals.blue} points each`;
    }
    const other = winner === 'blue' ? 'orange' : 'blue';
    return ar
      ? `${teamName(winner, lang)} كسب بـ${number(totals[winner])} نقطة مقابل ${number(totals[other])} للفريق ${teamName(other, lang)}`
      : `${teamName(winner, lang)} beat ${teamName(other, lang)} ${totals[winner]}–${totals[other]}`;
  }
  for (let i = state.history.length - 1; i >= 0; i--) {
    const { game, standings, vote } = state.history[i];
    if (vote.tied || !vote.minority.length) continue;
    const leaders = standings.filter((p) => p.rank === 1);
    const hero = leaders.find((p) => vote.minority.includes(p.id));
    if (!hero) continue;
    const shared = leaders.length > 1;
    const title = gameText[lang][game].title;
    const votes = [Math.max(...vote.counts), Math.min(...vote.counts)].map(number).join('–');
    return ar
      ? `${hero.name} من الأقلية (${votes}) ل${shared ? 'صدارة مشتركة في' : 'صدارة'} «${title}»!`
      : `${hero.name} lost the vote ${votes} and ${shared ? 'tied for first in' : 'won'} ${title}!`;
  }
  const count = state.history.length;
  const score = Math.max(0, ...podiumPlayers(state).map((p) => p.score));
  const rounds = count === 1 ? 'جولة واحدة' : count === 2 ? 'جولتين' : `${number(count)} جولات`;
  return ar
    ? `أعلى نتيجة ${number(score)} نقطة في ${rounds}`
    : `Top score of ${score} points across ${count} ${count === 1 ? 'round' : 'rounds'}`;
}
