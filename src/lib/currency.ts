export type CurrencyItem = {
  code: string;
  symbol: string;
  name: string;
};

export const SUPPORTED_CURRENCIES: CurrencyItem[] = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
];

export const DEFAULT_EXCHANGE_RATES: Record<string, number> = {
  NGN: 1,
  USD: 1600,
  EUR: 1750,
  GBP: 2050,
  CAD: 1180,
  AUD: 1050,
  JPY: 10.5,
  CNY: 220,
  ZAR: 90,
  GHS: 105,
  KES: 12.5,
  AED: 435,
};

export function getCurrencySymbol(code?: string): string {
  if (!code) return '₦';
  const clean = code.toUpperCase().trim();
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === clean || c.symbol === clean);
  if (match) return match.symbol;
  if (clean === '$') return '$';
  if (clean === '₦') return '₦';
  if (clean === '€') return '€';
  if (clean === '£') return '£';
  return code;
}

export function getCurrencyCode(str?: string): string {
  if (!str) return 'NGN';
  const clean = str.toUpperCase().trim();
  if (clean === '₦') return 'NGN';
  if (clean === '$') return 'USD';
  if (clean === '€') return 'EUR';
  if (clean === '£') return 'GBP';
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === clean);
  return match ? match.code : clean;
}

export function getCurrencyName(code?: string): string {
  if (!code) return 'Nigerian Naira';
  const clean = getCurrencyCode(code);
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === clean);
  return match ? match.name : code;
}

/**
 * Universal multi-currency converter
 * Converts `amount` from `fromCurrency` to `toCurrency` based on exchange rates to base.
 */
export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number> = DEFAULT_EXCHANGE_RATES,
  baseCurrency: string = 'NGN'
): { convertedAmount: number; rate: number } {
  const from = getCurrencyCode(fromCurrency);
  const to = getCurrencyCode(toCurrency);

  if (from === to) {
    return { convertedAmount: amount, rate: 1 };
  }

  const effectiveRates = { ...DEFAULT_EXCHANGE_RATES, ...rates };
  const fromRate = effectiveRates[from] ?? 1;
  const toRate = effectiveRates[to] ?? 1;

  if (toRate <= 0) {
    return { convertedAmount: amount, rate: 1 };
  }

  const rate = fromRate / toRate;
  const convertedAmount = Math.round((amount * rate) * 100) / 100;

  return { convertedAmount, rate };
}
