// Builds a UPI payment link. On a phone, opening it shows a list of UPI apps
// (GPay, PhonePe, Paytm, BHIM...) with the payee and amount already filled in.
// Spec: pa = payee address, pn = payee name, am = amount, cu = currency, tn = note.
export function upiLink({ upiId, name, amount, note = 'Nestmate settle-up' }) {
  const params = [
    `pa=${upiId}`, // UPI IDs only contain letters, digits, . - _ and @, which are safe in a URL
    `pn=${encodeURIComponent(name)}`,
    `am=${Number(amount).toFixed(2)}`,
    'cu=INR',
    `tn=${encodeURIComponent(note)}`,
  ];
  return `upi://pay?${params.join('&')}`;
}

export const UPI_PATTERN = '^[a-zA-Z0-9._\\-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$';
