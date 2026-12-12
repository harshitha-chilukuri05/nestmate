import { useCallback, useEffect, useState } from 'react';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import { api, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Modal, { ConfirmModal } from '../components/Modal.jsx';
import RotationChain from '../components/RotationChain.jsx';
import { EffortDots, EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { awayUntilLabel, dueLabel, isAway, shortDate } from '../utils/format.js';
import { useHousehold } from '../context/HouseholdContext.jsx';
import { Palmtree } from 'lucide-react';

const FREQUENCIES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const EFFORTS = [
  { value: 1, label: 'Quick', hint: '5 min' },
  { value: 2, label: 'Normal', hint: '15 min' },
  { value: 3, label: 'Big', hint: '30 min' },
  { value: 5, label: 'Heavy', hint: '1 hr+' },
];

const firstName = (person) => person?.name.split(' ')[0] ?? 'Nobody';

export default function Chores() {
  const { user } = useAuth();
  const household = useHousehold();
  const awayMembers = household.members.filter((m) => isAway(m));
  const awayIds = new Set(awayMembers.map((m) => m._id));
  const toast = useToast();
  const [chores, setChores] = useState(null);
  const [filter, setFilter] = useState('all');
  const [showNew, setShowNew] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/chores');
      setChores(data);
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh when a flatmate changes something
  useLiveRefresh(['chores'], load);

  async function markDone(chore) {
    try {
      const { data } = await api.post(`/chores/${chore._id}/done`);
      const next = data.assignedTo;
      toast(next && next._id !== user._id ? `${chore.title} done. ${firstName(next)} is up next.` : `${chore.title} done.`);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  async function deleteChore() {
    try {
      await api.delete(`/chores/${toDelete._id}`);
      toast('Chore deleted');
      setToDelete(null);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  if (error && !chores) return <p className="form-error">{error}</p>;
  if (!chores) return <SkeletonPage />;

  const mine = chores.filter((c) => c.assignedTo?._id === user._id);
  const overdue = chores.filter((c) => dueLabel(c.dueDate).tone === 'overdue');
  const shown = filter === 'mine' ? mine : filter === 'overdue' ? overdue : chores;

  const tabs = [
    { id: 'all', label: 'All', count: chores.length },
    { id: 'mine', label: 'Your turn', count: mine.length },
    { id: 'overdue', label: 'Overdue', count: overdue.length },
  ];

  return (
    <>
      <PageHeader
        title="Chores"
        subtitle="Each chore takes turns around the flat. Mark it done and it moves to the next person."
        action={
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>
            <Plus size={18} /> New chore
          </button>
        }
      />

      {chores.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={ListChecks}
            title="No chores yet"
            text="Add the jobs that keep the flat running, like trash, dishes or cleaning the bathroom. Everyone takes turns automatically."
            action={
              <button className="btn btn-primary" onClick={() => setShowNew(true)}>
                <Plus size={18} /> Add the first chore
              </button>
            }
          />
        </section>
      ) : (
        <>
          {awayMembers.length > 0 && (
            <p className="away-note">
              <Palmtree size={16} />
              <span>
                {awayMembers
                  .map((m) => (m._id === user._id ? "You're" : `${firstName(m)} is`) + ` away until ${awayUntilLabel(m)}`)
                  .join(', ')}
                . Chores skip {awayMembers.length === 1 && awayMembers[0]._id === user._id ? 'you' : 'them'} until then.
              </span>
            </p>
          )}

          <div className="tabs" role="tablist" aria-label="Filter chores">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={filter === tab.id}
                className={filter === tab.id ? 'tab active' : 'tab'}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
                <span className="tab-count">{tab.count}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <section className="panel">
              <EmptyState
                icon={ListChecks}
                title={filter === 'overdue' ? 'Nothing is overdue' : 'Nothing on your plate'}
                text="Check back when the rotation comes around to you."
              />
            </section>
          ) : (
            <div className="chore-grid">
              {shown.map((chore) => (
                <ChoreCard
                  key={chore._id}
                  chore={chore}
                  isAway={(id) => awayIds.has(id)}
                  isMine={chore.assignedTo?._id === user._id}
                  onDone={() => markDone(chore)}
                  onDelete={() => setToDelete(chore)}
                />
              ))}
            </div>
          )}
        </>
      )}

      <NewChoreModal
        open={showNew}
        onClose={() => setShowNew(false)}
        onCreated={(chore) => {
          setShowNew(false);
          toast(`${chore.title} added. ${firstName(chore.assignedTo)} goes first.`);
          load();
        }}
      />

      <ConfirmModal
        open={Boolean(toDelete)}
        title="Delete this chore?"
        message={`"${toDelete?.title}" and its history will be removed for everyone in the flat.`}
        confirmLabel="Delete chore"
        onConfirm={deleteChore}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

function ChoreCard({ chore, isMine, isAway, onDone, onDelete }) {
  const due = dueLabel(chore.dueDate);
  const last = chore.history[0];

  return (
    <article className={`panel chore-card ${isMine ? 'is-mine' : ''}`}>
      <div className="chore-top">
        <h3>{chore.title}</h3>
        <span className={`badge badge-${due.tone}`}>{due.text}</span>
      </div>

      <div className="chore-facts">
        <span className="text-muted">{FREQUENCIES.find((f) => f.value === chore.frequency)?.label}</span>
        <EffortDots points={chore.points} />
      </div>

      <div className="chore-turn">
        <RotationChain rotation={chore.rotation} currentIndex={chore.currentIndex} isAway={isAway} />
        <p>
          <strong>{isMine ? 'Your turn' : `${firstName(chore.assignedTo)}'s turn`}</strong>
          {chore.nextUp && <span className="text-muted">, then {firstName(chore.nextUp)}</span>}
        </p>
      </div>

      <footer className="chore-foot">
        <span className="text-subtle">
          {last ? `Last done by ${firstName(last.doneBy)} on ${shortDate(last.doneAt)}` : 'Not done yet'}
        </span>
        <div className="chore-actions">
          <button className="icon-btn" onClick={onDelete} aria-label={`Delete ${chore.title}`} title="Delete">
            <Trash2 size={17} />
          </button>
          <button className={isMine ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'} onClick={onDone}>
            {isMine ? 'Mark done' : 'I did it'}
          </button>
        </div>
      </footer>
    </article>
  );
}

function NewChoreModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ title: '', frequency: 'weekly', points: 2 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post('/chores', form);
      setForm({ title: '', frequency: 'weekly', points: 2 });
      onCreated(data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New chore" description="Everyone in the flat will take turns, starting with you.">
      <form onSubmit={submit} className="modal-form">
        <label className="field">
          <span>What needs doing?</span>
          <input
            autoFocus
            placeholder="Take out the trash"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={60}
            required
          />
        </label>

        <fieldset className="field">
          <legend>How often</legend>
          <div className="segmented">
            {FREQUENCIES.map((f) => (
              <label key={f.value} className={form.frequency === f.value ? 'on' : ''}>
                <input
                  type="radio"
                  name="frequency"
                  value={f.value}
                  checked={form.frequency === f.value}
                  onChange={() => setForm({ ...form, frequency: f.value })}
                />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Effort</legend>
          <div className="effort-options">
            {EFFORTS.map((opt) => (
              <label key={opt.value} className={form.points === opt.value ? 'on' : ''}>
                <input
                  type="radio"
                  name="points"
                  checked={form.points === opt.value}
                  onChange={() => setForm({ ...form, points: opt.value })}
                />
                <strong>{opt.label}</strong>
                <span>{opt.hint}</span>
              </label>
            ))}
          </div>
          <small className="text-muted">Bigger chores earn more points on the overview.</small>
        </fieldset>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add chore'}</button>
        </div>
      </form>
    </Modal>
  );
}
