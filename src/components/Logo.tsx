// The Wallet Watchdog mark: a guard dog on alert, wearing a collar with a shield tag, with radar
// rings behind it for "always watching". Same drawing as src/app/icon.svg.
export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="wc-logo">
      <defs>
        <linearGradient id="wwg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1fbf78" />
          <stop offset="1" stopColor="#08643d" />
        </linearGradient>
        <clipPath id="wwc"><rect width="64" height="64" rx="16" /></clipPath>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#wwg)" />
      <g clipPath="url(#wwc)">
        <g fill="none" stroke="#fff" strokeLinecap="round" className="wc-logo-radar">
          <path d="M47 8.5 A26 26 0 0 1 60.5 22" strokeOpacity=".34" strokeWidth="2.2" />
          <path d="M46.5 15 A19 19 0 0 1 55.5 24.5" strokeOpacity=".24" strokeWidth="2" />
        </g>
        <g transform="translate(-1.5 0)">
          <path
            d="M13 64 C13.5 51 15 42 17.5 34 C18.5 30 19 27 19.5 24 L16 6.5 L24.5 17.5 L27.5 5.5 L32 19.5 C35 20.3 37.5 21.8 40 24.4 C44.5 26.2 50 28 54.8 29.8 C58.4 31 59 36.4 56 38 C52.6 39.6 48.2 40.2 44.8 41.2 C41.8 42.2 39.6 44 37.6 47 C36.6 51 36.8 57 37.6 64 Z"
            fill="#fff"
          />
          <path d="M17.6 10 L23.4 17.8 L20.4 20.6 Z M27.8 9.4 L30.6 19.4 L26.4 19.6 Z" fill="#bdebd3" />
          <path d="M33.4 26.6 Q36.3 24.2 39.4 26 Q36.6 28.5 33.4 26.6Z" fill="#08643d" />
          <ellipse cx="56.4" cy="32.6" rx="2.6" ry="2.2" fill="#08643d" />
          <path d="M55.4 37.4 C51.4 38 47.8 37.8 44.8 36.8" fill="none" stroke="#08643d" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M14 49.5 C21 51.6 29.2 51.4 37.2 48.6 L37 53.6 C29.2 56.2 21 56.4 13.7 54.4 Z" fill="#08643d" />
          <path d="M25.6 54.4 C27.4 55.4 29.2 55.6 31 55.4 V58.4 C31 60.4 29.6 61.6 28.3 62.2 C27 61.6 25.6 60.4 25.6 58.4 Z" fill="#f2c14b" />
        </g>
      </g>
    </svg>
  );
}
