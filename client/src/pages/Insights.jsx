import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChevronLeft, ChevronRight, Table2 } from 'lucide-react';
import { api, getError } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveRefresh } from '../context/RealtimeContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { EmptyState, PageHeader, SkeletonPage } from '../components/ui.jsx';
import { CATEGORIES, categoryOf } from '../utils/categories.js';
import { rupees, shortDate } from '../utils/format.js';

// ---------- month helpers ("YYYY-MM") ----------
const pad = (n) => String(n).padStart(2, '0');
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const toDate = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1);
};
const shiftMonth = (month, delta) => {
  const d = toDate(month);
  d.setMonth(d.getMonth() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const monthName = (month, style = 'long') =>
  toDate(month).toLocaleDateString('en-IN', style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' });

// ₹950, ₹12K, ₹1.5L (lakh) for chart labels and axis ticks
function compactRupees(n) {
  const trim = (x) => String(Math.round(x * 10) / 10).replace(/\.0$/, '');
  if (n >= 100000) return `₹${trim(n / 100000)}L`;
  if (n >= 1000) return `₹${trim(n / 1000)}K`;
  return `₹${Math.round(n)}`;
}

// Clean axis ticks: 0 and 2-4 round steps that cover the largest value
function niceTicks(max) {
  if (max <= 0) return [0, 1000];
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= rough);
  const ticks = [];
  for (let t = 0; t < max + step; t += step) ticks.push(t);
  return ticks;
}

export default function Insights() {
  const { user } = useAuth();
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { data } = await api.get('/expenses/insights', { params: { month, months: 6, tz } });
      setData(data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(['expenses', 'household'], load);

  const isCurrent = month === thisMonth();
  const switcher = (
    <div className="month-switcher" role="group" aria-label="Choose month">
      <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
        <ChevronLeft size={18} />
      </button>
      <span>{monthName(month)}</span>
      <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Next month">
        <ChevronRight size={18} />
      </button>
    </div>
  );

  if (error && !data) return <p className="form-error">{error}</p>;
  if (!data) return <SkeletonPage />;

  const { selected } = data;
  const anySpending = data.months.some((m) => m.total > 0);

  return (
    <>
      <PageHeader
        title="Insights"
        subtitle="Where the flat's money goes. Repayments between flatmates aren't counted as spending."
        action={switcher}
      />

      {!anySpending ? (
        <section className="panel">
          <EmptyState
            icon={ChartColumn}
            title="Nothing to show yet"
            text="Once the flat adds a few expenses, you'll see spending by category and month here."
            action={<Link to="/expenses" className="btn btn-primary">Go to expenses</Link>}
          />
        </section>
      ) : (
        <>
          <Summary selected={selected} />

          <section className="panel">
            <MonthlyChart months={data.months} selected={month} onSelect={setMonth} />
          </section>

          <div className="insight-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>{monthName(month, 'short')} by category</h2>
                {selected.previousMonth && <span className="text-subtle">compared with {monthName(selected.previousMonth, 'short')}</span>}
              </div>
              <CategoryBars selected={selected} />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>Paid vs used</h2>
                <span className="text-subtle">{monthName(month, 'short')} only</span>
              </div>
              <PeopleTable people={selected.people} me={user._id} />
            </section>
          </div>

          {selected.biggest.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <h2>Biggest expenses in {monthName(month, 'short')}</h2>
              </div>
              <ul className="biggest-list">
                {selected.biggest.map((e) => {
                  const cat = categoryOf(e.category);
                  return (
                    <li key={e._id}>
                      <span className="ledger-icon" title={cat.label}><cat.icon size={16} /></span>
                      <span className="biggest-text">
                        <strong>{e.description}</strong>
                        <small>{cat.short}, paid by {e.paidBy._id === user._id ? 'you' : e.paidBy.name} on {shortDate(e.date)}</small>
                      </span>
                      <strong className="money">{rupees(e.amount)}</strong>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

function Summary({ selected }) {
  const change = selected.total - selected.previousTotal;
  const pct = selected.previousTotal > 0 ? Math.round((change / selected.previousTotal) * 100) : null;
  const people = selected.people.length || 1;
  const top = selected.categories[0];
  const prevName = selected.previousMonth ? monthName(selected.previousMonth, 'short') : '';

  return (
    <section className="panel summary">
      <div className="summary-hero">
        <span className="summary-label">Spent in {monthName(selected.month)}</span>
        <span className="summary-figure">{rupees(selected.total)}</span>
        <span className="text-muted">
          {selected.expenseCount} expense{selected.expenseCount === 1 ? '' : 's'}
        </span>
      </div>

      <dl className="summary-facts">
        <div>
          <dt>Compared with {prevName}</dt>
          <dd>
            {pct === null ? (
              <span className="text-muted">No spending in {prevName}</span>
            ) : (
              <>
                <span className="delta">
                  {change >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                  {Math.abs(pct)}% {change >= 0 ? 'more' : 'less'}
                </span>
                <small>{rupees(Math.abs(change))} {change >= 0 ? 'more' : 'less'} than {prevName}</small>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Per person, on average</dt>
          <dd>
            <span className="delta">{rupees(selected.total / people)}</span>
            <small>split across {people} flatmate{people === 1 ? '' : 's'}</small>
          </dd>
        </div>
        <div>
          <dt>Biggest category</dt>
          <dd>
            {top && top.total > 0 ? (
              <>
                <span className="delta">
                  <i className="swatch-dot" style={{ background: categoryOf(top.category).color }} />
                  {categoryOf(top.category).short}
                </span>
                <small>{Math.round((top.total / selected.total) * 100)}% of the month</small>
              </>
            ) : (
              <span className="text-muted">Nothing yet</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

// Stacked columns: one per month, segments per category (rent at the bottom), total on the cap.
function MonthlyChart({ months, selected, onSelect }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);

  const present = CATEGORIES.filter((c) => months.some((m) => m.byCategory[c.id] > 0));
  const ticks = niceTicks(Math.max(...months.map((m) => m.total)));
  const top = ticks[ticks.length - 1];
  const hovered = months.find((m) => m.month === hover);

  return (
    <>
      <div className="panel-head">
        <h2>Last {months.length} months</h2>
        <button className="link-btn chart-toggle" onClick={() => setAsTable(!asTable)}>
          {asTable ? <ChartColumn size={15} /> : <Table2 size={15} />}
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      </div>

      <ul className="chart-legend" aria-label="Categories">
        {present.map((c) => (
          <li key={c.id}>
            <i style={{ background: categoryOf(c.id).color }} />
            {c.short}
          </li>
        ))}
      </ul>

      {asTable ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                {months.map((m) => (
                  <th key={m.month} scope="col" className="num">{monthName(m.month, 'short')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {present.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    <i className="swatch-dot" style={{ background: categoryOf(c.id).color }} />
                    {c.short}
                  </th>
                  {months.map((m) => (
                    <td key={m.month} className="num">{m.byCategory[c.id] ? rupees(m.byCategory[c.id]) : '–'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                {months.map((m) => (
                  <td key={m.month} className="num">{rupees(m.total)}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="col-chart">
          <div className="col-plot">
            {ticks.map((t) => (
              <div key={t} className="gridline" style={{ bottom: `${(t / top) * 100}%` }}>
                <span>{compactRupees(t)}</span>
              </div>
            ))}

            <div className="col-slots" style={{ gridTemplateColumns: `repeat(${months.length}, 1fr)` }}>
              {months.map((m) => {
                const height = (m.total / top) * 100;
                return (
                  <button
                    key={m.month}
                    className={`col-slot ${m.month === selected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHover(m.month)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(m.month)}
                    onBlur={() => setHover(null)}
                    onClick={() => onSelect(m.month)}
                    aria-label={`${monthName(m.month)}: ${rupees(m.total)}. Select to see this month.`}
                    aria-pressed={m.month === selected}
                  >
                    {m.total > 0 && (
                      <>
                        <span className="col-value" style={{ bottom: `calc(${height}% + 6px)` }}>
                          {compactRupees(m.total)}
                        </span>
                        <span className="col-stack" style={{ height: `${height}%` }}>
                          {present
                            .filter((c) => m.byCategory[c.id] > 0)
                            .map((c) => (
                              <span key={c.id} className="col-seg" style={{ flexGrow: m.byCategory[c.id], background: categoryOf(c.id).color }} />
                            ))}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {hovered && hovered.total > 0 && (
              <div
                className="chart-tooltip"
                role="status"
                style={{
                  left: `${((months.indexOf(hovered) + 0.5) / months.length) * 100}%`,
                  transform: `translateX(${months.indexOf(hovered) === 0 ? '-15%' : months.indexOf(hovered) === months.length - 1 ? '-85%' : '-50%'})`,
                }}
              >
                <strong>{monthName(hovered.month)}</strong>
                <ul>
                  {[...present].reverse().filter((c) => hovered.byCategory[c.id] > 0).map((c) => (
                    <li key={c.id}>
                      <i style={{ background: categoryOf(c.id).color }} />
                      <span>{c.short}</span>
                      <span className="money">{rupees(hovered.byCategory[c.id])}</span>
                    </li>
                  ))}
                </ul>
                <div className="tooltip-total">
                  <span>Total</span>
                  <span className="money">{rupees(hovered.total)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="col-labels" style={{ gridTemplateColumns: `repeat(${months.length}, 1fr)` }} aria-hidden="true">
            {months.map((m) => (
              <span key={m.month} className={m.month === selected ? 'is-selected' : ''}>{monthName(m.month, 'short')}</span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// One bar per category for the selected month, longest first, amount at the tip
function CategoryBars({ selected }) {
  const max = Math.max(...selected.categories.map((c) => c.total), 1);
  const prev = selected.previousMonth ? monthName(selected.previousMonth, 'short') : '';

  if (selected.total === 0) {
    return <p className="text-muted">No spending in {monthName(selected.month)}.</p>;
  }

  return (
    <ul className="cat-bars">
      {selected.categories.map((c) => {
        const cat = categoryOf(c.category);
        let note = '';
        if (!prev) note = '';
        else if (c.previous === 0) note = `New this month`;
        else if (c.total === 0) note = `Nothing this month (${rupees(c.previous)} in ${prev})`;
        else {
          const pct = Math.round(((c.total - c.previous) / c.previous) * 100);
          note = pct === 0 ? `Same as ${prev}` : `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% from ${prev}`;
        }
        return (
          <li key={c.category}>
            <div className="cat-bar-label">
              <cat.icon size={16} aria-hidden="true" />
              <span>
                <strong>{cat.short}</strong>
                {note && <small>{note}</small>}
              </span>
            </div>
            <div className="cat-bar-track">
              <span className="cat-bar-fill" style={{ width: `calc((100% - 96px) * ${c.total / max})`, minWidth: c.total > 0 ? 3 : 0, background: cat.color }} />
              <span className="cat-bar-value money">{rupees(c.total)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PeopleTable({ people, me }) {
  return (
    <>
      <table className="data-table people-table">
        <thead>
          <tr>
            <th scope="col">Flatmate</th>
            <th scope="col" className="num">Paid</th>
            <th scope="col" className="num">Their share</th>
          </tr>
        </thead>
        <tbody>
          {people.map((p) => {
            const diff = p.paid - p.share;
            return (
              <tr key={p.user._id}>
                <th scope="row">
                  <Avatar user={p.user} size="xs" />
                  <span>
                    {p.user._id === me ? 'You' : p.user.name}
                    {Math.abs(diff) >= 1 && (
                      <small>{diff > 0 ? `Covered ${rupees(diff)} for others` : `Others covered ${rupees(-diff)}`}</small>
                    )}
                  </span>
                </th>
                <td className="num money">{rupees(p.paid)}</td>
                <td className="num money">{rupees(p.share)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-subtle table-note">
        "Their share" is what each person used of this month's spending. Running balances are on the{' '}
        <Link to="/expenses">Expenses</Link> page.
      </p>
    </>
  );
}
