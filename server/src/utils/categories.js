// Expense categories and a simple keyword-based guesser.
// The client keeps the same list (client/src/utils/categories.js) to guess while you type;
// the server guesses too, for expenses created without a category and for older expenses.

export const CATEGORY_IDS = ['rent', 'utilities', 'internet', 'groceries', 'food', 'household', 'transport', 'other'];

// Checked in this order; the first category with a matching word wins
const KEYWORDS = {
  rent: ['rent', 'deposit', 'landlord', 'maintenance', 'society'],
  utilities: ['electricity', 'electric', 'bescom', 'power', 'water', 'gas', 'cylinder', 'lpg', 'tata power', 'adani'],
  internet: ['wifi', 'wi-fi', 'internet', 'broadband', 'airtel', 'jio', 'fibernet', 'act ', 'recharge', 'netflix', 'prime', 'hotstar', 'spotify', 'youtube'],
  groceries: ['grocer', 'vegetable', 'veggies', 'fruit', 'milk', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'dmart', 'kirana', 'rice', 'atta', 'egg', 'bread', 'curd', 'tea powder', 'oil'],
  food: ['swiggy', 'zomato', 'dinner', 'lunch', 'breakfast', 'pizza', 'restaurant', 'party', 'cafe', 'coffee', 'biryani', 'takeaway', 'snacks', 'dessert', 'cake'],
  household: ['maid', 'cook', 'cleaning', 'cleaner', 'laundry', 'dhobi', 'detergent', 'repair', 'plumber', 'electrician', 'furniture', 'utensil', 'supplies', 'bulb', 'mop', 'pest'],
  transport: ['uber', 'ola', 'rapido', 'cab', 'auto', 'petrol', 'fuel', 'metro', 'taxi', 'parking', 'bus', 'train'],
};

export function isCategory(value) {
  return CATEGORY_IDS.includes(value);
}

/** Best guess for a description, e.g. "BESCOM bill Nov" -> "utilities". Falls back to "other". */
export function guessCategory(description = '') {
  const text = ` ${description.toLowerCase()} `;
  for (const [category, words] of Object.entries(KEYWORDS)) {
    if (words.some((word) => text.includes(word))) return category;
  }
  return 'other';
}
