// The watchdog mark: a shield with an open eye, on an accent tile. It follows the theme.
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect width="32" height="32" rx="8" style={{ fill: "var(--acc)" }} />
      <path
        d="M16 5.8c2.5 1.9 5.2 2.8 7.8 2.8v6.4c0 4.8-3.1 7.8-7.8 10-4.7-2.2-7.8-5.2-7.8-10V8.6c2.6 0 5.3-.9 7.8-2.8z"
        fill="none"
        style={{ stroke: "var(--acci)" }}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M11.2 15.2c1.4-2.1 3-3.1 4.8-3.1s3.4 1 4.8 3.1c-1.4 2.1-3 3.1-4.8 3.1s-3.4-1-4.8-3.1z"
        fill="none"
        style={{ stroke: "var(--acci)" }}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="15.2" r="1.7" style={{ fill: "var(--acci)" }} />
    </svg>
  );
}
