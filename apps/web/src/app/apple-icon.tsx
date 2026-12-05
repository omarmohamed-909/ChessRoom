import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'radial-gradient(circle at 30% 20%, #242038, #0c0e13 75%)',
          borderRadius: 40,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            width: 104,
            height: 104,
            gap: 12,
            transform: 'rotate(-9deg)',
          }}
        >
          <div
            style={{
              width: 46,
              height: 46,
              background: '#c6fa6e',
              borderRadius: '16px 16px 6px 16px',
            }}
          />
          <div
            style={{
              width: 46,
              height: 46,
              background: '#c6fa6e',
              borderRadius: '16px 16px 16px 6px',
            }}
          />
          <div
            style={{
              width: 46,
              height: 46,
              background: '#c6fa6e',
              borderRadius: '16px 6px 16px 16px',
            }}
          />
          <div
            style={{
              width: 46,
              height: 46,
              background: '#b8a3ff',
              borderRadius: '6px 16px 16px 16px',
            }}
          />
        </div>
      </div>
    ),
    size,
  );
}
