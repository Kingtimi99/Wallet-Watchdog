export default function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="wc-lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5BF0B0" />
          <stop offset="1" stopColor="#1FA971" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#wc-lg)" />
      <path
        d="M16 6.5c2.4 1.9 5 2.7 7.5 2.7v6.2c0 4.6-3 7.5-7.5 9.6-4.5-2.1-7.5-5-7.5-9.6V9.2c2.5 0 5.1-.8 7.5-2.7z"
        fill="none"
        stroke="#06231A"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 16h2.2l1.4-3 2 6 1.4-3h2"
        fill="none"
        stroke="#06231A"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}