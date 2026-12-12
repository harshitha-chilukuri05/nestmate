import { Car, CircleEllipsis, House, ShoppingBasket, SprayCan, UtensilsCrossed, Wifi, Zap } from 'lucide-react';

// Same ids and keywords as server/src/utils/categories.js. The order is fixed: it decides each
// category's chart colour (--cat-1 ... --cat-8), which was checked for colour-blind safety in this order.
export const CATEGORIES = [
  { id: 'rent', label: 'Rent & maintenance', short: 'Rent', icon: House },
  { id: 'utilities', label: 'Electricity, water & gas', short: 'Utilities', icon: Zap },
  { id: 'internet', label: 'Internet & subscriptions', short: 'Internet', icon: Wifi },
  { id: 'groceries', label: 'Groceries', short: 'Groceries', icon: ShoppingBasket },
  { id: 'food', label: 'Eating out & delivery', short: 'Eating out', icon: UtensilsCrossed },
  { id: 'household', label: 'House help & supplies', short: 'House help', icon: SprayCan },
  { id: 'transport', label: 'Transport', short: 'Transport', icon: Car },
  { id: 'other', label: 'Other', short: 'Other', icon: CircleEllipsis },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, { ...c, color: `var(--cat-${i + 1})` }]));

export const categoryOf = (id) => CATEGORY_BY_ID[id] ?? CATEGORY_BY_ID.other;

const KEYWORDS = {
  rent: ['rent', 'deposit', 'landlord', 'maintenance', 'society'],
  utilities: ['electricity', 'electric', 'bescom', 'power', 'water', 'gas', 'cylinder', 'lpg', 'tata power', 'adani'],
  internet: ['wifi', 'wi-fi', 'internet', 'broadband', 'airtel', 'jio', 'fibernet', 'act ', 'recharge', 'netflix', 'prime', 'hotstar', 'spotify', 'youtube'],
  groceries: ['grocer', 'vegetable', 'veggies', 'fruit', 'milk', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'dmart', 'kirana', 'rice', 'atta', 'egg', 'bread', 'curd', 'tea powder', 'oil'],
  food: ['swiggy', 'zomato', 'dinner', 'lunch', 'breakfast', 'pizza', 'restaurant', 'party', 'cafe', 'coffee', 'biryani', 'takeaway', 'snacks', 'dessert', 'cake'],
  household: ['maid', 'cook', 'cleaning', 'cleaner', 'laundry', 'dhobi', 'detergent', 'repair', 'plumber', 'electrician', 'furniture', 'utensil', 'supplies', 'bulb', 'mop', 'pest'],
  transport: ['uber', 'ola', 'rapido', 'cab', 'auto', 'petrol', 'fuel', 'metro', 'taxi', 'parking', 'bus', 'train'],
};

/** Best guess while typing, e.g. "BESCOM bill" -> "utilities" */
export function guessCategory(description = '') {
  const text = ` ${description.toLowerCase()} `;
  for (const [category, words] of Object.entries(KEYWORDS)) {
    if (words.some((word) => text.includes(word))) return category;
  }
  return 'other';
}
