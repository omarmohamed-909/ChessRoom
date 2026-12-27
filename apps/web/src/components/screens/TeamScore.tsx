import { leadingTeam, TEAMS, type Team } from '@chaos/shared';
import type { Lang } from '../../lib/i18n';
import { teamColors, TeamMark, teamName } from './TeamMark';
import { num } from './types';
import s from './TeamScore.module.css';

export function TeamScore({
  totals,
  lang,
  compact = false,
  mine,
}: {
  totals: Record<Team, number>;
  lang: Lang;
  compact?: boolean;
  mine?: Team;
}) {
  const leader = leadingTeam(totals);
  return (
    <span className={compact ? s.compact : s.line} data-team-score dir="ltr">
      {TEAMS.map((team) => (
        <bdi
          key={team}
          dir="ltr"
          data-team={team}
          data-leading={leader === team}
          data-mine={mine === team}
          style={{ color: teamColors[team] }}
        >
          <TeamMark team={team} />
          <span className={compact ? 'sr-only' : undefined}>{teamName(team, lang)}</span>
          <strong>{compact ? totals[team] : num(totals[team], lang)}</strong>
        </bdi>
      ))}
    </span>
  );
}
