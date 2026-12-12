import { ChevronRight } from 'lucide-react';
import Avatar from './Avatar.jsx';

// Shows the turn order starting with whoever's turn it is now: (Asha) > Ravi > Meera
// isAway(id) is optional: people on vacation mode are shown faded
export default function RotationChain({ rotation, currentIndex, isAway = () => false }) {
  if (!rotation?.length) return null;
  const ordered = [...rotation.slice(currentIndex), ...rotation.slice(0, currentIndex)];

  return (
    <ol className="rotation" aria-label={`Turn order: ${ordered.map((m) => m.name).join(', then ')}`}>
      {ordered.map((member, i) => (
        <li key={member._id}>
          <Avatar user={member} size="sm" highlight={i === 0} away={isAway(member._id)} />
          {i < ordered.length - 1 && <ChevronRight size={14} className="rotation-sep" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}
