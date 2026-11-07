import { JobOrder, Request, JobOrderItem, RequestItem } from './types';
import { convertToBaseCurrency } from './currency';

export interface PriceOccurrence {
  id: string;
  source: 'Job Order' | 'Requisition';
  referenceNumber: string; // e.g., #IOS-MENL-10-26-219 or #PO-2026-012
  referenceId: string;
  entityName: string; // Customer name or Supplier name
  entityId: string;
  date: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  baseCurrency?: string;
  baseUnitPrice?: number;
  remark?: string;
  type?: string;
}

export interface ClientPricingSummary {
  clientId: string;
  clientName: string;
  latestPrice: number;
  latestCurrency: string;
  latestDate: string;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  totalCount: number;
  occurrences: PriceOccurrence[];
}

export interface MaterialCatalogItem {
  id: string; // normalized key
  normalizedName: string;
  displayName: string;
  primarySource: 'Job Order' | 'Requisition' | 'Both';
  latestPrice: number;
  latestCurrency: string;
  latestDate: string;
  latestEntityName: string;
  latestReferenceNumber: string;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  totalUsageCount: number;
  clientBreakdown: Record<string, ClientPricingSummary>; // key by normalized client name
  occurrences: PriceOccurrence[];
}

export interface ItemPriceSuggestions {
  matchedItem: MaterialCatalogItem | null;
  clientSpecificPrice?: {
    price: number;
    currency: string;
    date: string;
    clientName: string;
    ref: string;
  };
  latestOverallPrice?: {
    price: number;
    currency: string;
    date: string;
    clientName: string;
    ref: string;
  };
  minPrice?: {
    price: number;
    currency: string;
    clientName: string;
  };
  maxPrice?: {
    price: number;
    currency: string;
    clientName: string;
  };
  averagePrice?: number;
  allClientPrices: Array<{
    clientName: string;
    price: number;
    currency: string;
    date: string;
    ref: string;
  }>;
}

/**
 * Normalizes item names for exact catalog grouping (removes extra spaces, lowercase).
 */
export function normalizeItemKey(name: string): string {
  if (!name) return '';
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface DataCenterExtractionOptions {
  excludeStaffAndPayroll?: boolean;
  staffNamesList?: string[];
  customExcludedKeys?: string[];
  requisitionsScope?: 'all_materials' | 'job_orders_only' | 'stock_only';
}

/**
 * Detects whether a requisition or line item represents internal staff/payroll expenses,
 * loans, personal advances, employee allowances, or confidential HR disbursements
 * rather than commercial materials or equipment services.
 */
export function isPayrollOrPersonalExpense(
  req: Request,
  itemName?: string,
  staffNamesList?: string[]
): boolean {
  const cat = (req.expenseCategoryName || '').toLowerCase().trim();
  const reqDesc = (req.description || '').toLowerCase().trim();

  // 1. Comprehensive keywords for payroll, loans, and personal staff disbursements
  const payrollKeywords = [
    'salary',
    'salaries',
    'payroll',
    'wages',
    'remuneration',
    'staff loan',
    'employee loan',
    'loan',
    'loans',
    'personal loan',
    'salary advance',
    'advance to staff',
    'staff advance',
    'advance salary',
    'overnight allowance',
    'dinner allowance',
    'transport allowance',
    'late work allowance',
    'late working',
    'sitting allowance',
    'per diem',
    'stipend',
    'allowance',
    'allowances',
    'welfare',
    'staff welfare',
    'employee welfare',
    'staff medical',
    'medical bill',
    'medical refund',
    'hmo',
    'health insurance',
    'pension',
    'gratuity',
    'bonus',
    'leave allowance',
    'staff reimbursement',
    'staff lunch',
    'staff feeding',
  ];

  // If the category matches any payroll/loan/allowance keyword
  if (cat && payrollKeywords.some((kw) => cat.includes(kw))) {
    return true;
  }

  // If the overall requisition description / purpose matches
  if (reqDesc && payrollKeywords.some((kw) => reqDesc.includes(kw))) {
    return true;
  }

  // 2. Check item-level names
  if (itemName) {
    const itemLower = itemName.toLowerCase().trim();
    const normItem = itemLower.replace(/[^a-z0-9]/g, '');

    // Common item names indicating personal loans / salaries / allowances
    const personalItemTerms = [
      'loan',
      'staff loan',
      'employee loan',
      'salary',
      'salaries',
      'salary advance',
      'advance',
      'overnight allowance',
      'dinner allowance',
      'transport allowance',
      'per diem',
      'stipend',
      'pension',
      'gratuity',
      'welfare',
      'allowance',
    ];

    if (personalItemTerms.some((t) => itemLower === t || itemLower.startsWith(t + ' ') || itemLower.endsWith(' ' + t))) {
      return true;
    }

    // If requisition description already pointed to personal/allowance expense
    const hasAllowanceOrLoanContext =
      reqDesc.includes('allowance') ||
      reqDesc.includes('salary') ||
      reqDesc.includes('loan') ||
      reqDesc.includes('advance') ||
      reqDesc.includes('dinner') ||
      reqDesc.includes('overnight') ||
      reqDesc.includes('per diem') ||
      cat.includes('allowance') ||
      cat.includes('loan') ||
      cat.includes('salary');

    if (hasAllowanceOrLoanContext) {
      // In this context, any row like "Emeka", "Johnson", "Fred", "Kelvin" is an employee name
      return true;
    }

    // 3. Match against registered staff / employee names
    if (staffNamesList && staffNamesList.length > 0 && normItem.length >= 3) {
      for (const rawStaff of staffNamesList) {
        if (!rawStaff) continue;
        const staffParts = rawStaff.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
        const normStaffFull = rawStaff.toLowerCase().replace(/[^a-z0-9]/g, '');

        if (normItem === normStaffFull) {
          return true;
        }

        // Check if item is an employee's first or last name
        for (const part of staffParts) {
          if (normItem === part) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

/**
 * Extracts and aggregates material & service pricing intelligence across all Job Orders and Requisitions.
 */
export function extractMaterialPriceCatalog(
  jobOrders: JobOrder[] = [],
  requests: Request[] = [],
  baseCurrency: string = 'NGN',
  exchangeRates?: Record<string, number>,
  options: DataCenterExtractionOptions = { excludeStaffAndPayroll: true }
): MaterialCatalogItem[] {
  const {
    excludeStaffAndPayroll = true,
    staffNamesList = [],
    customExcludedKeys = [],
    requisitionsScope = 'all_materials',
  } = options;

  const catalogMap = new Map<string, MaterialCatalogItem>();
  const excludedSet = new Set(customExcludedKeys.map((k) => normalizeItemKey(k)));

  // 1. Ingest Job Orders (Client Invoices & Quotes)
  for (const jo of jobOrders) {
    if ((jo as any).selfDeletedReason) continue;
    const joRef = jo.jobOrderNumber || jo.id.slice(0, 7).toUpperCase();
    const custName = jo.customerName || 'Standard Client';
    const custId = jo.customerId || 'default_cust';
    const joDate = jo.date || (jo as any).createdAt || new Date().toISOString();
    const joCurrency = jo.currency || baseCurrency;

    for (const item of jo.items || []) {
      const desc = (item.description || '').trim();
      const unitPrice = Number(item.price);
      if (!desc || isNaN(unitPrice) || unitPrice < 0) continue;

      const normKey = normalizeItemKey(desc);
      if (excludedSet.has(normKey)) continue;

      let cat = catalogMap.get(normKey);

      if (!cat) {
        cat = {
          id: normKey,
          normalizedName: normKey,
          displayName: desc,
          primarySource: 'Job Order',
          latestPrice: unitPrice,
          latestCurrency: joCurrency,
          latestDate: joDate,
          latestEntityName: custName,
          latestReferenceNumber: joRef,
          minPrice: unitPrice,
          maxPrice: unitPrice,
          avgPrice: unitPrice,
          totalUsageCount: 0,
          clientBreakdown: {},
          occurrences: [],
        };
        catalogMap.set(normKey, cat);
      } else {
        if (cat.primarySource === 'Requisition') {
          cat.primarySource = 'Both';
        }
      }

      // Convert unit price to base currency for fair cross-currency min/max/avg comparison
      const conv = convertToBaseCurrency(unitPrice, joCurrency, baseCurrency, exchangeRates);

      const occ: PriceOccurrence = {
        id: `${jo.id}_${item.id || item.serialNumber || Math.random()}`,
        source: 'Job Order',
        referenceNumber: joRef,
        referenceId: jo.id,
        entityName: custName,
        entityId: custId,
        date: joDate,
        quantity: item.quantity || 1,
        unitPrice: unitPrice,
        currency: joCurrency,
        baseCurrency,
        baseUnitPrice: conv.baseAmount,
        remark: item.remark || undefined,
        type: jo.type,
      };

      cat.occurrences.push(occ);
      cat.totalUsageCount += 1;

      // Update client-specific summary
      const clientKey = normalizeItemKey(custName);
      if (!cat.clientBreakdown[clientKey]) {
        cat.clientBreakdown[clientKey] = {
          clientId: custId,
          clientName: custName,
          latestPrice: unitPrice,
          latestCurrency: joCurrency,
          latestDate: joDate,
          minPrice: unitPrice,
          maxPrice: unitPrice,
          avgPrice: unitPrice,
          totalCount: 1,
          occurrences: [occ],
        };
      } else {
        const cb = cat.clientBreakdown[clientKey];
        cb.totalCount += 1;
        cb.occurrences.push(occ);
        if (new Date(joDate).getTime() >= new Date(cb.latestDate).getTime()) {
          cb.latestPrice = unitPrice;
          cb.latestCurrency = joCurrency;
          cb.latestDate = joDate;
        }
        cb.minPrice = Math.min(cb.minPrice, unitPrice);
        cb.maxPrice = Math.max(cb.maxPrice, unitPrice);
        const sum = cb.occurrences.reduce((s, o) => s + o.unitPrice, 0);
        cb.avgPrice = Math.round((sum / cb.occurrences.length) * 100) / 100;
      }
    }
  }

  // 2. Ingest Requisitions / Expenses (Vendor & Purchases Data)
  if (requisitionsScope !== 'job_orders_only') {
    for (const req of requests) {
      if ((req as any).selfDeletedReason) continue;

      if (requisitionsScope === 'stock_only') {
        const isStock =
          req.isStockRequisition ||
          req.isPurchaseForStock ||
          req.requestAssociation === 'FOR_STOCK' ||
          req.requestAssociation === 'FROM_STOCK';
        if (!isStock) continue;
      }

      // Check if the entire requisition is payroll / staff / personal
      if (excludeStaffAndPayroll && isPayrollOrPersonalExpense(req, undefined, staffNamesList)) {
        continue;
      }

      const poRef = req.purchaseOrderNumber || req.id.slice(0, 7).toUpperCase();
      const vendorName = req.vendorName || 'General Supplier';
      const vendorId = req.vendorId || 'default_vendor';
      const reqDate = req.date || (req as any).createdAt || new Date().toISOString();
      const reqCurrency = req.currency || baseCurrency;

      const itemsToProcess: { name: string; price: number; quantity: number }[] = [];

      if (req.items && req.items.length > 0) {
        for (const it of req.items) {
          const name = (it.name || '').trim();
          const price = Number(it.price);
          if (name && !isNaN(price) && price > 0) {
            // Check if this specific item is staff name or payroll
            if (excludeStaffAndPayroll && isPayrollOrPersonalExpense(req, name, staffNamesList)) {
              continue;
            }
            itemsToProcess.push({ name, price, quantity: it.quantity || 1 });
          }
        }
      } else if (req.description && req.totalCost && Number(req.totalCost) > 0) {
        const name = req.description.trim();
        if (!excludeStaffAndPayroll || !isPayrollOrPersonalExpense(req, name, staffNamesList)) {
          itemsToProcess.push({
            name,
            price: Number(req.totalCost),
            quantity: 1,
          });
        }
      }

      for (const it of itemsToProcess) {
        const normKey = normalizeItemKey(it.name);
        if (excludedSet.has(normKey)) continue;

        let cat = catalogMap.get(normKey);

        if (!cat) {
          cat = {
            id: normKey,
            normalizedName: normKey,
            displayName: it.name,
            primarySource: 'Requisition',
            latestPrice: it.price,
            latestCurrency: reqCurrency,
            latestDate: reqDate,
            latestEntityName: vendorName,
            latestReferenceNumber: poRef,
            minPrice: it.price,
            maxPrice: it.price,
            avgPrice: it.price,
            totalUsageCount: 0,
            clientBreakdown: {},
            occurrences: [],
          };
          catalogMap.set(normKey, cat);
        } else {
          if (cat.primarySource === 'Job Order') {
            cat.primarySource = 'Both';
          }
        }

        const conv = convertToBaseCurrency(it.price, reqCurrency, baseCurrency, exchangeRates);

        const occ: PriceOccurrence = {
          id: `${req.id}_${Math.random()}`,
          source: 'Requisition',
          referenceNumber: poRef,
          referenceId: req.id,
          entityName: vendorName,
          entityId: vendorId,
          date: reqDate,
          quantity: it.quantity,
          unitPrice: it.price,
          currency: reqCurrency,
          baseCurrency,
          baseUnitPrice: conv.baseAmount,
          type: req.requestAssociation,
        };

        cat.occurrences.push(occ);
        cat.totalUsageCount += 1;

        const entityKey = normalizeItemKey(vendorName);
        if (!cat.clientBreakdown[entityKey]) {
          cat.clientBreakdown[entityKey] = {
            clientId: vendorId,
            clientName: vendorName,
            latestPrice: it.price,
            latestCurrency: reqCurrency,
            latestDate: reqDate,
            minPrice: it.price,
            maxPrice: it.price,
            avgPrice: it.price,
            totalCount: 1,
            occurrences: [occ],
          };
        } else {
          const cb = cat.clientBreakdown[entityKey];
          cb.totalCount += 1;
          cb.occurrences.push(occ);
          if (new Date(reqDate).getTime() >= new Date(cb.latestDate).getTime()) {
            cb.latestPrice = it.price;
            cb.latestCurrency = reqCurrency;
            cb.latestDate = reqDate;
          }
          cb.minPrice = Math.min(cb.minPrice, it.price);
          cb.maxPrice = Math.max(cb.maxPrice, it.price);
          const sum = cb.occurrences.reduce((s, o) => s + o.unitPrice, 0);
          cb.avgPrice = Math.round((sum / cb.occurrences.length) * 100) / 100;
        }
      }
    }
  }

  // 3. Finalize sorting and global stats for each catalog entry
  const result: MaterialCatalogItem[] = [];

  for (const cat of catalogMap.values()) {
    // Sort occurrences newest first
    cat.occurrences.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (cat.occurrences.length > 0) {
      const newest = cat.occurrences[0];
      cat.latestPrice = newest.unitPrice;
      cat.latestCurrency = newest.currency;
      cat.latestDate = newest.date;
      cat.latestEntityName = newest.entityName;
      cat.latestReferenceNumber = newest.referenceNumber;

      const prices = cat.occurrences.map(o => o.unitPrice);
      cat.minPrice = Math.min(...prices);
      cat.maxPrice = Math.max(...prices);
      const totalSum = prices.reduce((acc, p) => acc + p, 0);
      cat.avgPrice = Math.round((totalSum / prices.length) * 100) / 100;
    }

    result.push(cat);
  }

  // Sort overall catalog by totalUsageCount (most popular) or latestDate
  result.sort((a, b) => {
    if (b.totalUsageCount !== a.totalUsageCount) {
      return b.totalUsageCount - a.totalUsageCount;
    }
    return new Date(b.latestDate).getTime() - new Date(a.latestDate).getTime();
  });

  return result;
}

/**
 * Searches the catalog with token-based matching across item descriptions, client names, and reference numbers.
 */
export function searchMaterialCatalog(
  catalog: MaterialCatalogItem[],
  query: string
): MaterialCatalogItem[] {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return catalog;

  const tokens = cleanQuery.split(/\s+/).filter(Boolean);

  return catalog.filter(item => {
    const haystacks = [
      item.normalizedName,
      item.displayName.toLowerCase(),
      item.latestEntityName.toLowerCase(),
      ...Object.keys(item.clientBreakdown),
      ...item.occurrences.map(o => o.referenceNumber.toLowerCase()),
    ].join(' ');

    return tokens.every(token => haystacks.includes(token));
  });
}

/**
 * Extracts multiple intelligent price suggestions for a specific item and target client.
 */
export function getItemPriceSuggestions(
  catalog: MaterialCatalogItem[],
  itemName: string,
  targetClientNameOrId?: string
): ItemPriceSuggestions {
  const normKey = normalizeItemKey(itemName);
  const matched = catalog.find(
    c => c.normalizedName === normKey || c.normalizedName.includes(normKey) || normKey.includes(c.normalizedName)
  );

  if (!matched) {
    return {
      matchedItem: null,
      allClientPrices: [],
    };
  }

  // 1. Check if we have client-specific pricing
  let clientSpecificPrice: ItemPriceSuggestions['clientSpecificPrice'] = undefined;

  if (targetClientNameOrId) {
    const targetNorm = normalizeItemKey(targetClientNameOrId);
    for (const [cKey, cb] of Object.entries(matched.clientBreakdown)) {
      if (
        cKey.includes(targetNorm) ||
        targetNorm.includes(cKey) ||
        cb.clientId === targetClientNameOrId ||
        cb.clientName.toLowerCase() === targetClientNameOrId.toLowerCase()
      ) {
        clientSpecificPrice = {
          price: cb.latestPrice,
          currency: cb.latestCurrency,
          date: cb.latestDate,
          clientName: cb.clientName,
          ref: cb.occurrences[0]?.referenceNumber || 'Previous Order',
        };
        break;
      }
    }
  }

  // 2. Latest overall price across any client
  const latestOverallPrice = {
    price: matched.latestPrice,
    currency: matched.latestCurrency,
    date: matched.latestDate,
    clientName: matched.latestEntityName,
    ref: matched.latestReferenceNumber,
  };

  // 3. Min & Max prices with client attribution
  const minOcc = matched.occurrences.reduce((prev, curr) => (curr.unitPrice < prev.unitPrice ? curr : prev), matched.occurrences[0]);
  const maxOcc = matched.occurrences.reduce((prev, curr) => (curr.unitPrice > prev.unitPrice ? curr : prev), matched.occurrences[0]);

  // 4. Unique list of client-specific prices (top 4 distinct clients)
  const allClientPrices: Array<{
    clientName: string;
    price: number;
    currency: string;
    date: string;
    ref: string;
  }> = [];

  for (const cb of Object.values(matched.clientBreakdown)) {
    allClientPrices.push({
      clientName: cb.clientName,
      price: cb.latestPrice,
      currency: cb.latestCurrency,
      date: cb.latestDate,
      ref: cb.occurrences[0]?.referenceNumber || '',
    });
  }

  // Sort by newest date
  allClientPrices.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    matchedItem: matched,
    clientSpecificPrice,
    latestOverallPrice,
    minPrice: minOcc ? { price: minOcc.unitPrice, currency: minOcc.currency, clientName: minOcc.entityName } : undefined,
    maxPrice: maxOcc ? { price: maxOcc.unitPrice, currency: maxOcc.currency, clientName: maxOcc.entityName } : undefined,
    averagePrice: matched.avgPrice,
    allClientPrices,
  };
}
