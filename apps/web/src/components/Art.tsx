import Avatar from './Avatar';
import type { GameKind } from '@chaos/shared';

export function ArenaArt({ kind = 'tiles' }: { kind?: GameKind }) {
  const bg =
    kind === 'batteries'
      ? 'bg-[radial-gradient(ellipse_at_50%_30%,#4c4939,#262b21)]'
      : kind === 'doors'
        ? 'bg-[radial-gradient(ellipse_at_50%_30%,#534866,#282637)]'
        : 'bg-[radial-gradient(ellipse_at_40%_30%,#3c4d2f,#1b281f_75%)]';
  const tileStyle =
    kind === 'batteries'
      ? 'bg-[#777951] shadow-[0_4px_0_#484f31]'
      : kind === 'doors'
        ? 'bg-[#726486] shadow-[0_4px_0_#43394f]'
        : 'bg-[#708352] shadow-[0_4px_0_#394b31] nth-[3n]:bg-[#61764a] nth-[7n]:bg-[#82945d]';

  return (
    <div
      className={`relative h-[200px] xl:h-[235px] -top-2.5 overflow-hidden select-none ${bg} after:pointer-events-none after:absolute after:inset-0 after:shadow-[inset_0_0_50px_#0b140b80]`}
      aria-hidden="true"
    >
      <div
        className={`absolute left-[12%] w-[78%] h-[85%] grid grid-cols-8 grid-rows-6 gap-1 [transform:perspective(500px)_rotateX(35deg)_rotateZ(-18deg)] transition-transform duration-300 group-hover:scale-105 ${kind === 'doors' ? 'top-[35%]' : 'top-[9%]'}`}
      >
        {Array.from({ length: 48 }, (_, i) => {
          const isMissing = [6, 7, 14, 29, 37, 46].includes(i);
          const isWarning = [8, 15, 23, 36].includes(i);
          if (isMissing && kind !== 'tiles') return <i key={i} className="invisible" />;
          if (isMissing) {
            return (
              <i
                key={i}
                className="rounded-[5px] bg-[#142218] shadow-[inset_0_4px_12px_#0009] translate-y-1"
              />
            );
          }
          if (isWarning && kind === 'tiles') {
            return (
              <i
                key={i}
                className="rounded-[5px] bg-[#e8ac62] border-t border-[#ffe0a670] shadow-[0_4px_0_#977040,0_0_14px_#e8ac6233]"
              />
            );
          }
          return (
            <i key={i} className={`rounded-[5px] border-t border-[#99aa6a70] ${tileStyle}`} />
          );
        })}
      </div>

      {kind === 'zone' && (
        <div className="absolute inset-0 z-[1] bg-[#7b224970]">
          <div className="absolute inset-[25%] rounded-lg border-2 border-[#90ffda] bg-[#74ffc832] shadow-[0_0_24px_#74ffc880]" />
        </div>
      )}

      {kind === 'doors' ? (
        <div className="absolute top-[17%] left-[20%] right-[13%] flex justify-around gap-5 -rotate-6 z-[1]">
          <b className="grid place-items-center w-[49px] h-[69px] text-2xl rounded-t-xl border-4 border-b-0 border-[#ab9cc8] bg-[#312b43] text-[#d8c7f2] shadow-[4px_5px_0_#1a1924]">
            ◆
          </b>
          <b className="grid place-items-center w-[49px] h-[69px] text-2xl rounded-t-xl border-4 border-b-0 border-[#c6b075] bg-[#312b43] text-[#e2c780] shadow-[4px_5px_0_#1a1924]">
            ★
          </b>
          <b className="grid place-items-center w-[49px] h-[69px] text-2xl rounded-t-xl border-4 border-b-0 border-[#ab9cc8] bg-[#312b43] text-[#d8c7f2] shadow-[4px_5px_0_#1a1924]">
            ▲
          </b>
        </div>
      ) : null}

      {kind === 'batteries' ? (
        <div className="absolute inset-0 z-[1]">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              style={{ left: `${18 + i * 15}%`, top: `${25 + (i % 2) * 27}%` }}
              className="absolute grid place-items-center w-[15px] h-[25px] rounded-[3px] border-2 border-[#8c9a3f] bg-[#d8df6f] text-[#4c552d] text-xs leading-none font-extrabold shadow-[0_0_13px_#effd6533]"
            >
              ⚡
            </span>
          ))}
        </div>
      ) : null}

      <div
        className={`absolute z-[2] left-[36%] rotate-12 drop-shadow-[0_5px_4px_#0004] ${kind === 'doors' ? 'top-[52%]' : 'top-[32%]'}`}
      >
        <Avatar color="#b9ff66" skin="sprout" size={64} />
      </div>
      <div
        className={`absolute z-[2] left-[17%] -rotate-3 drop-shadow-[0_5px_4px_#0004] ${kind === 'doors' ? 'top-[52%]' : 'top-[9%]'}`}
      >
        <Avatar color="#ad9bff" skin="headphones" size={55} />
      </div>
      <div
        className={`absolute z-[2] left-[68%] rotate-6 drop-shadow-[0_5px_4px_#0004] ${kind === 'doors' ? 'top-[52%]' : 'top-[12%]'}`}
      >
        <Avatar color="#ff987a" skin="crown" size={58} />
      </div>
    </div>
  );
}
