const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export const rupees = (amount) => inr.format(amount);

export function shortDate(date) {
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function longToday() {
  return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
}

// "Due today", "Due in 3 days", "Overdue by 2 days"
export function dueLabel(date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(date);
  due.setHours(0, 0, 0, 0);

  const days = Math.round((due - today) / (24 * 60 * 60 * 1000));
  if (days < 0) return { text: `Overdue by ${-days} day${days === -1 ? '' : 's'}`, tone: 'overdue' };
  if (days === 0) return { text: 'Due today', tone: 'today' };
  if (days === 1) return { text: 'Due tomorrow', tone: 'soon' };
  return { text: `Due in ${days} days`, tone: 'later' };
}

// ---------- Vacation mode ----------
export function isAway(person, now = new Date()) {
  return Boolean(person?.awayUntil) && new Date(person.awayUntil) > now;
}

// "20 Dec"
export function awayUntilLabel(person) {
  return new Date(person.awayUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// A Date as "YYYY-MM-DD" in local time, for <input type="date">
export function toDateInput(date) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
