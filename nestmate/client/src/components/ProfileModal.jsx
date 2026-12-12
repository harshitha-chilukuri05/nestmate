import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Monitor, Moon, Palmtree, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { api, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useHousehold, useReloadHousehold } from '../context/HouseholdContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { awayUntilLabel, isAway, rupees, toDateInput } from '../utils/format.js';
import { UPI_PATTERN } from '../utils/upi.js';
import Modal from './Modal.jsx';

const MAX_AWAY_DAYS = 90;

// Settings: your profile, vacation mode, and leaving the flat
export default function ProfileModal({ open, onClose }) {
  const { user } = useAuth();
  return (
    <Modal open={open} onClose={onClose} title="Settings" description={user.email} width={500}>
      <ProfileSection onSaved={onClose} />
      <hr className="modal-divider" />
      <AppearanceSection />
      <hr className="modal-divider" />
      <AwaySection />
      <hr className="modal-divider" />
      <LeaveSection onClose={onClose} />
    </Modal>
  );
}

function ProfileSection({ onSaved }) {
  const { user, refreshUser } = useAuth();
  const reloadHousehold = useReloadHousehold();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, upiId: user.upiId || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.patch('/auth/me', form);
      await Promise.all([refreshUser(), reloadHousehold()]);
      toast('Profile saved');
      onSaved();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="settings-section">
      <h3>Profile</h3>
      <label className="field">
        <span>Name</span>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} required />
      </label>

      <label className="field">
        <span>UPI ID</span>
        <input
          placeholder="yourname@okhdfcbank"
          value={form.upiId}
          onChange={(e) => setForm({ ...form, upiId: e.target.value.trim() })}
          pattern={UPI_PATTERN}
          title="A UPI ID looks like name@bank, for example asha@okhdfcbank"
          autoComplete="off"
        />
        <small className="text-muted">
          Flatmates who owe you can pay with one tap. Find your UPI ID in GPay, PhonePe or Paytm under your profile. Leave it
          empty to hide it.
        </small>
      </label>

      {error && <p className="form-error">{error}</p>}
      <div className="settings-actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      </div>
    </form>
  );
}

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Same as device', icon: Monitor },
];

function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  return (
    <fieldset className="settings-section field">
      <legend className="settings-legend">Appearance</legend>
      <div className="segmented">
        {THEMES.map(({ value, label, icon: Icon }) => (
          <label key={value} className={preference === value ? 'on' : ''}>
            <input type="radio" name="theme" value={value} checked={preference === value} onChange={() => setPreference(value)} />
            <Icon size={15} aria-hidden="true" /> {label}
          </label>
        ))}
      </div>
      <small className="text-muted">Saved on this device only.</small>
    </fieldset>
  );
}

function AwaySection() {
  const { user, refreshUser } = useAuth();
  const reloadHousehold = useReloadHousehold();
  const toast = useToast();
  const today = new Date();
  const maxDate = new Date(today.getTime() + MAX_AWAY_DAYS * 24 * 60 * 60 * 1000);
  const [until, setUntil] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const away = isAway(user);

  async function run(request, message) {
    setError('');
    setBusy(true);
    try {
      const { data } = await request();
      await Promise.all([refreshUser(), reloadHousehold()]);
      toast(typeof message === 'function' ? message(data) : message);
      setUntil('');
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  function goAway(e) {
    e.preventDefault();
    // Away until the very end of the chosen day, in your own time zone
    const end = new Date(`${until}T23:59:59`);
    run(
      () => api.put('/household/away', { until: end.toISOString() }),
      (data) =>
        data.handedOver > 0
          ? `Vacation mode on. ${data.handedOver} chore${data.handedOver > 1 ? 's were' : ' was'} passed to your flatmates.`
          : 'Vacation mode on. Chores will skip you until you are back.'
    );
  }

  return (
    <section className="settings-section">
      <h3>Going away?</h3>
      {away ? (
        <div className="away-status">
          <Palmtree size={20} />
          <p>
            You're away until <strong>{awayUntilLabel(user)}</strong>. Chores skip you until then, and you'll rejoin the rotation
            automatically after that.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => run(() => api.delete('/household/away'), "Welcome back. You're in the chore rotation again.")}
          >
            I'm back
          </button>
        </div>
      ) : (
        <form onSubmit={goAway}>
          <p className="text-muted settings-help">
            Going home for the holidays or travelling for work? Turn on vacation mode and your chores pass to your flatmates
            while you're gone. Expenses still work as normal.
          </p>
          <div className="away-form">
            <label className="field">
              <span>Last day away</span>
              <input
                type="date"
                value={until}
                min={toDateInput(today)}
                max={toDateInput(maxDate)}
                onChange={(e) => setUntil(e.target.value)}
                required
              />
            </label>
            <button className="btn btn-secondary" disabled={busy}>
              <Palmtree size={16} /> Turn on vacation mode
            </button>
          </div>
        </form>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}

function LeaveSection({ onClose }) {
  const { user, refreshUser } = useAuth();
  const household = useHousehold();
  const toast = useToast();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(null); // your balance in rupees, null while loading
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLast = household.members.length === 1;

  useEffect(() => {
    api
      .get('/expenses/balances')
      .then(({ data }) => setBalance(data.balances.find((b) => b.user._id === user._id)?.amount ?? 0))
      .catch(() => setBalance(0)); // the server checks again when you leave
  }, [user._id]);

  async function leave() {
    setError('');
    setBusy(true);
    try {
      await api.post('/household/leave');
      toast(isLast ? `You left and ${household.name} was deleted.` : `You left ${household.name}.`);
      onClose();
      await refreshUser(); // you no longer have a household, so the app shows "create or join"
    } catch (err) {
      setError(getError(err));
      setBusy(false);
      setConfirming(false);
    }
  }

  const unsettled = balance !== null && Math.abs(balance) >= 0.01;

  return (
    <section className="settings-section danger-zone">
      <h3>Leave {household.name}</h3>

      {unsettled ? (
        <>
          <p className="text-muted settings-help">
            {balance < 0
              ? `You still owe ${rupees(-balance)}. Settle up before leaving so nobody is left out of pocket.`
              : `Your flatmates still owe you ${rupees(balance)}. Settle up before leaving.`}
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              onClose();
              navigate('/expenses');
            }}
          >
            Go to settle up
          </button>
        </>
      ) : confirming ? (
        <div className="leave-confirm">
          <p>
            {isLast
              ? `You're the last person here, so ${household.name} will be deleted with all its chores, shopping list, expenses, bill photos and notes. This can't be undone.`
              : 'Your chore turns will pass to your flatmates. Past expenses stay in their history. You can join or create another flat afterwards.'}
          </p>
          <div className="settings-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={leave} disabled={busy}>
              {busy ? 'Leaving…' : isLast ? 'Leave and delete flat' : 'Yes, leave flat'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-muted settings-help">
            Moving out? You can leave once you're settled up. Your chores pass to the others automatically.
          </p>
          <button
            type="button"
            className="btn btn-danger-outline btn-sm"
            onClick={() => setConfirming(true)}
            disabled={balance === null}
          >
            <LogOut size={15} /> Leave flat
          </button>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}
