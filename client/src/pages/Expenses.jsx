import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowRight, HandCoins, ImagePlus, Paperclip, Plus, Receipt, Smartphone, Trash2, X } from 'lucide-react';
import { api, fileUrl, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useHousehold } from '../context/HouseholdContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Modal, { ConfirmModal } from '../components/Modal.jsx';
import ProfileModal from '../components/ProfileModal.jsx';
import { EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { rupees, shortDate } from '../utils/format.js';
import { upiLink } from '../utils/upi.js';
import { CATEGORIES, categoryOf, guessCategory } from '../utils/categories.js';
import { compressPhoto, formatBytes, MAX_ORIGINAL_MB, PhotoError } from '../utils/images.js';

const firstName = (person) => person?.name.split(' ')[0] ?? '';
const PHOTO_TYPES = 'image/*';


async function uploadReceipt(expenseId, file) {
  const form = new FormData();
  form.append('receipt', file);
  const { data } = await api.post(`/expenses/${expenseId}/receipt`, form);
  return data;
}

export default function Expenses() {
  const { user } = useAuth();
  const toast = useToast();
  const [expenses, setExpenses] = useState(null);
  const [summary, setSummary] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [toPay, setToPay] = useState(null); // settlement being paid by UPI
  const [toSettle, setToSettle] = useState(null); // settlement being marked as paid
  const [toDelete, setToDelete] = useState(null);
  const [viewing, setViewing] = useState(null); // expense whose bill photo is open
  const [recategorising, setRecategorising] = useState(null); // expense whose category is being changed
  const [error, setError] = useState('');
  const attachInput = useRef(null);
  const attachTarget = useRef(null);

  const load = useCallback(async () => {
    try {
      const [list, balances] = await Promise.all([api.get('/expenses'), api.get('/expenses/balances')]);
      setExpenses(list.data);
      setSummary(balances.data);
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(['expenses', 'household'], load);

  // Keep an open photo viewer in sync after replacing or removing the photo
  useEffect(() => {
    if (viewing && expenses) setViewing(expenses.find((e) => e._id === viewing._id) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses]);

  async function settle(payment) {
    try {
      await api.post('/expenses/settle', { to: payment.to._id, amount: payment.amount });
      toast(`Payment of ${rupees(payment.amount)} to ${firstName(payment.to)} recorded.`);
      setToSettle(null);
      setToPay(null);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  async function deleteExpense() {
    try {
      await api.delete(`/expenses/${toDelete._id}`);
      toast('Expense deleted');
      setToDelete(null);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  function pickPhotoFor(expense) {
    attachTarget.current = expense;
    attachInput.current.value = '';
    attachInput.current.click();
  }

  async function onPhotoPicked(e) {
    const file = e.target.files?.[0];
    const expense = attachTarget.current;
    if (!file || !expense) return;
    try {
      const small = await compressPhoto(file); // shrink to about 300 KB first
      await uploadReceipt(expense._id, small);
      toast(expense.receipt ? 'Bill photo replaced' : 'Bill photo attached');
      load();
    } catch (err) {
      toast(err instanceof PhotoError ? err.message : `The photo wasn't saved: ${getError(err)}`, 'error');
    }
  }

  async function removePhoto(expense) {
    try {
      await api.delete(`/expenses/${expense._id}/receipt`);
      toast('Bill photo removed');
      setViewing(null);
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  if (error && !expenses) return <p className="form-error">{error}</p>;
  if (!expenses) return <SkeletonPage />;

  const nameFor = (person) => (person._id === user._id ? 'You' : person.name);
  const canManage = (e) => e.createdBy === user._id || e.paidBy._id === user._id;
  const myBalance = summary.balances.find((b) => b.user._id === user._id)?.amount ?? 0;

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle="Shared bills, who paid them, and the fewest payments to settle everyone up."
        action={
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={18} /> Add expense
          </button>
        }
      />

      {myBalance > 0 && !user.upiId && (
        <div className="notice">
          <Smartphone size={20} />
          <p>
            <strong>Get paid back faster.</strong> Add your UPI ID and flatmates can pay you {rupees(myBalance)} in one tap.
          </p>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowProfile(true)}>Add UPI ID</button>
        </div>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Balances</h2>
        </div>
        <ul className="balance-grid">
          {summary.balances.map((b) => (
            <li key={b.user._id}>
              <Avatar user={b.user} />
              <div>
                <span className="balance-name">{nameFor(b.user)}</span>
                <span className={`balance-value ${b.amount > 0 ? 'is-positive' : b.amount < 0 ? 'is-negative' : ''}`}>
                  {b.amount > 0 ? `Gets back ${rupees(b.amount)}` : b.amount < 0 ? `Owes ${rupees(-b.amount)}` : 'Settled up'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Settle up</h2>
          {summary.settlements.length > 0 && (
            <span className="text-subtle">
              {summary.settlements.length} payment{summary.settlements.length > 1 ? 's' : ''} clear every balance
            </span>
          )}
        </div>
        {summary.settlements.length === 0 ? (
          <EmptyState icon={HandCoins} title="Everyone is settled up" text="New expenses will show who needs to pay whom." />
        ) : (
          <ul className="settle-list">
            {summary.settlements.map((p) => {
              const iPay = p.from._id === user._id;
              return (
                <li key={`${p.from._id}-${p.to._id}`}>
                  <div className="settle-people">
                    <Avatar user={p.from} size="sm" />
                    <ArrowRight size={16} className="text-subtle" />
                    <Avatar user={p.to} size="sm" />
                    <span>
                      <strong>{nameFor(p.from)}</strong> {iPay ? 'pay' : 'pays'}{' '}
                      <strong>{p.to._id === user._id ? 'you' : p.to.name}</strong>
                      {iPay && !p.to.upiId && (
                        <small className="settle-hint">{firstName(p.to)} hasn't added a UPI ID yet</small>
                      )}
                    </span>
                  </div>
                  <strong className="money">{rupees(p.amount)}</strong>
                  <div className="settle-actions">
                    {iPay && p.to.upiId && (
                      <button className="btn btn-primary btn-sm" onClick={() => setToPay(p)}>
                        <Smartphone size={15} /> Pay with UPI
                      </button>
                    )}
                    {iPay && (
                      <button
                        className={p.to.upiId ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
                        onClick={() => setToSettle(p)}
                      >
                        Mark as paid
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>History</h2>
        </div>
        {expenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No expenses yet"
            text="Add rent, electricity, Wi-Fi or anything else the flat shares."
            action={
              <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
                <Plus size={18} /> Add the first expense
              </button>
            }
          />
        ) : (
          <div className="ledger" role="table" aria-label="Expense history">
            <div className="ledger-row ledger-head" role="row">
              <span role="columnheader">Description</span>
              <span role="columnheader">Paid by</span>
              <span role="columnheader">Date</span>
              <span role="columnheader" className="num">Amount</span>
              <span role="columnheader" aria-label="Actions" />
            </div>
            {expenses.map((e) => (
              <div key={e._id} className={`ledger-row ${e.isSettlement ? 'is-settlement' : ''}`} role="row">
                <span role="cell" className="ledger-desc">
                  {e.receipt ? (
                    <button className="ledger-thumb" onClick={() => setViewing(e)} aria-label={`View bill photo for ${e.description}`}>
                      <img src={fileUrl(e.receipt.url)} alt="" loading="lazy" />
                    </button>
                  ) : (
                    <span className="ledger-icon" title={e.isSettlement ? 'Repayment' : categoryOf(e.category).label}>
                      {e.isSettlement ? <HandCoins size={16} /> : <CategoryIcon id={e.category} />}
                    </span>
                  )}
                  <span>
                    <strong>{e.isSettlement ? 'Repayment' : e.description}</strong>
                    <small>
                      {e.isSettlement ? (
                        `to ${e.splitAmong[0] ? nameFor(e.splitAmong[0]) : 'a flatmate'}`
                      ) : (
                        <>
                          {canManage(e) ? (
                            <button className="cat-link" onClick={() => setRecategorising(e)} title="Change category">
                              {categoryOf(e.category).short}
                            </button>
                          ) : (
                            categoryOf(e.category).short
                          )}
                          {`, split ${e.splitAmong.length === 1 ? 'with 1 person' : `${e.splitAmong.length} ways`}`}
                        </>
                      )}
                    </small>
                  </span>
                </span>
                <span role="cell" className="ledger-payer">
                  <Avatar user={e.paidBy} size="xs" />
                  {nameFor(e.paidBy)}
                </span>
                <span role="cell" className="text-muted">{shortDate(e.date)}</span>
                <span role="cell" className="num money">{rupees(e.amount)}</span>
                <span role="cell" className="ledger-actions">
                  {e.receipt ? (
                    <button className="icon-btn" onClick={() => setViewing(e)} aria-label="View bill photo" title="View bill photo">
                      <Paperclip size={16} />
                    </button>
                  ) : (
                    canManage(e) && (
                      <button className="icon-btn" onClick={() => pickPhotoFor(e)} aria-label="Attach a bill photo" title="Attach a bill photo">
                        <ImagePlus size={16} />
                      </button>
                    )
                  )}
                  {e.createdBy === user._id && (
                    <button className="icon-btn" onClick={() => setToDelete(e)} aria-label="Delete expense" title="Delete">
                      <Trash2 size={16} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* One hidden file picker shared by every "attach photo" button */}
      <input ref={attachInput} type="file" accept={PHOTO_TYPES} hidden onChange={onPhotoPicked} />

      <AddExpenseModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onAdded={(expense, photoError) => {
          setShowAdd(false);
          toast(`${expense.description} added. ${rupees(expense.amount)} split ${expense.splitAmong.length} ways.`);
          if (photoError) toast(`The expense was saved, but the photo wasn't: ${photoError}`, 'error');
          load();
        }}
      />

      <UpiPayModal payment={toPay} onClose={() => setToPay(null)} onPaid={() => settle(toPay)} />

      <ReceiptModal
        expense={viewing}
        canManage={viewing ? canManage(viewing) : false}
        onClose={() => setViewing(null)}
        onReplace={() => pickPhotoFor(viewing)}
        onRemove={() => removePhoto(viewing)}
      />

      <ProfileModal open={showProfile} onClose={() => setShowProfile(false)} />

      <CategoryModal
        expense={recategorising}
        onClose={() => setRecategorising(null)}
        onSaved={(expense) => {
          setRecategorising(null);
          toast(`Moved to ${categoryOf(expense.category).short}`);
          load();
        }}
      />

      <ConfirmModal
        open={Boolean(toSettle)}
        title="Record this payment?"
        message={toSettle ? `Confirm you've paid ${toSettle.to.name} ${rupees(toSettle.amount)} by UPI, cash or bank transfer. This updates everyone's balance.` : ''}
        confirmLabel="Record payment"
        onConfirm={() => settle(toSettle)}
        onClose={() => setToSettle(null)}
      />

      <ConfirmModal
        open={Boolean(toDelete)}
        title="Delete this expense?"
        message={toDelete ? `"${toDelete.isSettlement ? 'Repayment' : toDelete.description}" for ${rupees(toDelete.amount)} will be removed and balances recalculated.` : ''}
        confirmLabel="Delete expense"
        onConfirm={deleteExpense}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

// Pay a flatmate: QR code to scan on desktop, deep link that opens a UPI app on phones
function UpiPayModal({ payment, onClose, onPaid }) {
  const link = payment ? upiLink({ upiId: payment.to.upiId, name: payment.to.name, amount: payment.amount }) : '';

  return (
    <Modal open={Boolean(payment)} onClose={onClose} title={payment ? `Pay ${firstName(payment.to)}` : ''} width={400}>
      {payment && (
        <div className="upi-pay">
          <p className="upi-amount money">{rupees(payment.amount)}</p>
          <p className="text-muted">
            to {payment.to.name} <span className="upi-id">{payment.to.upiId}</span>
          </p>

          <div className="upi-qr">
            <QRCodeSVG value={link} size={188} marginSize={0} fgColor="#18233A" />
          </div>
          <p className="text-subtle upi-help">Scan with GPay, PhonePe, Paytm or any UPI app.</p>

          <a className="btn btn-secondary btn-block" href={link}>
            <Smartphone size={16} /> Open a UPI app on this phone
          </a>

          <div className="upi-done">
            <p className="text-muted">Once the money has gone through:</p>
            <button className="btn btn-primary btn-block" onClick={onPaid}>
              I've paid, record it
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ReceiptModal({ expense, canManage, onClose, onReplace, onRemove }) {
  const url = expense?.receipt ? fileUrl(expense.receipt.url) : '';
  return (
    <Modal
      open={Boolean(expense?.receipt)}
      onClose={onClose}
      title={expense ? (expense.isSettlement ? 'Payment proof' : expense.description) : ''}
      description={expense ? `${rupees(expense.amount)}, paid by ${expense.paidBy.name} on ${shortDate(expense.date)}` : ''}
      width={560}
    >
      {expense?.receipt && (
        <>
          <a href={url} target="_blank" rel="noreferrer" className="receipt-view">
            <img src={url} alt={`Bill photo for ${expense.description}`} />
          </a>
          <div className="modal-actions receipt-actions">
            <a href={url} target="_blank" rel="noreferrer" className="link-btn">Open full size</a>
            {canManage && (
              <>
                <button className="btn btn-secondary btn-sm" onClick={onRemove}>Remove</button>
                <button className="btn btn-secondary btn-sm" onClick={onReplace}>Replace photo</button>
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

function AddExpenseModal({ open, onClose, onAdded }) {
  const { user } = useAuth();
  const household = useHousehold();
  const everyone = household.members.map((m) => m._id);
  const blank = { description: '', amount: '', paidBy: user._id, splitAmong: everyone };

  const [form, setForm] = useState(blank);
  const [category, setCategory] = useState('other');
  const [categoryPicked, setCategoryPicked] = useState(false); // stop guessing once you choose
  const [photo, setPhoto] = useState(null); // already compressed, ready to upload
  const [preparing, setPreparing] = useState(false);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Show a thumbnail of the chosen photo, and free the memory when it changes
  useEffect(() => {
    if (!photo) return setPreview('');
    const objectUrl = URL.createObjectURL(photo);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  function toggle(id) {
    const split = form.splitAmong.includes(id) ? form.splitAmong.filter((x) => x !== id) : [...form.splitAmong, id];
    setForm({ ...form, splitAmong: split });
  }

  function describe(value) {
    setForm({ ...form, description: value });
    if (!categoryPicked) setCategory(guessCategory(value)); // guess while typing
  }

  async function choosePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPreparing(true);
    try {
      setPhoto(await compressPhoto(file)); // shrink now, so the preview shows what will be uploaded
    } catch (err) {
      setError(err instanceof PhotoError ? err.message : "Couldn't process this photo. Try another one.");
    } finally {
      setPreparing(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.splitAmong.length === 0) return setError('Choose at least one person to split with.');
    setBusy(true);
    try {
      const { data } = await api.post('/expenses', { ...form, amount: Number(form.amount), category });
      let photoError = null;
      if (photo) {
        try {
          await uploadReceipt(data._id, photo);
        } catch (err) {
          photoError = getError(err);
        }
      }
      setForm(blank);
      setCategory('other');
      setCategoryPicked(false);
      setPhoto(null);
      onAdded(data, photoError);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  const amount = Number(form.amount) || 0;
  const share = form.splitAmong.length ? amount / form.splitAmong.length : 0;

  return (
    <Modal open={open} onClose={onClose} title="Add expense" description="Split a shared bill with some or all of the flat.">
      <form onSubmit={submit} className="modal-form">
        <label className="field">
          <span>What was it for?</span>
          <input
            autoFocus
            placeholder="Electricity bill, December"
            value={form.description}
            onChange={(e) => describe(e.target.value)}
            maxLength={100}
            required
          />
        </label>

        <fieldset className="field">
          <legend>
            Category {!categoryPicked && form.description && <span className="text-subtle">(guessed, tap to change)</span>}
          </legend>
          <CategoryChips
            value={category}
            onChange={(id) => {
              setCategory(id);
              setCategoryPicked(true);
            }}
          />
        </fieldset>

        <div className="field-row">
          <label className="field">
            <span>Amount</span>
            <span className="money-input">
              <span>₹</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />
            </span>
          </label>
          <label className="field">
            <span>Paid by</span>
            <select value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })}>
              {household.members.map((m) => (
                <option key={m._id} value={m._id}>{m._id === user._id ? 'You' : m.name}</option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="field">
          <legend>Split between</legend>
          <div className="person-toggles">
            {household.members.map((m) => {
              const on = form.splitAmong.includes(m._id);
              return (
                <label key={m._id} className={on ? 'on' : ''}>
                  <input type="checkbox" checked={on} onChange={() => toggle(m._id)} />
                  <Avatar user={m} size="xs" />
                  {m._id === user._id ? 'You' : m.name.split(' ')[0]}
                </label>
              );
            })}
          </div>
          {amount > 0 && form.splitAmong.length > 0 && (
            <small className="split-preview">
              About <strong>{rupees(share)}</strong> each for {form.splitAmong.length}{' '}
              {form.splitAmong.length === 1 ? 'person' : 'people'}
            </small>
          )}
        </fieldset>

        <div className="field">
          <span>Bill photo (optional)</span>
          {photo ? (
            <div className="photo-chosen">
              <img src={preview} alt="" />
              <span className="photo-name">
                {photo.name}
                <small>{formatBytes(photo.size)}, ready to upload</small>
              </span>
              <button type="button" className="icon-btn" onClick={() => setPhoto(null)} aria-label="Remove photo">
                <X size={16} />
              </button>
            </div>
          ) : (
            <label className={`photo-drop ${preparing ? 'is-busy' : ''}`}>
              <input type="file" accept={PHOTO_TYPES} onChange={choosePhoto} disabled={preparing} />
              <ImagePlus size={18} />
              <span>{preparing ? 'Preparing photo…' : 'Add a photo of the bill'}</span>
              <small>Any photo up to {MAX_ORIGINAL_MB} MB. It's shrunk before uploading.</small>
            </label>
          )}
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || preparing}>{busy ? 'Adding…' : 'Add expense'}</button>
        </div>
      </form>
    </Modal>
  );
}

// Category picker shared by the add form and the change-category window
function CategoryChips({ value, onChange }) {
  return (
    <div className="category-chips" role="radiogroup" aria-label="Category">
      {CATEGORIES.map((c) => {
        const on = value === c.id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            className={on ? 'on' : ''}
            onClick={() => onChange(c.id)}
            title={c.label}
          >
            <i className="swatch-dot" style={{ background: categoryOf(c.id).color }} />
            <c.icon size={15} aria-hidden="true" />
            {c.short}
          </button>
        );
      })}
    </div>
  );
}

function CategoryModal({ expense, onClose, onSaved }) {
  const toast = useToast();

  async function choose(id) {
    if (id === expense.category) return onClose();
    try {
      const { data } = await api.patch(`/expenses/${expense._id}`, { category: id });
      onSaved(data);
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  return (
    <Modal open={Boolean(expense)} onClose={onClose} title="Change category" description={expense?.description} width={460}>
      {expense && <CategoryChips value={expense.category ?? 'other'} onChange={choose} />}
    </Modal>
  );
}

function CategoryIcon({ id, size = 16 }) {
  const Icon = categoryOf(id).icon;
  return <Icon size={size} aria-hidden="true" />;
}
