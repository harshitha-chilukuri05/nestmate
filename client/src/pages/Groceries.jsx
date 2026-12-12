import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, ShoppingBasket, X } from 'lucide-react';
import { api, getError } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { rupees, shortDate } from '../utils/format.js';

export default function Groceries() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [form, setForm] = useState({ name: '', quantity: '' });
  const [selected, setSelected] = useState([]);
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/groceries');
      setItems(data);
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh when a flatmate changes something
  useLiveRefresh(['groceries'], load);

  async function addItem(e) {
    e.preventDefault();
    try {
      await api.post('/groceries', form);
      setForm({ name: '', quantity: '' });
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  function toggle(id) {
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  async function markBought(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/groceries/buy', { itemIds: selected, price: Number(price) || 0 });
      const count = `${data.updated} item${data.updated > 1 ? 's' : ''}`;
      toast(data.expense ? `${count} marked as bought. ${rupees(data.expense.amount)} split with the flat.` : `${count} marked as bought.`);
      setSelected([]);
      setPrice('');
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  async function remove(item) {
    try {
      await api.delete(`/groceries/${item._id}`);
      setSelected((list) => list.filter((x) => x !== item._id));
      load();
    } catch (err) {
      toast(getError(err), 'error');
    }
  }

  if (error && !items) return <p className="form-error">{error}</p>;
  if (!items) return <SkeletonPage />;

  const toBuy = items.filter((i) => !i.bought);
  const bought = items.filter((i) => i.bought);

  return (
    <>
      <PageHeader
        title="Groceries"
        subtitle="One list for the whole flat. Tick what you bought and add the bill to split it with everyone."
      />

      <section className="panel list-panel">
        <form className="quick-add" onSubmit={addItem}>
          <Plus size={18} className="quick-add-icon" aria-hidden="true" />
          <input
            aria-label="Item name"
            placeholder="Add an item"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={50}
            required
          />
          <input
            aria-label="Quantity"
            className="quick-add-qty"
            placeholder="Qty"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            maxLength={20}
          />
          <button className="btn btn-primary btn-sm">Add</button>
        </form>

        {toBuy.length === 0 ? (
          <EmptyState icon={ShoppingBasket} title="The list is empty" text="Add anything the flat is running low on." />
        ) : (
          <ul className="grocery-list">
            {toBuy.map((item) => {
              const isSelected = selected.includes(item._id);
              return (
                <li key={item._id} className={isSelected ? 'is-selected' : ''}>
                  <label className="check">
                    <input type="checkbox" checked={isSelected} onChange={() => toggle(item._id)} />
                    <span className="check-box" aria-hidden="true">
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span className="grocery-name">
                      {item.name}
                      {item.quantity && <span className="qty">{item.quantity}</span>}
                    </span>
                  </label>
                  <span className="added-by">
                    <Avatar user={item.addedBy} size="xs" />
                    <span>{item.addedBy?.name.split(' ')[0]}</span>
                  </span>
                  <button className="icon-btn" onClick={() => remove(item)} aria-label={`Remove ${item.name}`} title="Remove">
                    <X size={17} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {selected.length > 0 && (
        <form className="checkout-bar" onSubmit={markBought}>
          <span className="checkout-count">
            {selected.length} selected
          </span>
          <label className="money-input">
            <span>₹</span>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Total bill (optional)"
              aria-label="Total bill in rupees"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <button className="btn btn-primary">Mark as bought</button>
        </form>
      )}

      {bought.length > 0 && (
        <details className="panel bought-panel">
          <summary>Bought this week ({bought.length})</summary>
          <ul className="bought-list">
            {bought.map((item) => (
              <li key={item._id}>
                <span className="bought-name">{item.name}</span>
                <span className="text-subtle">
                  {item.boughtBy?.name.split(' ')[0]}, {shortDate(item.boughtAt)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
