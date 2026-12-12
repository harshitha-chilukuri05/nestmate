import { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api.js';
import Logo from '../components/Logo.jsx';
import RotationChain from '../components/RotationChain.jsx';
import Avatar from '../components/Avatar.jsx';

// Sample flatmates for the preview on the left panel
const ASHA = { _id: 'u1', name: 'Asha Rao' };
const RAVI = { _id: 'u2', name: 'Ravi Kumar' };
const MEERA = { _id: 'u3', name: 'Meera Iyer' };

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isLogin = mode === 'login';
  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-story">
        <div className="auth-brand">
          <Logo size={36} />
          <span>Nestmate</span>
        </div>

        <h1>Run your flat without the group-chat arguments.</h1>
        <p>Chores take turns on their own. Groceries live on one list. Bills split themselves, and settling up takes the fewest payments possible.</p>

        <div className="auth-preview" aria-hidden="true">
          <div className="preview-card">
            <div className="preview-row">
              <strong>Take out the trash</strong>
              <span className="badge badge-today">Due today</span>
            </div>
            <RotationChain rotation={[ASHA, RAVI, MEERA]} currentIndex={0} />
            <span className="preview-note">Asha's turn, then Ravi</span>
          </div>
          <div className="preview-card preview-settle">
            <Avatar user={RAVI} size="sm" />
            <ArrowRight size={16} />
            <Avatar user={ASHA} size="sm" />
            <span className="preview-label">Ravi pays Asha</span>
            <strong className="money">₹420.00</strong>
          </div>
        </div>
      </section>

      <section className="auth-form-wrap">
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-mobile-brand">
            <Logo size={32} />
            <span>Nestmate</span>
          </div>
          <h2>{isLogin ? 'Log in to your home' : 'Create your account'}</h2>
          <p className="text-muted">
            {isLogin ? 'Welcome back. Your flatmates have been busy.' : 'It takes a minute. Then create a home or join one.'}
          </p>

          {!isLogin && (
            <label className="field">
              <span>Full name</span>
              <input name="name" value={form.name} onChange={update} autoComplete="name" required />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="input-with-button">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                minLength={6}
                value={form.password}
                onChange={update}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                required
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {!isLogin && <small className="text-muted">At least 6 characters.</small>}
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>

          <p className="auth-switch">
            {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setMode(isLogin ? 'register' : 'login');
                setError('');
              }}
            >
              {isLogin ? 'Sign up' : 'Log in'}
            </button>
          </p>
        </form>
      </section>
    </div>
  );
}
