// The Nestmate mark: a turmeric house on an ink tile
export default function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
      <rect width="32" height="32" rx="8" fill="#18233A" />
      <path d="M8 15.5 16 9l8 6.5V24h-5.5v-5h-5v5H8z" fill="#E3A21A" />
    </svg>
  );
}
