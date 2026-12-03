/**
 * Formats numbers into Nigerian Naira currency strings (₦).
 *
 * Example: formatNaira(2500000) => "₦2,500,000"
 */
export function formatNaira(amount: number): string {
  if (isNaN(amount)) return '₦0';
  return `₦${amount.toLocaleString('en-NG')}`;
}

/**
 * Formats rental price with billing period.
 *
 * Example: formatRentalPrice(2500000, 'YEARLY') => "₦2,500,000 / year"
 */
export function formatRentalPrice(amount: number, period: 'YEARLY' | 'MONTHLY' = 'YEARLY'): string {
  const periodLabel = period === 'YEARLY' ? '/ year' : '/ month';
  return `${formatNaira(amount)} ${periodLabel}`;
}
