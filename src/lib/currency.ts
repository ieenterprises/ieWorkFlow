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

export type LiveExchangeRatesResponse = {
  success: boolean;
  baseCode: string;
  rates: Record<string, number>;
  lastUpdated: string;
  provider: string;
  error?: string;
};

/**
 * Fetches real-time exchange rates using the free open exchange rate API (open.er-api.com).
 * Requires NO API key, supports 160+ currencies, and handles CORS seamlessly in browsers.
 *
 * It normalizes all rates to represent:
 * "How many units of the Base Currency is 1 unit of Foreign Currency worth?"
 * (e.g. for NGN base: 1 USD = 1335.11 NGN; for USD base: 1 EUR = 1.12 USD, 1 NGN = 0.00075 USD).
 */
export async function fetchLiveExchangeRates(baseCurrency: string = 'NGN'): Promise<LiveExchangeRatesResponse> {
  const cleanBase = getCurrencyCode(baseCurrency);
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(cleanBase)}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch exchange rates: HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data.result !== 'success' || !data.rates) {
      throw new Error(data['error-type'] || 'Invalid response from exchange rate API');
    }

    const calculatedRates: Record<string, number> = {};
    calculatedRates[cleanBase] = 1;

    for (const curr of SUPPORTED_CURRENCIES) {
      const code = curr.code;
      if (code === cleanBase) {
        calculatedRates[code] = 1;
        continue;
      }
      const apiRate = data.rates[code];
      if (typeof apiRate === 'number' && apiRate > 0) {
        // data.rates[code] represents: 1 BaseCurrency = X ForeignCurrency
        // Therefore: 1 ForeignCurrency = (1 / X) BaseCurrency
        const rateInBase = 1 / apiRate;
        if (rateInBase >= 100) {
          calculatedRates[code] = Math.round(rateInBase * 100) / 100;
        } else if (rateInBase >= 1) {
          calculatedRates[code] = Math.round(rateInBase * 10000) / 10000;
        } else {
          calculatedRates[code] = Math.round(rateInBase * 1000000) / 1000000;
        }
      }
    }

    return {
      success: true,
      baseCode: cleanBase,
      rates: calculatedRates,
      lastUpdated: new Date().toISOString(),
      provider: 'ExchangeRate-API (Free)',
    };
  } catch (err: any) {
    console.error('Error fetching live exchange rates:', err);
    return {
      success: false,
      baseCode: cleanBase,
      rates: {},
      lastUpdated: new Date().toISOString(),
      provider: 'ExchangeRate-API (Free)',
      error: err?.message || 'Network error fetching exchange rates',
    };
  }
}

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

export type BaseCurrencyConversionResult = {
  baseAmount: number;
  originalAmount: number;
  originalCurrency: string;
  rate: number;
  isConverted: boolean;
  formattedOriginal?: string;
};

/**
 * Universal converter to the company's base currency.
 * Converts any transaction amount from its source currency to the base currency
 * using the business exchangeRates configured in Settings (or explicit rate if provided).
 */
export function convertToBaseCurrency(
  amount: number,
  itemCurrency?: string | null,
  baseCurrency: string = 'NGN',
  rates: Record<string, number> = DEFAULT_EXCHANGE_RATES,
  explicitRate?: number | null
): BaseCurrencyConversionResult {
  const parsed = typeof amount === 'number' ? amount : parseFloat(String(amount ?? 0));
  const numAmount = !isNaN(parsed) ? parsed : 0;
  const from = getCurrencyCode(itemCurrency || baseCurrency);
  const to = getCurrencyCode(baseCurrency);

  if (from === to) {
    return {
      baseAmount: numAmount,
      originalAmount: numAmount,
      originalCurrency: from,
      rate: 1,
      isConverted: false,
    };
  }

  const effectiveRates = { ...DEFAULT_EXCHANGE_RATES, ...(rates || {}) };

  if (explicitRate !== undefined && explicitRate !== null && explicitRate > 0) {
    const baseAmount = Math.round((numAmount * explicitRate) * 100) / 100;
    return {
      baseAmount,
      originalAmount: numAmount,
      originalCurrency: from,
      rate: explicitRate,
      isConverted: true,
      formattedOriginal: `${getCurrencySymbol(from)}${numAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${from}`,
    };
  }

  const { convertedAmount, rate } = convertCurrency(numAmount, from, to, effectiveRates, baseCurrency);
  return {
    baseAmount: convertedAmount,
    originalAmount: numAmount,
    originalCurrency: from,
    rate,
    isConverted: true,
    formattedOriginal: `${getCurrencySymbol(from)}${numAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${from}`,
  };
}

export type JobOrderFinancials = {
  gross: number;
  discount: number;
  vat: number;
  net: number;
  paid: number;
  balance: number;
};

/**
 * Calculates accurate true financial figures for any JobOrder,
 * properly accounting for Rental day-multiplication, rental charges,
 * direct amount entries, item line items, percentage or fixed discounts,
 * percentage or fixed VAT, and payments.
 */
export function getJobOrderTrueFinancials(jo?: any | null): JobOrderFinancials {
  if (!jo) {
    return { gross: 0, discount: 0, vat: 0, net: 0, paid: 0, balance: 0 };
  }

  const isRental = jo.type === 'Rental';
  const defaultDays = (jo.rentalDays && Number(jo.rentalDays) > 0) ? Number(jo.rentalDays) : 1;
  const items: any[] = Array.isArray(jo.items) ? jo.items : [];

  let gross = 0;
  if (isRental) {
    const equipmentSubtotal = items.reduce((acc, item) => {
      const itemDays = (item.rentalDays && Number(item.rentalDays) > 0) ? Number(item.rentalDays) : defaultDays;
      return acc + (Number(item.price) || 0) * (Number(item.quantity) || 1) * itemDays;
    }, 0);
    const chargesSubtotal = (Array.isArray(jo.rentalCharges) ? jo.rentalCharges : []).reduce(
      (acc: number, c: any) => acc + (Number(c.amount) || 0),
      0
    );
    gross = equipmentSubtotal + chargesSubtotal;
  } else {
    const isDirect = items.length === 1 && items[0]?.remark === 'Direct Amount Entry';
    if (isDirect && Number(items[0]?.price) > 0) {
      gross = Number(items[0].price);
    } else {
      const itemsSum = items.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
      if (itemsSum > 0) {
        gross = itemsSum;
      } else if (jo.finalCost && Number(jo.finalCost) > 0) {
        gross = (Number(jo.finalCost) || 0) + (Number(jo.discount) || 0) - (Number(jo.vat) || 0);
      }
    }
  }

  let discount = 0;
  const hasExplicitDisc = jo.discount !== undefined && jo.discount !== null && Number(jo.discount) > 0;
  const hasDiscPct = jo.discountPercentage !== undefined && jo.discountPercentage !== null && Number(jo.discountPercentage) > 0;
  if (hasExplicitDisc && hasDiscPct) {
    const pctAmt = Math.round(((gross * Number(jo.discountPercentage)) / 100) * 100) / 100;
    // If the percentage produces a different value than the explicit monetary discount (due to percentage rounding),
    // always honor the exact monetary discount entered by the user!
    if (Math.abs(pctAmt - Number(jo.discount)) > 0.05) {
      discount = Math.min(gross, Number(jo.discount));
    } else {
      discount = pctAmt;
    }
  } else if (hasExplicitDisc) {
    discount = Math.min(gross, Number(jo.discount));
  } else if (hasDiscPct) {
    discount = Math.round(((gross * Number(jo.discountPercentage)) / 100) * 100) / 100;
  }

  const netAfterDiscount = Math.max(0, gross - discount);

  let vat = 0;
  if (jo.vatPercentage && Number(jo.vatPercentage) > 0) {
    vat = Math.round(((netAfterDiscount * Number(jo.vatPercentage)) / 100) * 100) / 100;
  } else if (jo.vat && Number(jo.vat) > 0) {
    vat = Number(jo.vat);
  }

  let net = 0;
  if (discount > 0 || vat > 0 || jo.discountPercentage || jo.vatPercentage) {
    net = Math.round((netAfterDiscount + vat) * 100) / 100;
  } else if (jo.finalCost && Number(jo.finalCost) > 0) {
    net = Number(jo.finalCost);
  } else {
    net = gross;
  }

  const payments: any[] = Array.isArray(jo.payments) ? jo.payments : [];
  const paid = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const balance = Math.round((net - paid) * 100) / 100;

  return { gross, discount, vat, net, paid, balance };
}

