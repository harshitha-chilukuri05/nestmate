import { useState } from 'react';
import { House, KeyRound } from 'lucide-react';
import { api, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from '../components/Logo.jsx';

export default function HouseholdSetup() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(request) {
    setError('');
    setBusy(true);
    try {
      await request();
      await refreshUser(); // the user now has a household, so App shows the dashboard
    } catch (err) {
      setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <div className="setup">
      <header className="setup-top">
        <Logo size={32} />
        <button className="link-btn" onClick={logout}>Log out</button>
      </header>

      <div className="setup-body">
        <h1>Welcome, {user.name.split(' ')[0]}</h1>
        <p className="page-subtitle">Set up a new home, or join the one your flatmates already made.</p>

        {error && <p className="form-error">{error}</p>}

        <div className="setup-options">
          <form
            className="panel setup-option"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api.post('/household', { name }));
            }}
          >
            <span className="setup-icon"><House size={22} /></span>
            <h2>Start a new home</h2>
            <p className="text-muted">You'll get an invite code to share with flatmates.</p>
            <label className="field">
              <span>Home name</span>
              <input placeholder="Flat 302, Koramangala" value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <button className="btn btn-primary btn-block" disabled={busy}>Create home</button>
          </form>

          <form
            className="panel setup-option"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api.post('/household/join', { inviteCode: code }));
            }}
          >
            <span className="setup-icon setup-icon-alt"><KeyRound size={22} /></span>
            <h2>Join your flatmates</h2>
            <p className="text-muted">Ask whoever set up the home for their 6-letter code.</p>
            <label className="field">
              <span>Invite code</span>
              <input
                className="code-input"
                placeholder="K7Q2MX"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={6}
                required
              />
            </label>
            <button className="btn btn-secondary btn-block" disabled={busy}>Join home</button>
          </form>
        </div>
      </div>
    </div>
  );
}
