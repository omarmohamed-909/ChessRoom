import { isHelmet, REWARDS, type RewardSkin, type Skin } from '@chaos/shared';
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
      data-skin={skin}
    >
      <ellipse cx="50" cy="99" rx="30" ry="7" fill="#000" opacity=".22" />
      {skin === 'classic' || skin in REWARDS || isHelmet(skin) ? (
        <>
          {!isHelmet(skin) && <path d="M37 24L30 6M63 24L70 6" stroke={color} strokeWidth="7" strokeLinecap="round" />}
          <rect x="26" y="49" width="48" height="41" rx="18" fill="#eeeaff" />
          <rect x="37" y="70" width="26" height="11" rx="4" fill="#1a1636" />
          <path d="M44 73V78M50 73V78M56 73V78" stroke="white" strokeWidth="3" />
          <path
            d="M32 89H37M63 89H68M14 65V72M86 65V72"
            stroke={color}
            strokeWidth="16"
            strokeLinecap="round"
          />
          <rect x="12" y="18" width="76" height="49" rx="19" fill={color} />
          <rect x="19" y="26" width="62" height="36" rx="14" fill="#101027" />
          {[38, 62].map((x) => (
            <rect key={x} x={x - 4 + look} y="36" width="8" height="15" rx="3" fill="#d2ffff" />
          ))}
        </>
      ) : (
        <g fill={color}>
          {skin === 'sprout' && (
            <>
              <path
                d="M32 58Q12 62 12 42M68 53Q88 58 88 32"
                fill="none"
                stroke={color}
                strokeWidth="14"
                strokeLinecap="round"
              />
              <rect x="26" y="15" width="48" height="66" rx="24" />
              <path
                d="M36 68Q27 21 49 18M63 68Q72 21 52 18"
                stroke="#234426"
                strokeOpacity=".23"
                strokeWidth="3"
                fill="none"
              />
              <path d="M25 72H75L68 98H32Z" fill="#ff873f" />
              <rect x="21" y="66" width="58" height="11" rx="5" fill="#17b5bc" />
              <path
                d="M33 15C21 2 44-4 44 8C55-4 66 13 54 17C59 29 37 29 39 21C23 27 22 12 33 15"
                fill="#ff5584"
              />
              <circle cx="42" cy="14" r="5" fill="#ffd43b" />
              <circle cx="50" cy="55" r="3" fill="#171126" />
            </>
          )}
          {skin === 'crown' && (
            <>
              <ellipse cx="50" cy="75" rx="26" ry="23" />
              {[32, 68].map((x) => (
                <ellipse key={x} cx={x} cy="92" rx="12" ry="9" />
              ))}
              {Array.from({ length: 12 }, (_, i) => (
                <circle
                  key={i}
                  cx="50"
                  cy="18"
                  r="14"
                  fill={i % 2 ? '#ed7223' : '#ffac39'}
                  transform={`rotate(${30 * i} 50 45)`}
                />
              ))}
              <circle cx="50" cy="45" r="31" />
              <path
                d="M38 20L34 3L45 10L50 1L56 10L66 3L62 20Z"
                fill="#ffcb31"
                stroke="#a75111"
                strokeWidth="2"
              />
              <ellipse cx="50" cy="58" rx="15" ry="9" fill="#fff0e3" />
              <ellipse cx="50" cy="54" rx="6" ry="4" fill="#251431" />
            </>
          )}
          {skin === 'headphones' && (
            <>
              {[22, 36, 50, 64, 78].map((x, i) => (
                <g key={x}>
                  <path d={`M${x} 53q-7 15 0 ${i % 2 ? 36 : 27}`} stroke={color} strokeWidth="10" />
                  <circle cx={x} cy={i % 2 ? 90 : 81} r="7" fill="#ad78ff" />
                </g>
              ))}
              <rect x="11" y="8" width="78" height="63" rx="32" />
              <path d="M15 56Q50 73 85 56" stroke="#543387" fill="none" strokeWidth="8" />
              {[10, 90].map((x) => (
                <rect
                  key={x}
                  x={x - 7}
                  y="29"
                  width="14"
                  height="29"
                  rx="7"
                  fill="#ac86ff"
                  stroke="#271741"
                  strokeWidth="4"
                />
              ))}
              <circle cx="50" cy="39" r="17" fill="white" />
              <circle cx="50" cy="39" r="12" fill="#18adb9" />
            </>
          )}
          {skin === 'ninja' && (
            <>
              <path
                d="M50 61Q14 24 1 38L9 65Q17 56 18 78Q25 68 39 85H61Q75 68 82 78Q83 56 91 65L99 38Q86 24 50 61"
                fill="#7042be"
              />
              <ellipse cx="50" cy="73" rx="21" ry="25" fill="#201336" />
              <ellipse cx="50" cy="76" rx="13" ry="16" />
              <path
                d="M24 38L22 4L44 26M56 26L78 4L76 38"
                fill="#ff648f"
                stroke="#201336"
                strokeWidth="5"
              />
              <ellipse cx="50" cy="44" rx="29" ry="24" />
              <path d="M39 54L44 65L47 54M53 54L56 65L61 54" fill="white" />
            </>
          )}
          {skin === 'bunny' && (
            <>
              {[33, 67].map((x) => (
                <g key={x}>
                  <ellipse cx={x} cy="22" rx="10" ry="21" />
                  <ellipse cx={x} cy="20" rx="5" ry="14" fill="#ff699f" />
                  <ellipse cx={x} cy="92" rx="13" ry="9" />
                </g>
              ))}
              <circle cx="50" cy="71" r="25" />
              <circle cx="50" cy="75" r="16" fill="#fff4ff" />
              <circle cx="50" cy="45" r="26" />
              <ellipse cx="50" cy="54" rx="5" ry="3" fill="#ff5584" />
              <rect x="25" y="62" width="50" height="7" rx="3" fill="#ff5584" />
            </>
          )}
          {(skin === 'headphones' ? [50] : [39, 61]).map((x) => (
            <g key={x} transform={`translate(${x + look} ${skin === 'headphones' ? 39 : 43})`}>
              <ellipse rx={x === 50 ? 8 : 4.5} ry={x === 50 ? 9 : 6} fill="#170f28" />
              <circle cx="-1" cy="-2" r="1.6" fill="white" />
            </g>
          ))}
        </g>
      )}
      {skin === 'orbit' && (
        <g stroke="#36257c" strokeWidth="2">
          <path d="M13 31V49M87 31V49" stroke="#6851eb" strokeWidth="13" strokeLinecap="round"/>
          <path d="M10 32V46M90 32V46" stroke="#69ffff" strokeWidth="5" strokeLinecap="round"/>
          <circle cx="50" cy="14" r="12" fill="#855bff"/>
          <ellipse cx="50" cy="14" rx="24" ry="5" transform="rotate(-14 50 14)" stroke="#ffcb43" strokeWidth="4"/>
          <circle cx="75" cy="7" r="5" fill="#69ffff"/>
        </g>
      )}
      {skin === 'ember' && (
        <g strokeLinejoin="round">
          <path d="M17 30L8 5L34 19L37 9L44 17L51 1L60 18L69 9L68 19L92 5L83 30L68 22H32Z" fill="#ff5026" stroke="#b7341d" strokeWidth="2"/>
          <path d="M21 26L15 13L29 22M40 21L51 9L60 21L50 30M79 26L85 13L71 22" fill="#ffdf53"/>
        </g>
      )}
      {skin === 'frost' && (
        <g stroke="#219dec" strokeWidth="2" strokeLinejoin="round" fill="#71eeff">
          <path d="M17 27L10 8L32 17L35 6L50 18L65 6L68 17L90 8L83 27L67 21H33Z"/>
          <path d="M50 1L61 19L50 31L39 19Z" fill="#e5ffff"/>
          <path d="M50 2V29L40 19Z" fill="#8cefff" stroke="none"/>
        </g>
      )}
      {skin === 'volt' && (
        <g fill="#ffdf3c" stroke="#6643c6" strokeWidth="3" strokeLinejoin="round">
          <path d="M15 22L2 10L8 29L2 26L17 47L14 31L21 34ZM85 22L98 10L92 29L98 26L83 47L86 31L79 34Z"/>
          <path d="M22 20H78M50 5L61 19L50 30L39 19Z"/>
        </g>
      )}
      {(skin === 'champion' || skin === 'eclipse') && (
        <g fill={REWARDS[skin as RewardSkin].color} stroke="#242138" strokeWidth="3">
          {skin === 'champion' ? (
            <path d="M29 29L25 13L39 17L50 3L61 17L75 13L71 29Z" />
          ) : (
            <path d="M37 20A13 13 0 0 1 54 5A10 10 0 0 0 65 22A14 14 0 0 1 37 20Z" />
          )}
          <path d="M40 75L50 67L60 75L50 83Z" />
        </g>
      )}
    </svg>
  );
}
