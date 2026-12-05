import { ImageResponse } from 'next/og';

export const ogSize = { width: 1200, height: 630 };

export function renderOgCard(roomCode?: string) {
  const cleanCode = roomCode && /^[A-Z2-9]{6}$/i.test(roomCode) ? roomCode.toUpperCase() : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 72px',
          background: '#0c0e13',
          backgroundImage:
            'radial-gradient(circle at 15% 15%, rgba(184, 163, 255, 0.22), transparent 50%), radial-gradient(circle at 88% 82%, rgba(198, 250, 110, 0.18), transparent 52%)',
          color: '#f6f2e9',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                width: 46,
                height: 46,
                gap: 6,
                transform: 'rotate(-9deg)',
              }}
            >
              <div
                style={{
                  width: 20,
                  height: 20,
                  background: '#c6fa6e',
                  borderRadius: '7px 7px 3px 7px',
                }}
              />
              <div
                style={{
                  width: 20,
                  height: 20,
                  background: '#c6fa6e',
                  borderRadius: '7px 7px 7px 3px',
                }}
              />
              <div
                style={{
                  width: 20,
                  height: 20,
                  background: '#c6fa6e',
                  borderRadius: '7px 3px 7px 7px',
                }}
              />
              <div
                style={{
                  width: 20,
                  height: 20,
                  background: '#b8a3ff',
                  borderRadius: '3px 7px 7px 7px',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 30,
                fontWeight: 900,
                letterSpacing: 3,
              }}
            >
              <span>CHAOS ROOM</span>
              <span style={{ color: '#c6fa6e' }}>.</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 20px',
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              fontSize: 18,
              color: '#d6dae4',
              letterSpacing: 1.5,
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                background: '#c6fa6e',
              }}
            />
            <span>{cleanCode ? 'PRIVATE ROOM INVITE' : 'BROWSER PARTY GAME'}</span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            gap: 48,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 670 }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                fontSize: cleanCode ? 64 : 70,
                fontWeight: 900,
                lineHeight: 1.06,
                letterSpacing: -2,
              }}
            >
              <span>{cleanCode ? 'Your crew is waiting' : 'Chaos is better'}</span>
              <span style={{ color: '#c6fa6e' }}>
                {cleanCode ? `in room ${cleanCode}.` : 'with your crew.'}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: 22,
                fontSize: 25,
                lineHeight: 1.45,
                color: '#b8becd',
              }}
            >
              {cleanCode
                ? 'Jump straight in from your browser. Vote with your feet across 3 quick rounds — no downloads or signup.'
                : '2–6 friends. Vote on the rules with your feet. Minority voters earn a bonus dash across 3 quick rounds.'}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: 340,
              height: 290,
              borderRadius: 32,
              background: 'rgba(25, 29, 39, 0.92)',
              border: '2px solid rgba(198, 250, 110, 0.32)',
              padding: 28,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
              {[
                { bg: '#b8a3ff', h: 92 },
                { bg: '#c6fa6e', h: 118 },
                { bg: '#ffa27c', h: 96 },
              ].map((bean, i) => (
                <div
                  key={i}
                  style={{
                    width: i === 1 ? 82 : 66,
                    height: bean.h,
                    borderRadius: 42,
                    background: bean.bg,
                    border: '4px solid #182220',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: i === 1 ? 48 : 38,
                      height: i === 1 ? 30 : 24,
                      borderRadius: 16,
                      background: '#1e2622',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        width: 7,
                        height: 11,
                        borderRadius: 6,
                        background: '#ffffff',
                      }}
                    />
                    <div
                      style={{
                        width: 7,
                        height: 11,
                        borderRadius: 6,
                        background: '#ffffff',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: 26,
                padding: '8px 20px',
                borderRadius: 12,
                background: cleanCode ? '#c6fa6e' : 'rgba(198, 250, 110, 0.14)',
                color: cleanCode ? '#141f0d' : '#c6fa6e',
                fontSize: cleanCode ? 28 : 20,
                fontWeight: 800,
                letterSpacing: cleanCode ? 5 : 1.5,
              }}
            >
              {cleanCode || '+1 BONUS DASH'}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            paddingTop: 24,
            fontSize: 19,
            color: '#9da3b2',
          }}
        >
          <div style={{ display: 'flex', gap: 28 }}>
            <span>01 FLOOR IS FALLING</span>
            <span>·</span>
            <span>02 BATTERY BANDITS</span>
            <span>·</span>
            <span>03 FAKE DOOR</span>
          </div>
          <span style={{ color: '#c6fa6e', fontWeight: 700 }}>ARABIC & ENGLISH</span>
        </div>
      </div>
    ),
    ogSize,
  );
}
