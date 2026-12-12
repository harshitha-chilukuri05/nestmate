import { NavLink } from 'react-router-dom';
import { ChartColumn, Check, Copy, LayoutDashboard, ListChecks, LogOut, Moon, Settings, ShoppingBasket, StickyNote, Sun, Wallet } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useHousehold } from '../context/HouseholdContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from './Avatar.jsx';
import Logo from './Logo.jsx';
import ProfileModal from './ProfileModal.jsx';
import { awayUntilLabel, isAway } from '../utils/format.js';

const LINKS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/chores', label: 'Chores', icon: ListChecks },
  { to: '/groceries', label: 'Groceries', icon: ShoppingBasket },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/insights', label: 'Insights', icon: ChartColumn },
  { to: '/notes', label: 'Notes', icon: StickyNote },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const household = useHousehold();
  const { connected } = useRealtime();
  const { theme, toggle: toggleTheme } = useTheme();
  const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(household.inviteCode);
      setCopied(true);
      toast('Invite code copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Copy blocked by the browser. Select the code and copy it instead.', 'error');
    }
  }

  return (
    <>
      {/* Phones: a slim top bar instead of the sidebar */}
      <header className="mobile-bar">
        <Logo size={28} />
        <strong>{household.name}</strong>
        <span className={`live-dot ${connected ? 'on' : ''}`} title={connected ? 'Live updates on' : 'Reconnecting'} />
        <button className="invite-chip" onClick={copyCode}>
          {household.inviteCode}
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
        <button className="icon-btn" onClick={() => setShowProfile(true)} aria-label="Settings">
          <Settings size={18} />
        </button>
        <button className="icon-btn" onClick={logout} aria-label="Log out">
          <LogOut size={18} />
        </button>
      </header>

      <aside className="sidebar">
        <div className="sidebar-brand">
          <Logo size={36} />
          <div>
            <strong>{household.name}</strong>
            <span>
              {household.members.length} {household.members.length === 1 ? 'flatmate' : 'flatmates'}
            </span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-invite">
          <p>Invite a flatmate</p>
          <button onClick={copyCode} aria-label={`Copy invite code ${household.inviteCode}`}>
            <code>{household.inviteCode}</code>
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
          <span>They enter this code after signing up.</span>
        </div>

        <div className="sidebar-members">
          <div className="sidebar-avatars">
            {household.members.map((m) => (
              <Avatar key={m._id} user={m} size="sm" away={isAway(m)} />
            ))}
          </div>
          <span className="sidebar-live">
            <span className={`live-dot ${connected ? 'on' : ''}`} />
            {connected ? 'Live' : 'Reconnecting'}
            <button className="icon-btn theme-btn" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </span>
        </div>

        <div className="sidebar-user">
          <button className="sidebar-profile" onClick={() => setShowProfile(true)} title="Settings">
            <Avatar user={user} />
            <span className="sidebar-user-text">
              <strong>{user.name}</strong>
              <span>{isAway(user) ? `Away until ${awayUntilLabel(user)}` : user.upiId || 'Add your UPI ID'}</span>
            </span>
            <Settings size={16} className="sidebar-gear" />
          </button>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <ProfileModal open={showProfile} onClose={() => setShowProfile(false)} />
    </>
  );
}
