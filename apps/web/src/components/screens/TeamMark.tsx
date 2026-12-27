import type { Team } from '@chaos/shared';
import { teamColors } from '../../lib/teams';
export { teamName, teamColors } from '../../lib/teams';

export function TeamMark({ team }: { team?: Team }) {
  if (!team) return null;
  return (
    <svg
      aria-hidden="true"
      data-team-mark={team}
      width="1em"
      height="1em"
      viewBox="0 0 16 16"
      style={{ display: 'inline-block', verticalAlign: '-0.12em', flexShrink: 0 }}
      fill={teamColors[team]}
    >
      <path d={team === 'blue' ? 'M8 0.5 15.5 8 8 15.5 0.5 8Z' : 'M8 1 15.5 14H0.5Z'} />
    </svg>
  );
}
