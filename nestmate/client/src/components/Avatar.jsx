// Coloured initials for a person. The colour is picked from their id, so it's the same everywhere.
const COLORS = ['#2E5BBA', '#1F8A5B', '#B4502E', '#7A4FB5', '#0F7C8C', '#A3486E'];

function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function Avatar({ user, size = 'md', highlight = false, away = false }) {
  if (!user) return null;
  const color = COLORS[hash(String(user._id ?? user.name)) % COLORS.length];

  return (
    <span
      className={`avatar avatar-${size} ${highlight ? 'avatar-highlight' : ''} ${away ? 'avatar-away' : ''}`}
      style={{ background: color }}
      title={away ? `${user.name} (away)` : user.name}
      aria-hidden="true"
    >
      {initials(user.name)}
    </span>
  );
}
