import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export function numberToWords(num: number, currencyCode?: string): string {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

  if (num === 0) return 'Zero Only';

  const numStr = Math.floor(Math.abs(num)).toString();
  const chunks = [];
  for (let i = numStr.length; i > 0; i -= 3) {
    chunks.push(numStr.substring(Math.max(0, i - 3), i));
  }

  const words = chunks.map((chunk, i) => {
    const n = parseInt(chunk);
    if (n === 0) return '';
    let s = '';
    if (n >= 100) {
      s += ones[Math.floor(n / 100)] + ' Hundred ';
    }
    const remainder = n % 100;
    if (remainder > 0) {
      if (s) s += 'and ';
      if (remainder < 20) s += ones[remainder];
      else s += tens[Math.floor(remainder / 10)] + (remainder % 10 > 0 ? '-' + ones[remainder % 10] : '');
    }
    return s.trim() + ' ' + scales[i];
  }).filter(Boolean).reverse().join(' ').trim();

  const currencyMap: Record<string, { main: string, sub: string }> = {
    '₦': { main: 'Naira', sub: 'Kobo' },
    'NGN': { main: 'Naira', sub: 'Kobo' },
    '$': { main: 'Dollar', sub: 'Cents' },
    'USD': { main: 'Dollar', sub: 'Cents' },
    '£': { main: 'Pound', sub: 'Pence' },
    'GBP': { main: 'Pound', sub: 'Pence' },
    '€': { main: 'Euro', sub: 'Cents' },
    'EUR': { main: 'Euro', sub: 'Cents' },
    'CAD': { main: 'Canadian Dollar', sub: 'Cents' },
    'C$': { main: 'Canadian Dollar', sub: 'Cents' },
    'AUD': { main: 'Australian Dollar', sub: 'Cents' },
    'A$': { main: 'Australian Dollar', sub: 'Cents' },
    'JPY': { main: 'Yen', sub: 'Sen' },
    '¥': { main: 'Yen', sub: 'Sen' },
    'CNY': { main: 'Yuan', sub: 'Fen' },
    'ZAR': { main: 'Rand', sub: 'Cents' },
    'GHS': { main: 'Ghana Cedi', sub: 'Pesewas' },
    'KES': { main: 'Kenyan Shilling', sub: 'Cents' },
  };

  const currency = currencyCode ? (currencyMap[currencyCode] || { main: currencyCode, sub: 'Cents' }) : { main: '', sub: 'Cents' };

  let finalResult = words + (currency.main ? ' ' + currency.main : '');

  const cents = Math.round((Math.abs(num) % 1) * 100);
  if (cents > 0) {
    let centWords = '';
    if (cents < 20) centWords = ones[cents];
    else centWords = tens[Math.floor(cents / 10)] + (cents % 10 > 0 ? '-' + ones[cents % 10] : '');
    finalResult += ' and ' + centWords + ' ' + currency.sub;
  }

  return (num < 0 ? 'Minus ' : '') + finalResult.trim() + ' Only';
}

/**
 * Recursively removes all `undefined` values from an object or array,
 * replacing them with `null` so Firestore operations (updateDoc, setDoc, etc.)
 * never throw "Unsupported field value: undefined".
 */
export function sanitizeFirestoreData<T>(data: T): T {
  if (data === undefined) {
    return null as any;
  }
  if (data === null || typeof data !== 'object') {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map(item => sanitizeFirestoreData(item)) as any;
  }
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data as Record<string, any>)) {
    if (val === undefined) {
      clean[key] = null;
    } else {
      clean[key] = sanitizeFirestoreData(val);
    }
  }
  return clean as T;
}

