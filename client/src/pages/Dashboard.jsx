import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleCheck, Palmtree, Pin, ShoppingBasket } from 'lucide-react';
import { api, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { EffortDots, EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { awayUntilLabel, dueLabel, greeting, isAway, longToday, rupees } from '../utils/format.js';
import { useReloadHousehold } from '../context/HouseholdContext.jsx';

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const reloadHousehold = useReloadHousehold();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Fetch everything the dashboard needs at the same time
  const load = useCallback(async () => {
    try {
      const [chores, groceries, balances, leaderboard, notes] = await Promise.all([
        api.get('/chores'),
        api.get('/groceries'),
        api.get('/expenses/balances'),
        api.get('/chores/leaderboard'),
        api.get('/notes'),
      ]);
      setData({
        chores: chores.data,
        groceries: groceries.data,
        balances: balances.data,
        leaderboard: leaderboard.data,
        pinnedNotes: notes.data.filter((n) => n.pinned).slice(0, 3),
      });
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh when a flatmate changes anything shown here
  useLiveRefresh(['chores', 'groceries', 'expenses', 'notes'], load);

  async function comeBack() {
    try {
      await api.delete('/household/away');
      await Promise.all([refreshUser(), reloadHousehold()]);
      toast("Welcome back. You're in the chore rotation again.");
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  async function markDone(chore) {
    try {
      const { data: updated } = await api.post(`/chores/${chore._id}/done`);
      const next = updated.assignedTo;
      toast(next && next._id !== user._id ? `Done. It's ${next.name.split(' ')[0]}'s turn next.` : 'Marked as done.');
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  if (error) return <p className="form-error">{error}</p>;
  if (!data) return <SkeletonPage />;

  const myChores = data.chores.filter((c) => c.assignedTo?._id === user._id);
  const toBuy = data.groceries.filter((g) => !g.bought);
  const myBalance = data.balances.balances.find((b) => b.user._id === user._id)?.amount ?? 0;
  const mySettlements = data.balances.settlements.filter((s) => s.from._id === user._id || s.to._id === user._id);
  const maxPoints = Math.max(1, ...data.leaderboard.map((l) => l.points));

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} subtitle={longToday()} />

      {isAway(user) && (
        <div className="notice notice-away">
          <Palmtree size={20} />
          <p>
            <strong>You're on vacation mode until {awayUntilLabel(user)}.</strong> Chores skip you until then.
          </p>
          <button className="btn btn-secondary btn-sm" onClick={comeBack}>I'm back</button>
        </div>
      )}

      <div className="dash-grid">
        <div className="dash-main">
          <section className="panel">
            <div className="panel-head">
              <h2>Your turn</h2>
              <Link to="/chores" className="panel-link">All chores</Link>
            </div>
            {myChores.length === 0 ? (
              <EmptyState icon={CircleCheck} title="You're all caught up" text="No chores are waiting on you right now." />
            ) : (
              <ul className="task-list">
                {myChores.map((chore) => {
                  const due = dueLabel(chore.dueDate);
                  return (
                    <li key={chore._id} className={due.tone === 'overdue' ? 'is-overdue' : ''}>
                      <div className="task-text">
                        <strong>{chore.title}</strong>
                        <div className="task-meta">
                          <span className={`badge badge-${due.tone}`}>{due.text}</span>
                          <EffortDots points={chore.points} />
                        </div>
                      </div>
                      <button className="btn btn-secondary btn-sm" onClick={() => markDone(chore)}>
                        Mark done
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Shopping list</h2>
              <Link to="/groceries" className="panel-link">Open list</Link>
            </div>
            {toBuy.length === 0 ? (
              <EmptyState icon={ShoppingBasket} title="Nothing to buy" text="Add items when the flat runs low." />
            ) : (
              <div className="pill-cloud">
                {toBuy.slice(0, 10).map((g) => (
                  <span key={g._id} className="pill">
                    {g.name}
                    {g.quantity && <em>{g.quantity}</em>}
                  </span>
                ))}
                {toBuy.length > 10 && <span className="pill pill-more">{toBuy.length - 10} more</span>}
              </div>
            )}
          </section>
        </div>

        <div className="dash-side">
          <section className="panel balance-panel">
            <h2>Your balance</h2>
            <p className={`balance-amount ${myBalance > 0 ? 'is-positive' : myBalance < 0 ? 'is-negative' : ''}`}>
              {rupees(Math.abs(myBalance))}
            </p>
            <p className="text-muted">
              {myBalance > 0 ? 'Your flatmates owe you this.' : myBalance < 0 ? 'You owe this to your flatmates.' : "You're settled up."}
            </p>

            {mySettlements.length > 0 && (
              <ul className="mini-settlements">
                {mySettlements.map((s) => {
                  const iPay = s.from._id === user._id;
                  const other = iPay ? s.to : s.from;
                  return (
                    <li key={`${s.from._id}-${s.to._id}`}>
                      <Avatar user={other} size="sm" />
                      <span className="mini-label">{iPay ? `Pay ${other.name.split(' ')[0]}` : `${other.name.split(' ')[0]} pays you`}</span>
                      <strong className="money">{rupees(s.amount)}</strong>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link to="/expenses" className="btn btn-secondary btn-block btn-sm">
              Go to expenses <ArrowRight size={15} />
            </Link>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Chore points</h2>
              <span className="text-subtle">Last 30 days</span>
            </div>
            <ul className="leaderboard">
              {data.leaderboard.map((row) => (
                <li key={row.user._id}>
                  <Avatar user={row.user} size="sm" />
                  <div className="leader-body">
                    <div className="leader-line">
                      <span>{row.user._id === user._id ? 'You' : row.user.name}</span>
                      <strong>{row.points}</strong>
                    </div>
                    <div className="meter">
                      <span style={{ width: `${(row.points / maxPoints) * 100}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {data.pinnedNotes.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <h2>Pinned notes</h2>
                <Link to="/notes" className="panel-link">All notes</Link>
              </div>
              <ul className="pinned-notes">
                {data.pinnedNotes.map((note) => (
                  <li key={note._id} className={`note-${note.color}`}>
                    <Pin size={14} className="pinned-icon" aria-hidden="true" />
                    {note.title && <strong>{note.title}</strong>}
                    {note.body && <p>{note.body}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
