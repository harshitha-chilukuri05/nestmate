import { useCallback, useEffect, useState } from 'react';
import { Copy, Pencil, Pin, PinOff, Plus, StickyNote, Trash2 } from 'lucide-react';
import { api, getError } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Modal, { ConfirmModal } from '../components/Modal.jsx';
import { EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { shortDate } from '../utils/format.js';

const COLORS = [
  { value: 'yellow', label: 'Yellow' },
  { value: 'blue', label: 'Blue' },
  { value: 'green', label: 'Green' },
  { value: 'pink', label: 'Pink' },
  { value: 'purple', label: 'Purple' },
  { value: 'grey', label: 'Grey' },
];

// Starting points for the notes every flat ends up needing
const TEMPLATES = [
  { title: 'Wi-Fi', body: 'Network: \nPassword: \nProvider and helpline: ', color: 'blue', pinned: true },
  { title: 'House rules', body: '1. Wash your dishes the same day\n2. Quiet after 11 pm on weekdays\n3. Tell the flat before having guests stay over', color: 'yellow', pinned: true },
  { title: 'Landlord', body: 'Name: \nPhone: \nRent due on: \nAccount / UPI for rent: ', color: 'green', pinned: false },
  { title: 'Maid and cook', body: 'Maid: comes at \nCook: comes at \nMonthly pay: \nDays off: ', color: 'pink', pinned: false },
  { title: 'Emergency numbers', body: 'Police: 112\nAmbulance: 108\nBuilding security: \nNearest hospital: ', color: 'purple', pinned: false },
];

const firstName = (person) => person?.name.split(' ')[0] ?? 'Someone';

export default function Notes() {
  const toast = useToast();
  const [notes, setNotes] = useState(null);
  const [editing, setEditing] = useState(null); // null = closed, {} = new note, note = editing it
  const [toDelete, setToDelete] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notes');
      setNotes(data);
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(['notes'], load);

  async function togglePin(note) {
    try {
      await api.patch(`/notes/${note._id}`, { pinned: !note.pinned });
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  async function copy(note) {
    try {
      await navigator.clipboard.writeText([note.title, note.body].filter(Boolean).join('\n'));
      toast('Note copied');
    } catch {
      toast('Copy blocked by the browser. Select the text and copy it instead.', 'error');
    }
  }

  async function deleteNote() {
    try {
      await api.delete(`/notes/${toDelete._id}`);
      toast('Note deleted');
      setToDelete(null);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  if (error && !notes) return <p className="form-error">{error}</p>;
  if (!notes) return <SkeletonPage />;

  const usedTitles = new Set(notes.map((n) => n.title.toLowerCase()));
  const suggestions = TEMPLATES.filter((t) => !usedTitles.has(t.title.toLowerCase()));

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="The flat's shared board for the things everyone keeps asking about. Anyone in the flat can edit."
        action={
          <button className="btn btn-primary" onClick={() => setEditing({})}>
            <Plus size={18} /> New note
          </button>
        }
      />

      {notes.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={StickyNote}
            title="No notes yet"
            text="Start with one of these, or write your own."
            action={<TemplatePicker templates={suggestions} onPick={(t) => setEditing(t)} />}
          />
        </section>
      ) : (
        <>
          {suggestions.length > 0 && (
            <div className="template-row">
              <span className="text-subtle">Quick add</span>
              <TemplatePicker templates={suggestions} onPick={(t) => setEditing(t)} />
            </div>
          )}

          <div className="note-grid">
            {notes.map((note) => (
              <article key={note._id} className={`note-card note-${note.color} ${note.pinned ? 'is-pinned' : ''}`}>
                <header className="note-head">
                  {note.title ? <h3>{note.title}</h3> : <span />}
                  <button
                    className="icon-btn"
                    onClick={() => togglePin(note)}
                    aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                    title={note.pinned ? 'Unpin' : 'Pin to the top and the overview'}
                  >
                    {note.pinned ? <Pin size={16} className="pin-on" /> : <PinOff size={16} />}
                  </button>
                </header>

                {note.body && <p className="note-body">{note.body}</p>}

                <footer className="note-foot">
                  <span>
                    {firstName(note.updatedBy)}, {shortDate(note.updatedAt)}
                  </span>
                  <div className="note-actions">
                    <button className="icon-btn" onClick={() => copy(note)} aria-label="Copy note" title="Copy">
                      <Copy size={15} />
                    </button>
                    <button className="icon-btn" onClick={() => setEditing(note)} aria-label="Edit note" title="Edit">
                      <Pencil size={15} />
                    </button>
                    <button className="icon-btn" onClick={() => setToDelete(note)} aria-label="Delete note" title="Delete">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        </>
      )}

      <NoteModal
        note={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, isNew) => {
          setEditing(null);
          toast(isNew ? 'Note added' : 'Note saved');
          load();
        }}
      />

      <ConfirmModal
        open={Boolean(toDelete)}
        title="Delete this note?"
        message={`${toDelete?.title ? `"${toDelete.title}"` : 'This note'} will be removed for everyone in the flat.`}
        confirmLabel="Delete note"
        onConfirm={deleteNote}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

function TemplatePicker({ templates, onPick }) {
  if (templates.length === 0) return null;
  return (
    <div className="template-chips">
      {templates.map((t) => (
        <button key={t.title} type="button" className={`template-chip note-${t.color}`} onClick={() => onPick(t)}>
          <Plus size={14} /> {t.title}
        </button>
      ))}
    </div>
  );
}

function NoteModal({ note, onClose, onSaved }) {
  const isExisting = Boolean(note?._id);
  const [form, setForm] = useState({ title: '', body: '', color: 'yellow', pinned: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Fill the form from the note (or template) each time the modal opens
  useEffect(() => {
    if (note) {
      setForm({ title: note.title ?? '', body: note.body ?? '', color: note.color ?? 'yellow', pinned: note.pinned ?? false });
      setError('');
    }
  }, [note]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.title.trim() && !form.body.trim()) return setError('Write a title or some text for the note.');
    setBusy(true);
    try {
      const { data } = isExisting ? await api.patch(`/notes/${note._id}`, form) : await api.post('/notes', form);
      onSaved(data, !isExisting);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(note)} onClose={onClose} title={isExisting ? 'Edit note' : 'New note'} width={520}>
      <form onSubmit={submit} className="modal-form">
        <label className="field">
          <span>Title</span>
          <input
            autoFocus
            placeholder="Wi-Fi, house rules, landlord…"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={60}
          />
        </label>

        <label className="field">
          <span>Note</span>
          <textarea
            rows={7}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            maxLength={2000}
            placeholder="Anything the flat needs to know"
          />
          <small className="text-subtle">{form.body.length} / 2000</small>
        </label>

        <fieldset className="field">
          <legend>Colour</legend>
          <div className="swatches">
            {COLORS.map((c) => (
              <label key={c.value} className={`swatch note-${c.value} ${form.color === c.value ? 'on' : ''}`} title={c.label}>
                <input
                  type="radio"
                  name="color"
                  value={c.value}
                  checked={form.color === c.value}
                  onChange={() => setForm({ ...form, color: c.value })}
                  aria-label={c.label}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <label className="toggle">
          <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
          <span className="toggle-track" aria-hidden="true" />
          Pin to the top and show on the overview
        </label>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : isExisting ? 'Save note' : 'Add note'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
