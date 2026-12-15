import { REWARDS, type RewardSkin, type Skin } from '@chaos/shared';
export default function Avatar({
  color = '#b9ff66',
  skin = 'classic',
  size = 80,
  look = 0,
  className = '',
}: {
  color?: string;
  skin?: Skin;
  size?: number;
  look?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 110"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="50" cy="99" rx="30" ry="7" fill="#000" opacity=".22" />
      <path
        d="M28 78L23 94Q28 101 37 95L42 81M60 81L65 96Q76 99 78 92L72 76"
        fill={color}
        stroke="#182220"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M23 48Q9 55 13 69Q18 73 27 65M75 48Q91 52 88 66Q83 72 75 64"
        fill={color}
        stroke="#182220"
        strokeWidth="4"
      />
      <path
        d="M23 43C23 9 77 9 77 43V68C77 95 23 95 23 68Z"
        fill={color}
        stroke="#182220"
        strokeWidth="4"
      />
      <path
        d="M31 40C31 22 51 21 58 23"
        stroke="#fff"
        strokeOpacity=".4"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <rect x="32" y="39" width="38" height="25" rx="12" fill="#202923" />
      <ellipse cx={43 + look} cy="50" rx="3.5" ry="5.5" fill="#fff" />
      <ellipse cx={59 + look} cy="50" rx="3.5" ry="5.5" fill="#fff" />
      {skin === 'sprout' && (
        <>
          <path d="M50 20V7" stroke="#283c22" strokeWidth="4" />
          <path
            d="M49 13Q28 13 34 0Q52-2 49 13M51 12Q52-3 68 1Q70 15 51 12"
            fill="#b9ff66"
            stroke="#283c22"
            strokeWidth="3"
          />
        </>
      )}
      {skin === 'crown' && (
        <path
          d="M30 24L26 4L42 12L50 0L59 12L75 4L71 24Z"
          fill="#ffd16a"
          stroke="#4a391e"
          strokeWidth="3"
        />
      )}
      {skin === 'headphones' && (
        <>
          <path d="M23 51V39Q24 12 50 12Q77 12 77 40V51" stroke="#443760" strokeWidth="8" />
          <rect x="17" y="39" width="12" height="25" rx="5" fill="#b4a1fc" />
          <rect x="71" y="39" width="12" height="25" rx="5" fill="#b4a1fc" />
        </>
      )}
      {skin === 'ninja' && (
        <>
          <path d="M22 35H78V44H22Z" fill="#353d49" />
          <path d="M77 37L91 30L88 45Z" fill="#353d49" />
        </>
      )}
      {skin === 'paws' && (
        <g stroke="#241938" strokeWidth="4" strokeLinejoin="round">
          <path fill="#ff5582" d="M23 32L20 4L42 19ZM77 32L80 4L58 19Z"/>
          <path stroke="#ffc34c" d="M30 56L9 51M30 61L10 66M70 56L91 51M70 61L90 66"/>
        </g>
      )}
      {skin === 'chef' && (
        <g stroke="#242138" strokeWidth="3">
          <path fill="#fff5fc" d="M29 30V23A10 10 0 1 1 38 6Q50 -4 62 6A10 10 0 1 1 71 23V30Z"/>
          <rect x="28" y="24" width="44" height="9" rx="3" fill="#ff3864"/>
          <circle cx="50" cy="28" r="5" fill="#ff972d"/>
        </g>
      )}
      {skin === 'pharaoh' && (
        <g stroke="#302066" strokeWidth="3">
          <path fill="#ffce45" d="M12 66L18 24Q50 -8 82 24L88 66H72V31H28V66Z"/>
          <path stroke="#036b86" strokeWidth="6" d="M18 35H27M16 46H27M15 57H27M73 35H82M73 46H84M73 57H85"/>
          <path fill="#27e0ca" d="M50 5L59 19L50 31L41 19Z"/>
        </g>
      )}
      {skin === 'orbit' && (
        <g transform="rotate(-20 50 18)">
          <circle cx="50" cy="18" r="15" fill="#9865ff" stroke="#301f58" strokeWidth="3"/>
          <ellipse cx="50" cy="18" rx="28" ry="6" stroke="#4ce9de" strokeWidth="4"/>
          <circle cx="76" cy="16" r="5" fill="#ff962e"/>
        </g>
      )}
      {skin === 'bunny' && (
        <g fill="#ff699f" stroke="#fff5fc" strokeWidth="5">
          {[32,68].map(x => <ellipse key={x} cx={x} cy="17" rx="7" ry="14" transform={`rotate(${x-50} ${x} 17)`}/>)}
          <circle cx="21" cy="52" r="8"/><circle cx="79" cy="52" r="8"/>
        </g>
      )}
      {skin in REWARDS && (
        <g fill={REWARDS[skin as RewardSkin].color} stroke="#242138" strokeWidth="3">
          {skin === 'champion'
            ? <path d="M29 29L25 13L39 17L50 3L61 17L75 13L71 29Z" />
            : <path d="M37 20A13 13 0 0 1 54 5A10 10 0 0 0 65 22A14 14 0 0 1 37 20Z" />}
          <path d="M40 75L50 67L60 75L50 83Z" />
        </g>
      )}
    </svg>
  );
}
