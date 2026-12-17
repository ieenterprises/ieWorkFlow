"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { useRouter, usePathname } from "next/navigation";
import { collection, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { generateJobOrderNumber } from "@/lib/numbering";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { SUPPORTED_CURRENCIES, getCurrencySymbol } from "@/lib/currency";
import {
  extractMaterialPriceCatalog,
  getItemPriceSuggestions,
  searchMaterialCatalog,
} from "@/lib/data-center-utils";
import { cn } from "@/lib/utils";
import {
  DocumentReference,
  InventoryItem,
  JobOrder,
  JobOrderItem,
  Payment,
  PaymentStatus,
  RentalCharge,
  Tax,
  getJobOrderPOs,
  resolveCompletedItemRemark,
} from "@/lib/types";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { SheetPasteModal, SheetItemResult } from "@/components/sheet-paste-modal";
import { RentalPeriodRatePicker } from "@/components/rental-period-rate-picker";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Check,
  ChevronsUpDown,
  Database,
  DollarSign,
  Download,
  Edit,
  FileCheck,
  FileSpreadsheet,
  FolderUp,
  Import,
  Loader2,
  Mail,
  Paperclip,
  Percent,
  Plus,
  PlusCircle,
  RefreshCw,
  Store,
  Trash2,
  Unlink,
  Upload,
  X,
  XCircle,
} from "lucide-react";

const uid = () => `item_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_JOB_ORDER: Partial<JobOrder> = {
  jobOrderNumber: "",
  customerId: "",
  customerName: "",
  description: "",
  generalRemark: "",
  date: new Date().toISOString(),
  deadline: new Date(new Date().setDate(new Date().getDate() + 7)).toISOString(),
  type: "Order",
  currency: "NGN",
  rentalDays: 1,
  rentalStartDate: new Date().toISOString().split("T")[0],
  rentalEndDate: new Date().toISOString().split("T")[0],
  rentalRatePerDay: 0,
  rentalCharges: [],
  status: "Not Started",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  requestDocuments: [],
  finalCost: 0,
  discount: null,
  discountPercentage: null,
  vat: null,
  vatPercentage: null,
  otherTaxes: [],
  movements: [],
  generatedHistory: [],
  poNumber: "",
  poDocuments: [],
  customerRequestDocuments: [],
  contactPerson: "",
};

const EMPTY_JOB_ORDER_ITEM: JobOrderItem = {
  id: uid(),
  serialNumber: "1",
  partNumber: "",
  description: "",
  quantity: 1,
  remark: "Pending",
  price: 0,
  rentalDays: 1,
};

interface DashboardNewJobOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (createdJobOrder: JobOrder) => void;
}

export function DashboardNewJobOrderModal({
  isOpen,
  onClose,
  onCreated,
}: DashboardNewJobOrderModalProps) {
  const {
    jobOrders,
    setJobOrders,
    requests,
    inventory,
    inventoryCategories,
    customers,
    addCustomer,
    users,
    loggedInUser,
    currency,
    businessProfile,
    exchangeRates,
    paymentTypes,
    taxes,
  } = useSettings();

  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const canViewFinancials = useMemo(() => canUserViewFinancials(loggedInUser), [loggedInUser]);

  const [editingJobOrder, setEditingJobOrder] = useState<Partial<JobOrder> | null>(null);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  const [isMultiCustomer, setIsMultiCustomer] = useState(false);
  const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
  const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<JobOrderItem | null>(null);
  const [isManualItem, setIsManualItem] = useState(true);
  const [inventoryPopoverOpen, setInventoryPopoverOpen] = useState(false);
  const [inventorySearch, setInventorySearch] = useState("");

  const [isInventoryPosOpen, setIsInventoryPosOpen] = useState(false);
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jobOrderFileInputRef = useRef<HTMLInputElement>(null);
  const modalRequestFileInputRef = useRef<HTMLInputElement>(null);
  const modalPoFileInputRef = useRef<HTMLInputElement>(null);

  const [isUploadingJobOrderDoc, setIsUploadingJobOrderDoc] = useState(false);
  const [isUploadingModalRequest, setIsUploadingModalRequest] = useState(false);
  const [isUploadingModalPo, setIsUploadingModalPo] = useState(false);

  const staffNamesList = useMemo(() => {
    const names = new Set<string>();
    (users || []).forEach((u) => {
      if (u.name) names.add(u.name.trim());
      if ((u as any).displayName) names.add((u as any).displayName.trim());
    });
    (requests || []).forEach((r) => {
      if (r.requesterName) names.add(r.requesterName.trim());
      if (r.receivedByName) names.add(r.receivedByName.trim());
    });
    return Array.from(names);
  }, [users, requests]);

  const dataCenterCatalog = useMemo(() => {
    let excluded: string[] = [];
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("data_center_excluded_items");
        if (stored) excluded = JSON.parse(stored);
      } catch {}
    }
    return extractMaterialPriceCatalog(jobOrders, requests, currency, exchangeRates, {
      excludeStaffAndPayroll: true,
      staffNamesList,
      customExcludedKeys: excluded,
    });
  }, [jobOrders, requests, currency, exchangeRates, staffNamesList]);

  const currentCustomerName = useMemo(() => {
    if (!editingJobOrder) return "";
    return (customers || []).find((c) => c.id === editingJobOrder.customerId)?.name || editingJobOrder.customerName || "";
  }, [editingJobOrder, customers]);

  const itemPriceSuggestions = useMemo(() => {
    if (!editingItem?.description || editingItem.description.trim().length < 2) return null;
    return getItemPriceSuggestions(dataCenterCatalog, editingItem.description, currentCustomerName);
  }, [dataCenterCatalog, editingItem?.description, currentCustomerName]);

  const matchingCatalogSuggestions = useMemo(() => {
    const query = (editingItem?.description || "").trim();
    if (query.length < 2) return [];
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const normQuery = norm(query);
    return searchMaterialCatalog(dataCenterCatalog, query)
      .filter((sug) => norm(sug.displayName) !== normQuery)
      .slice(0, 4);
  }, [dataCenterCatalog, editingItem?.description]);

  const generateNewJobNumber = useCallback(
    (targetCustomerName?: string, targetDate?: string, targetCustomerCode?: string) => {
      const custName = targetCustomerName !== undefined ? targetCustomerName : editingJobOrder?.customerName || "";
      const matchedCust = (customers || []).find(
        (c) =>
          (c.name && custName && c.name.trim().toLowerCase() === custName.trim().toLowerCase()) ||
          (editingJobOrder?.customerId && c.id === editingJobOrder.customerId)
      );
      const resolvedCode = targetCustomerCode || matchedCust?.companyCode || null;
      return generateJobOrderNumber({
        businessName: businessProfile?.name || (loggedInUser as any)?.businessName,
        customerName: custName,
        customerCode: resolvedCode,
        date: targetDate,
        existingJobOrders: jobOrders,
      });
    },
    [businessProfile?.name, loggedInUser, editingJobOrder?.customerName, editingJobOrder?.customerId, jobOrders, customers]
  );

  const handleGenerateJobNumber = useCallback(() => {
    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            jobOrderNumber: generateNewJobNumber(prev?.customerName, prev?.date),
          }
        : null
    );
  }, [generateNewJobNumber]);

  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      const todayStr = new Date().toISOString().split("T")[0];
      setIsDirectAmount(false);
      setIsMultiCustomer(false);
      setEditingJobOrder({
        ...EMPTY_JOB_ORDER,
        date: new Date().toISOString(),
        deadline: new Date(new Date().setDate(new Date().getDate() + 7)).toISOString(),
        currency: currency || "NGN",
        jobOrderNumber: generateNewJobNumber(""),
        type: "Order",
        rentalDays: 1,
        rentalStartDate: todayStr,
        rentalEndDate: todayStr,
        rentalRatePerDay: 0,
        rentalCharges: [],
        requestDocuments: [],
        customerRequestDocuments: [],
        poDocuments: [],
        poNumbers: [{ id: "po_0", poNumber: "", suffix: "A", percentage: null }],
        otherTaxes: [],
      });
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, currency, generateNewJobNumber]);

  const activeJobCurrency = editingJobOrder?.currency || currency || "NGN";
  const activeJobSymbol = getCurrencySymbol(activeJobCurrency);

  const editingJobHasPartNumber = useMemo(() => {
    return Boolean(editingJobOrder?.items?.some((it) => it.partNumber && it.partNumber.trim() !== ""));
  }, [editingJobOrder?.items]);

  const calculateJobSubtotal = (order: Partial<JobOrder> | null): number => {
    if (!order) return 0;
    const items = order.items || [];
    if (isDirectAmount) {
      const firstItemPrice = items[0]?.price;
      if (items.length === 1 && typeof firstItemPrice === "number" && firstItemPrice > 0) {
        return firstItemPrice;
      }
      return (order.finalCost || 0) + (order.discount || 0) - (order.vat || 0);
    }
    const isRental = order.type === "Rental";
    const defaultDays = order.rentalDays && order.rentalDays > 0 ? order.rentalDays : 1;
    const equipmentTotal = isRental
      ? items.reduce((acc, item) => {
          const itemDays = item.rentalDays && item.rentalDays > 0 ? item.rentalDays : defaultDays;
          return acc + (item.price || 0) * (item.quantity || 1) * itemDays;
        }, 0)
      : items.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
    const rentalChargesTotal = isRental
      ? (order.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
      : 0;
    return equipmentTotal + rentalChargesTotal;
  };

  const getEditingJobOrderNetTotal = (job: Partial<JobOrder> | null): number => {
    if (!job) return 0;
    const subtotal = calculateJobSubtotal(job);
    const discountAmt = job.discount || (job.discountPercentage ? (subtotal * job.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);
    const vatAmt = job.vat || (job.vatPercentage ? (netAfterDisc * job.vatPercentage) / 100 : 0);
    const otherTaxesTotal = (job.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
    const netTotal = Math.round((netAfterDisc + vatAmt + otherTaxesTotal) * 100) / 100;
    return netTotal > 0 ? netTotal : job.finalCost || 0;
  };

  const handleJobDiscountPercentageChange = (pctValue: string) => {
    if (!editingJobOrder) return;
    if (pctValue === "") {
      setEditingJobOrder((prev) => (prev ? { ...prev, discountPercentage: undefined } : null));
      return;
    }

    const pct = parseFloat(pctValue);
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt = !isNaN(pct) && subtotal > 0 ? Math.round(((subtotal * pct) / 100) * 100) / 100 : undefined;

    const netAfterDisc = Math.max(0, subtotal - (discountAmt || 0));
    const vatPct = editingJobOrder.vatPercentage;
    const vatAmt =
      vatPct !== undefined && vatPct !== null && vatPct > 0
        ? Math.round(((netAfterDisc * vatPct) / 100) * 100) / 100
        : editingJobOrder.vat || 0;

    const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map((t) => ({
      ...t,
      amount: Math.round(((netAfterDisc * (t.rate || 0)) / 100) * 100) / 100,
    }));
    const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + vatAmt + otherTaxesTotal) * 100) / 100;

    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            discountPercentage: !isNaN(pct) ? pct : undefined,
            discount: discountAmt !== undefined ? discountAmt : undefined,
            vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
            otherTaxes: updatedOtherTaxes,
            finalCost,
          }
        : null
    );
  };

  const handleJobDiscountAmountChange = (amtValue: string) => {
    if (!editingJobOrder) return;
    if (amtValue === "") {
      const subtotal = calculateJobSubtotal(editingJobOrder);
      const vatPct = editingJobOrder.vatPercentage;
      const vatAmt =
        vatPct !== undefined && vatPct !== null && vatPct > 0
          ? Math.round(((subtotal * vatPct) / 100) * 100) / 100
          : editingJobOrder.vat || 0;
      const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map((t) => ({
        ...t,
        amount: Math.round(((subtotal * (t.rate || 0)) / 100) * 100) / 100,
      }));
      const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
      const finalCost = Math.round((subtotal + vatAmt + otherTaxesTotal) * 100) / 100;

      setEditingJobOrder((prev) =>
        prev
          ? {
              ...prev,
              discount: undefined,
              discountPercentage: undefined,
              vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
              otherTaxes: updatedOtherTaxes,
              finalCost,
            }
          : null
      );
      return;
    }

    const amt = parseFloat(amtValue);
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const accuratePct = !isNaN(amt) && subtotal > 0 ? parseFloat(((amt / subtotal) * 100).toFixed(2)) : undefined;

    const netAfterDisc = Math.max(0, subtotal - (amt || 0));
    const vatPct = editingJobOrder.vatPercentage;
    const vatAmt =
      vatPct !== undefined && vatPct !== null && vatPct > 0
        ? Math.round(((netAfterDisc * vatPct) / 100) * 100) / 100
        : editingJobOrder.vat || 0;

    const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map((t) => ({
      ...t,
      amount: Math.round(((netAfterDisc * (t.rate || 0)) / 100) * 100) / 100,
    }));
    const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + vatAmt + otherTaxesTotal) * 100) / 100;

    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            discount: !isNaN(amt) ? amt : undefined,
            discountPercentage: accuratePct,
            vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
            otherTaxes: updatedOtherTaxes,
            finalCost,
          }
        : null
    );
  };

  const handleRemoveJobDiscountPercentage = () => {
    setEditingJobOrder((prev) => (prev ? { ...prev, discountPercentage: undefined } : null));
  };

  const handleJobVatPercentageChange = (pctValue: string) => {
    if (!editingJobOrder) return;
    const pct = pctValue === "" ? undefined : parseFloat(pctValue);
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt =
      editingJobOrder.discount ||
      (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);

    const vatAmt =
      pct !== undefined && !isNaN(pct) && netAfterDisc > 0
        ? Math.round(((netAfterDisc * pct) / 100) * 100) / 100
        : undefined;

    const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + (vatAmt || 0) + otherTaxesTotal) * 100) / 100;

    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            vatPercentage: pct !== undefined && !isNaN(pct) ? pct : undefined,
            vat: vatAmt !== undefined ? vatAmt : undefined,
            finalCost,
          }
        : null
    );
  };

  const handleJobVatAmountChange = (amtValue: string) => {
    if (!editingJobOrder) return;
    const amt = amtValue === "" ? undefined : parseFloat(amtValue);
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt =
      editingJobOrder.discount ||
      (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);

    const pct =
      amt !== undefined && !isNaN(amt) && netAfterDisc > 0
        ? Math.round((amt / netAfterDisc) * 100 * 100) / 100
        : undefined;

    const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + (amt || 0) + otherTaxesTotal) * 100) / 100;

    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            vat: amt !== undefined && !isNaN(amt) ? amt : undefined,
            vatPercentage: pct !== undefined ? pct : undefined,
            finalCost,
          }
        : null
    );
  };

  const handleAddOtherTax = (defTax?: Tax) => {
    if (!editingJobOrder) return;
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt =
      editingJobOrder.discount ||
      (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);

    const newTaxId = defTax?.id || `tax_${Date.now()}`;
    const newTaxName = defTax?.name || "Tax";
    const newTaxRate = defTax?.rate ?? 5;
    const newTaxAmt = Math.round(((netAfterDisc * newTaxRate) / 100) * 100) / 100;

    const currentOther = editingJobOrder.otherTaxes || [];
    if (defTax && currentOther.some((t) => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase())) {
      return;
    }

    const updated = [
      ...currentOther,
      {
        id: newTaxId,
        name: newTaxName,
        rate: newTaxRate,
        amount: newTaxAmt,
        type: (defTax?.type || "Added") as "Included" | "Added",
      },
    ];

    const vatAmt =
      editingJobOrder.vat ||
      (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
    const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

    setEditingJobOrder((prev) => (prev ? { ...prev, otherTaxes: updated, finalCost } : null));
  };

  const handleRemoveOtherTax = (taxId: string) => {
    if (!editingJobOrder) return;
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt =
      editingJobOrder.discount ||
      (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);

    const updated = (editingJobOrder.otherTaxes || []).filter((t) => t.id !== taxId);
    const vatAmt =
      editingJobOrder.vat ||
      (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
    const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

    setEditingJobOrder((prev) => (prev ? { ...prev, otherTaxes: updated, finalCost } : null));
  };

  const handleOtherTaxChange = (taxId: string, field: "name" | "rate" | "amount", value: string) => {
    if (!editingJobOrder) return;
    const subtotal = calculateJobSubtotal(editingJobOrder);
    const discountAmt =
      editingJobOrder.discount ||
      (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
    const netAfterDisc = Math.max(0, subtotal - discountAmt);

    const updated = (editingJobOrder.otherTaxes || []).map((t) => {
      if (t.id !== taxId) return t;
      if (field === "name") return { ...t, name: value };
      if (field === "rate") {
        const rateNum = value === "" ? 0 : parseFloat(value);
        const amt = !isNaN(rateNum) && netAfterDisc > 0 ? Math.round(((netAfterDisc * rateNum) / 100) * 100) / 100 : 0;
        return { ...t, rate: !isNaN(rateNum) ? rateNum : 0, amount: amt };
      }
      if (field === "amount") {
        const amtNum = value === "" ? 0 : parseFloat(value);
        const rate = !isNaN(amtNum) && netAfterDisc > 0 ? Math.round((amtNum / netAfterDisc) * 100 * 100) / 100 : 0;
        return { ...t, amount: !isNaN(amtNum) ? amtNum : 0, rate };
      }
      return t;
    });

    const vatAmt =
      editingJobOrder.vat ||
      (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
    const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
    const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

    setEditingJobOrder((prev) => (prev ? { ...prev, otherTaxes: updated, finalCost } : null));
  };

  const handleAddRentalCharge = () => {
    if (!editingJobOrder) return;
    const newCharge: RentalCharge = { id: uid(), name: "", amount: 0 };
    setEditingJobOrder((prev) =>
      prev ? { ...prev, rentalCharges: [...(prev.rentalCharges || []), newCharge] } : null
    );
  };

  const handleRentalChargeChange = (chargeId: string, field: "name" | "amount", value: string | number) => {
    if (!editingJobOrder) return;
    const updatedCharges = (editingJobOrder.rentalCharges || []).map((c) =>
      c.id === chargeId ? { ...c, [field]: value } : c
    );
    setEditingJobOrder((prev) => (prev ? { ...prev, rentalCharges: updatedCharges } : null));
  };

  const handleRemoveRentalCharge = (chargeId: string) => {
    if (!editingJobOrder) return;
    const updatedCharges = (editingJobOrder.rentalCharges || []).filter((c) => c.id !== chargeId);
    setEditingJobOrder((prev) => (prev ? { ...prev, rentalCharges: updatedCharges } : null));
  };

  const handleJobPaymentStatusChange = (newStatus: PaymentStatus) => {
    if (!editingJobOrder) return;
    const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";

    if (newStatus === "Fully Paid") {
      const fullPayment: Payment = {
        id: uid(),
        date: new Date().toISOString(),
        amount: netTotal,
        method: defaultMethod,
      };
      setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: "Fully Paid", payments: [fullPayment] }));
    } else if (newStatus === "Partially Paid") {
      const existingPayments = editingJobOrder.payments || [];
      const existingTotal = existingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      if (existingPayments.length === 0 || existingTotal === 0 || (netTotal > 0 && existingTotal >= netTotal)) {
        const partialPayment: Payment = {
          id: uid(),
          date: new Date().toISOString(),
          amount: 0,
          method: defaultMethod,
        };
        setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: "Partially Paid", payments: [partialPayment] }));
      } else {
        setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: "Partially Paid" }));
      }
    } else {
      setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: "Unpaid", payments: [] }));
    }
  };

  const handleAddPayment = () => {
    if (!editingJobOrder) return;
    const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";
    const newPayment: Payment = {
      id: uid(),
      date: new Date().toISOString(),
      amount: 0,
      method: defaultMethod,
    };
    const newPayments = [...(editingJobOrder.payments || []), newPayment];
    const sum = newPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const derivedStatus: PaymentStatus = netTotal > 0 && sum >= netTotal ? "Fully Paid" : "Partially Paid";
    setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: derivedStatus, payments: newPayments }));
  };

  const handlePaymentChange = (paymentId: string, field: "amount" | "date" | "method", value: string | number) => {
    if (!editingJobOrder) return;
    const updatedPayments = (editingJobOrder.payments || []).map((p) =>
      p.id === paymentId ? { ...p, [field]: value } : p
    );
    const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
    const totalPaid = updatedPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    let derivedStatus: PaymentStatus = editingJobOrder.paymentStatus || "Unpaid";
    if (netTotal > 0 && totalPaid >= netTotal) {
      derivedStatus = "Fully Paid";
    } else if (totalPaid > 0 || updatedPayments.length > 0) {
      derivedStatus = "Partially Paid";
    } else {
      derivedStatus = "Unpaid";
    }
    setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: derivedStatus, payments: updatedPayments }));
  };

  const handleRemovePayment = (paymentId: string) => {
    if (!editingJobOrder) return;
    const updatedPayments = (editingJobOrder.payments || []).filter((p) => p.id !== paymentId);
    const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
    const totalPaid = updatedPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    let derivedStatus: PaymentStatus = "Unpaid";
    if (netTotal > 0 && totalPaid >= netTotal) {
      derivedStatus = "Fully Paid";
    } else if (totalPaid > 0 || updatedPayments.length > 0) {
      derivedStatus = "Partially Paid";
    }
    setEditingJobOrder((prev) => ({ ...prev!, paymentStatus: derivedStatus, payments: updatedPayments }));
  };

  const handleSelectCustomer = (customerId: string) => {
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;

    if (isMultiCustomer) {
      setEditingJobOrder((prev) => {
        if (!prev) return null;
        const currentIds = (prev.customerId?.split(",") || []).map((s) => s.trim()).filter(Boolean);
        const currentNames = (prev.customerName?.split(",") || []).map((s) => s.trim()).filter(Boolean);
        const isAlreadySelected =
          currentIds.includes(customer.id) || currentNames.some((n) => n.toLowerCase() === customer.name.toLowerCase());

        const newIds = isAlreadySelected ? currentIds.filter((id) => id !== customer.id) : [...currentIds, customer.id];
        const newNames = isAlreadySelected
          ? currentNames.filter((name) => name.toLowerCase() !== customer.name.toLowerCase())
          : [...currentNames, customer.name];

        const updatedCustomerName = newNames.join(", ");
        let updatedJobNumber = prev.jobOrderNumber;
        if (!prev.id && updatedCustomerName) {
          updatedJobNumber = generateNewJobNumber(updatedCustomerName, prev.date, customer.companyCode || undefined);
        }

        return {
          ...prev,
          customerId: newIds.join(","),
          customerName: updatedCustomerName,
          customerAddress: isAlreadySelected ? prev.customerAddress : prev.customerAddress || customer.address || null,
          contactPerson: !isAlreadySelected && customer.contactPerson ? customer.contactPerson : prev.contactPerson || "",
          jobOrderNumber: updatedJobNumber,
        };
      });
    } else {
      setEditingJobOrder((prev) => {
        if (!prev) return null;
        let updatedJobNumber = prev.jobOrderNumber;
        if (!prev.id) {
          updatedJobNumber = generateNewJobNumber(customer.name, prev.date, customer.companyCode || undefined);
        }
        return {
          ...prev,
          customerId: customer.id,
          customerName: customer.name,
          customerAddress: customer.address || null,
          contactPerson: customer.contactPerson || "",
          jobOrderNumber: updatedJobNumber,
        };
      });
      setCustomerPopoverOpen(false);
    }
  };

  const handleRemoveCustomerByName = (nameToRemove: string) => {
    setEditingJobOrder((prev) => {
      if (!prev) return null;
      const currentNames = (prev.customerName?.split(",") || []).map((s) => s.trim()).filter(Boolean);
      const remainingNames = currentNames.filter((n) => n.toLowerCase() !== nameToRemove.toLowerCase());

      const matchedCustomer = customers.find((c) => c.name.toLowerCase() === nameToRemove.toLowerCase());
      const currentIds = (prev.customerId?.split(",") || []).map((s) => s.trim()).filter(Boolean);
      const remainingIds = matchedCustomer ? currentIds.filter((id) => id !== matchedCustomer.id) : currentIds;

      return {
        ...prev,
        customerId: remainingIds.join(","),
        customerName: remainingNames.join(", "),
      };
    });
  };

  const handleSaveNewCustomer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
    const contactPerson = formData.get("contactPerson") as string;
    const companyCode = (formData.get("companyCode") as string)?.trim().toUpperCase() || undefined;
    const rawBankIds = formData.getAll("defaultBankAccountIds").map(String).filter(Boolean);
    const defaultBankAccountId = rawBankIds[0] || null;
    const defaultBankAccountIds = rawBankIds.length > 0 ? rawBankIds : null;

    if (!name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      const added = await addCustomer({
        name,
        email: email || null,
        phone: phone || null,
        address: address || null,
        contactPerson: contactPerson || null,
        companyCode: companyCode || null,
        defaultBankAccountId,
        defaultBankAccountIds,
      } as any);
      setEditingJobOrder((prev) => {
        if (!prev) return null;
        const newJobNum = generateNewJobNumber(name, prev.date, companyCode);
        return {
          ...prev,
          customerId: (added as any)?.id || prev.customerId,
          customerName: name,
          customerAddress: address || null,
          contactPerson: contactPerson || "",
          jobOrderNumber: newJobNum,
        };
      });
      toast({ title: "Customer Added" });
      setIsNewCustomerDialogOpen(false);
    } catch (error: any) {
      toast({ title: "Error adding customer", description: error.message, variant: "destructive" });
    }
  };

  const handleModalCustomerRequestUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !loggedInUser?.businessId) return;

    setIsUploadingModalRequest(true);
    const folder = `customer_requests/${editingJobOrder?.jobOrderNumber || "drafts"}`;
    const uploaded: DocumentReference[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await uploadFile(loggedInUser.businessId, folder, file, () => {});
        uploaded.push({ path: `${folder}/${file.name}`, name: file.name, isPrivate: false, source: "upload" });
      }
      setEditingJobOrder((prev) => {
        if (!prev) return null;
        const existing =
          prev.customerRequestDocuments && prev.customerRequestDocuments.length > 0
            ? prev.customerRequestDocuments
            : prev.requestDocuments || [];
        const combined = [...existing, ...uploaded];
        return {
          ...prev,
          customerRequestDocuments: combined,
          requestDocuments: combined,
        };
      });
      toast({ title: "Request Attached", description: `${files.length} customer request document(s) attached.` });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingModalRequest(false);
      if (event.target) event.target.value = "";
    }
  };

  const handleRemoveModalCustomerRequest = (index: number) => {
    setEditingJobOrder((prev) => {
      if (!prev) return null;
      const existing =
        prev.customerRequestDocuments && prev.customerRequestDocuments.length > 0
          ? prev.customerRequestDocuments
          : prev.requestDocuments || [];
      const filtered = existing.filter((_, i) => i !== index);
      return {
        ...prev,
        customerRequestDocuments: filtered,
        requestDocuments: filtered,
      };
    });
  };

  const handleModalPoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !loggedInUser?.businessId) return;

    setIsUploadingModalPo(true);
    const folder = `purchase_orders/${editingJobOrder?.jobOrderNumber || "drafts"}`;
    const uploaded: DocumentReference[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await uploadFile(loggedInUser.businessId, folder, file, () => {});
        uploaded.push({ path: `${folder}/${file.name}`, name: file.name, isPrivate: false, source: "upload" });
      }
      setEditingJobOrder((prev) => {
        if (!prev) return null;
        const existing = prev.poDocuments || [];
        return { ...prev, poDocuments: [...existing, ...uploaded] };
      });
      toast({ title: "PO Document Attached", description: `${files.length} client PO document(s) attached.` });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingModalPo(false);
      if (event.target) event.target.value = "";
    }
  };

  const handleRemoveModalPoDocument = (index: number) => {
    setEditingJobOrder((prev) => {
      if (!prev) return null;
      const existing = prev.poDocuments || [];
      return { ...prev, poDocuments: existing.filter((_, i) => i !== index) };
    });
  };

  const handleJobOrderFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !loggedInUser?.businessId) return;

    setIsUploadingJobOrderDoc(true);
    const folder = `job_orders/${editingJobOrder?.jobOrderNumber || "drafts"}`;
    const uploaded: DocumentReference[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await uploadFile(loggedInUser.businessId, folder, file, () => {});
        uploaded.push({ path: `${folder}/${file.name}`, isPrivate: false });
      }
      setEditingJobOrder((prev) =>
        prev ? { ...prev, requestDocuments: [...(prev.requestDocuments || []), ...uploaded] } : null
      );
      toast({ title: "Document(s) Attached", description: `${files.length} file(s) attached to this job order.` });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingJobOrderDoc(false);
      if (event.target) event.target.value = "";
    }
  };

  const handleRemoveJobOrderDocument = (index: number) => {
    setEditingJobOrder((prev) =>
      prev ? { ...prev, requestDocuments: (prev.requestDocuments || []).filter((_, i) => i !== index) } : null
    );
  };

  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
    setEditingJobOrder((prev) =>
      prev ? { ...prev, requestDocuments: [...(prev.requestDocuments || []), ...uploadedPaths], isFiled: true } : null
    );
  };

  const handleUnlinkComplete = (updatedDocs: DocumentReference[]) => {
    setEditingJobOrder((prev) =>
      prev
        ? {
            ...prev,
            requestDocuments: updatedDocs,
          }
        : null
    );
  };

  const handleOpenItemDialog = (item: JobOrderItem | null) => {
    if (!editingJobOrder) return;
    const serialNumber = ((editingJobOrder.items?.length || 0) + 1).toString();
    const defaultDays = editingJobOrder.rentalDays || 1;
    const newItem = item
      ? { ...item, rentalDays: item.rentalDays || defaultDays }
      : { ...EMPTY_JOB_ORDER_ITEM, id: uid(), serialNumber, rentalDays: defaultDays };
    setEditingItem(newItem);
    setIsManualItem(!newItem.inventoryItemId);
    setIsItemDialogOpen(true);
  };

  const handleSetManualItem = (manual: boolean) => {
    setIsManualItem(manual);
    if (manual && editingItem) {
      setEditingItem((prev) => ({
        ...(prev || EMPTY_JOB_ORDER_ITEM),
        description: "",
        price: 0,
        inventoryItemId: undefined,
      }));
    }
  };

  const handleInventoryItemSelect = (invItem: InventoryItem) => {
    if (editingItem) {
      const isRental = editingJobOrder?.type === "Rental";
      setEditingItem({
        ...editingItem,
        description: invItem.name,
        price: isRental ? editingJobOrder?.rentalRatePerDay || 0 : invItem.price,
        rentalDays: isRental ? editingJobOrder?.rentalDays || undefined : undefined,
        inventoryItemId: invItem.id,
      });
      setInventoryPopoverOpen(false);
    }
  };

  const handleSaveItem = () => {
    if (!editingItem || !editingJobOrder) return;
    if (!editingItem.description) {
      toast({
        title: "Equipment Description Required",
        description: "Please provide a description for the item.",
        variant: "destructive",
      });
      return;
    }

    const newItems = [...(editingJobOrder.items || [])];
    const existingItemIndex = newItems.findIndex((i) => i.id === editingItem.id);
    if (existingItemIndex > -1) {
      newItems[existingItemIndex] = editingItem;
    } else {
      newItems.push(editingItem);
    }

    setEditingJobOrder((prev) => (prev ? { ...prev, items: newItems } : null));
    toast({ title: `Job Item ${existingItemIndex > -1 ? "Updated" : "Added"}` });
    setIsItemDialogOpen(false);
    setEditingItem(null);
  };

  const handleSaveSheetItems = (sheetItems: SheetItemResult[]) => {
    if (!editingJobOrder) return;
    const defaultDays = editingJobOrder.rentalDays || 1;
    const newItems: JobOrderItem[] = sheetItems.map((si, idx) => ({
      id: uid(),
      serialNumber: si.sn || String(idx + 1),
      description: si.description,
      quantity: si.quantity || 1,
      price: si.unitPrice || 0,
      rentalDays: defaultDays,
      remark: "Pending",
    }));
    setEditingJobOrder((prev) => (prev ? { ...prev, items: newItems } : prev));
    toast({ title: "Sheet Items Applied!", description: `Loaded ${newItems.length} item(s) into Job Order.` });
  };

  const handleDeleteItem = (itemId: string) => {
    if (!editingJobOrder) return;
    const newItems = (editingJobOrder.items || []).filter((i) => i.id !== itemId);
    setEditingJobOrder((prev) => (prev ? { ...prev, items: newItems } : null));
    toast({ title: "Item Removed", variant: "destructive" });
  };

  const handleConfirmPosPicks = (picks: SelectedInventoryPick[]) => {
    if (!editingJobOrder) return;
    const existing = editingJobOrder.items || [];
    const baseIndex = existing.length;
    const isRental = editingJobOrder.type === "Rental";
    const defaultDays = editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0 ? editingJobOrder.rentalDays : 0;

    const newItems: JobOrderItem[] = picks.map((p, idx) => ({
      id: uid(),
      serialNumber: (baseIndex + idx + 1).toString(),
      description: p.name,
      quantity: p.quantity,
      price: isRental ? editingJobOrder.rentalRatePerDay || 0 : p.price || 0,
      rentalDays: isRental ? (defaultDays > 0 ? defaultDays : undefined) : undefined,
      remark: isRental ? "For Rent" : "Pending",
      inventoryItemId: p.inventoryItemId || null,
    }));

    const combined = [...existing, ...newItems];
    setEditingJobOrder((prev) => (prev ? { ...prev, items: combined } : null));
    setIsInventoryPosOpen(false);
    toast({
      title: isRental ? "Rental Items Added" : "Items Added",
      description: isRental
        ? `Added ${newItems.length} item(s). Please enter the Rate / Day for each rental item.`
        : `Added ${newItems.length} item(s) from inventory catalog.`,
    });
  };

  const handleUpdateItemPrice = (itemId: string, newPrice: number) => {
    setEditingJobOrder((prev) =>
      prev ? { ...prev, items: (prev.items || []).map((it) => (it.id === itemId ? { ...it, price: newPrice } : it)) } : null
    );
  };

  const handleUpdateItemRentalDays = (itemId: string, newDays: number) => {
    setEditingJobOrder((prev) =>
      prev
        ? { ...prev, items: (prev.items || []).map((it) => (it.id === itemId ? { ...it, rentalDays: newDays } : it)) }
        : null
    );
  };

  const handleExportTemplate = async () => {
    if (!loggedInUser?.businessId) return;
    const headers = ["S/N", "Part Number", "Equipment", "Quantity", "Price"];
    const csv = Papa.unparse([headers]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const fileName = "job_order_items_template.csv";
    const filePath = `generated_documents/${fileName}`;

    try {
      await uploadFile(loggedInUser.businessId, "generated_documents", new File([blob], fileName, { type: "text/csv" }), () => {});
      const url = await getPublicUrl(loggedInUser.businessId, filePath);
      sessionStorage.setItem("pdfUrl", url);
      sessionStorage.setItem("returnPath", pathname);
      router.push("/pdf-viewer");
    } catch (error: any) {
      toast({ title: "Template Generation Failed", description: error.message, variant: "destructive" });
    }
  };

  const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editingJobOrder) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const newItems = results.data.map((row: any, index: number) => {
            const serialNumber = row["S/N"] || String((editingJobOrder.items?.length || 0) + index + 1);
            const partNumber =
              row["Part Number"] || row["Part No"] || row["Part #"] || row["Part No."] || row.partNumber || "";
            const description = row.Equipment || row.description;
            const quantity = parseInt(row.Quantity || row.quantity, 10);
            const price = parseFloat(row.Price || row.price);

            if (!description || isNaN(quantity) || isNaN(price)) {
              throw new Error(`Invalid data in row ${index + 2}. Required fields: S/N, Equipment, Quantity, Price.`);
            }

            return {
              id: uid(),
              description,
              serialNumber,
              partNumber: partNumber ? String(partNumber).trim() : undefined,
              quantity,
              price,
              remark: "Pending",
              inventoryItemId: null,
            };
          });

          const combinedItems = [...(editingJobOrder.items || []), ...newItems];
          setEditingJobOrder((prev) => (prev ? { ...prev, items: combinedItems } : null));
          toast({ title: "Import Successful", description: `${newItems.length} items have been added.` });
          setIsItemDialogOpen(false);
        } catch (error: any) {
          toast({ title: "Import Error", description: error.message, variant: "destructive" });
        }
      },
      error: (error: any) => {
        toast({ title: "Import Error", description: error.message, variant: "destructive" });
      },
    });

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSaveJobOrder = async () => {
    if (!editingJobOrder || !loggedInUser?.businessId || isSaving) return;

    if (!editingJobOrder.customerName) {
      toast({ title: "Customer Name Required", variant: "destructive" });
      return;
    }
    if (!editingJobOrder.description) {
      toast({ title: "Description Required", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      let finalItems = editingJobOrder.items || [];
      const isRental = editingJobOrder.type === "Rental";
      const orderRentalDays =
        editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0 ? editingJobOrder.rentalDays : undefined;
      const defaultDays = orderRentalDays || 1;
      const orderRatePerDay = editingJobOrder.rentalRatePerDay || 0;

      if (isRental && finalItems.length === 0 && orderRatePerDay > 0) {
        finalItems = [
          {
            id: uid(),
            serialNumber: "1",
            description: editingJobOrder.description || "Rental Equipment",
            quantity: 1,
            price: orderRatePerDay,
            rentalDays: orderRentalDays,
            remark: "Rental",
          },
        ];
      }

      const calculatedEquipmentTotal = isRental
        ? finalItems.reduce((acc, item) => {
            const itemDays = item.rentalDays && item.rentalDays > 0 ? item.rentalDays : defaultDays;
            return acc + (item.price || 0) * (item.quantity || 1) * itemDays;
          }, 0)
        : finalItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

      const rentalChargesTotal = isRental
        ? (editingJobOrder.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
        : 0;

      const calculatedGrossTotal = calculatedEquipmentTotal + rentalChargesTotal;
      const discountAmt =
        editingJobOrder.discount ||
        (editingJobOrder.discountPercentage ? (calculatedGrossTotal * editingJobOrder.discountPercentage) / 100 : 0);
      const netAfterDiscount = Math.max(0, calculatedGrossTotal - discountAmt);
      const vatAmt =
        editingJobOrder.vat ||
        (editingJobOrder.vatPercentage ? (netAfterDiscount * editingJobOrder.vatPercentage) / 100 : 0);
      const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
      const finalCost = Math.round((netAfterDiscount + vatAmt + otherTaxesTotal) * 100) / 100;

      if (canViewFinancials && isDirectAmount) {
        const existingFirst = finalItems[0];
        const gross = existingFirst?.price || calculatedGrossTotal || finalCost + discountAmt - vatAmt;
        finalItems = [
          {
            ...(existingFirst || {}),
            id: existingFirst?.id || uid(),
            serialNumber: "1",
            description: editingJobOrder.description || "Direct Amount Entry",
            quantity: existingFirst?.quantity || 1,
            price: gross,
            remark: existingFirst?.isCompleted
              ? resolveCompletedItemRemark(existingFirst.remark)
              : existingFirst?.remark || "Direct Amount Entry",
          },
        ];
      }

      const totalPaid = (editingJobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      let paymentStatus: PaymentStatus = editingJobOrder.paymentStatus || "Unpaid";
      let finalPayments = [...(editingJobOrder.payments || [])];

      if (paymentStatus === "Fully Paid") {
        if (finalPayments.length === 0 || (finalPayments.length === 1 && finalPayments[0].amount !== finalCost)) {
          finalPayments = [
            {
              id: finalPayments[0]?.id || uid(),
              date: finalPayments[0]?.date || new Date().toISOString(),
              amount: finalCost,
              method: finalPayments[0]?.method || paymentTypes[0]?.name || "Bank Transfer",
            },
          ];
        }
      } else if (paymentStatus === "Unpaid") {
        finalPayments = [];
      } else if (finalCost > 0 && totalPaid >= finalCost) {
        paymentStatus = "Fully Paid";
      } else if (totalPaid > 0) {
        paymentStatus = "Partially Paid";
      }

      let finalJobNumber = editingJobOrder.jobOrderNumber;
      if (!finalJobNumber || finalJobNumber.includes("-CUST-")) {
        finalJobNumber = generateNewJobNumber(editingJobOrder.customerName, editingJobOrder.date);
      }

      const sanitizedItems = finalItems.map((it) => {
        const clean: Record<string, any> = {
          ...it,
          waybilledQuantity: 0,
          waybilled: false,
          completedQuantity: 0,
          isCompleted: false,
          completedStages: it.completedStages || [],
          remark: it.remark || "Pending",
          rentalDays: isRental ? it.rentalDays || orderRentalDays || null : null,
          inventoryItemId: it.inventoryItemId || null,
        };
        for (const [k, v] of Object.entries(clean)) {
          if (v === undefined) clean[k] = null;
        }
        return clean as JobOrderItem;
      });

      const rawJobOrderData: Record<string, any> = {
        jobOrderNumber: finalJobNumber,
        customerId: editingJobOrder.customerId || "",
        customerName: editingJobOrder.customerName || "N/A",
        customerAddress: editingJobOrder.customerAddress || null,
        description: editingJobOrder.description || "",
        generalRemark: editingJobOrder.generalRemark || "",
        date: editingJobOrder.date || new Date().toISOString(),
        createdAt: editingJobOrder.date || new Date().toISOString(),
        createdBy: loggedInUser.id,
        workflowStage: "request",
        assignedToIds: [],
        approvals: [],
        expirationExtendedAt: null,
        deadline: editingJobOrder.deadline || new Date().toISOString(),
        type: editingJobOrder.type || "Order",
        currency: editingJobOrder.currency || currency || "NGN",
        exchangeRate:
          typeof editingJobOrder.exchangeRate === "number" && editingJobOrder.exchangeRate > 0
            ? editingJobOrder.exchangeRate
            : (exchangeRates && exchangeRates[editingJobOrder.currency || currency || "NGN"]) || 1,
        rateDate: editingJobOrder.rateDate || new Date().toISOString(),
        isRateLocked: true,
        rentalDays: isRental ? orderRentalDays || null : null,
        rentalStartDate: isRental ? editingJobOrder.rentalStartDate || editingJobOrder.date || null : null,
        rentalEndDate: isRental ? editingJobOrder.rentalEndDate || null : null,
        rentalRatePerDay: isRental ? editingJobOrder.rentalRatePerDay || 0 : null,
        rentalCharges: isRental ? editingJobOrder.rentalCharges || [] : [],
        status: "Not Started" as JobOrder["status"],
        paymentStatus,
        payments: finalPayments,
        items: sanitizedItems,
        businessId: loggedInUser.businessId,
        requestDocuments: editingJobOrder.requestDocuments || editingJobOrder.customerRequestDocuments || [],
        customerRequestDocuments: editingJobOrder.customerRequestDocuments || editingJobOrder.requestDocuments || [],
        finalCost,
        discount: editingJobOrder.discount !== undefined ? editingJobOrder.discount : null,
        discountPercentage: editingJobOrder.discountPercentage !== undefined ? editingJobOrder.discountPercentage : null,
        vat: editingJobOrder.vat !== undefined ? editingJobOrder.vat : null,
        vatPercentage: editingJobOrder.vatPercentage !== undefined ? editingJobOrder.vatPercentage : null,
        otherTaxes: (editingJobOrder.otherTaxes || []).map((t) => ({
          id: t.id,
          name: t.name,
          rate: t.rate || 0,
          amount: t.amount || 0,
          type: t.type || "Added",
        })),
        movements: [],
        generatedHistory: [],
        signedWaybillDocuments: [],
        poBypass: null,
        poNumber:
          editingJobOrder.poNumbers && editingJobOrder.poNumbers.length > 0
            ? editingJobOrder.poNumbers.find((p) => p.poNumber && p.poNumber.trim())?.poNumber ||
              editingJobOrder.poNumber ||
              ""
            : editingJobOrder.poNumber || "",
        poNumbers: (editingJobOrder.poNumbers || [])
          .filter((p) => p && p.poNumber && p.poNumber.trim())
          .map((p, idx) => ({
            id: p.id || `po_${idx}`,
            poNumber: p.poNumber.trim(),
            percentage: typeof p.percentage === "number" ? p.percentage : null,
            suffix: p.suffix || String.fromCharCode(65 + idx),
          })),
        poDocuments: editingJobOrder.poDocuments || [],
        contactPerson: editingJobOrder.contactPerson || "",
      };

      const jobOrderData: Record<string, any> = {};
      for (const [key, val] of Object.entries(rawJobOrderData)) {
        jobOrderData[key] = val === undefined ? null : val;
      }

      const newDoc = await addDoc(collection(db, "job_orders"), jobOrderData);
      const newJobOrder = { ...jobOrderData, id: newDoc.id } as JobOrder;
      setJobOrders((prev) => [newJobOrder, ...prev.filter((jo) => jo.id !== newJobOrder.id)]);
      toast({
        title: "Job Order Created",
        description: 'Added to Job Orders on Dashboard. Click "Move for Review" to send it to a reviewer.',
      });
      onClose();
      setEditingJobOrder(null);
      onCreated?.(newJobOrder);
    } catch (error: any) {
      console.error("Error creating job order:", error);
      toast({ title: "Error Saving Job Order", description: error.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="w-[96vw] sm:w-[92vw] md:max-w-4xl lg:max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{editingJobOrder?.id ? "Edit Job Order" : "Create New Job Order"}</DialogTitle>
          </DialogHeader>
          {editingJobOrder && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="job-currency" className="text-right flex items-center justify-end gap-1 font-semibold">
                      <DollarSign className="h-3.5 w-3.5 text-primary" /> Currency
                    </Label>
                    <Select
                      value={editingJobOrder.currency || currency || "NGN"}
                      onValueChange={(value: string) =>
                        setEditingJobOrder((prev) => ({ ...prev!, currency: value }))
                      }
                    >
                      <SelectTrigger id="job-currency" className="col-span-3">
                        <SelectValue placeholder="Select Currency" />
                      </SelectTrigger>
                      <SelectContent>
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.code} ({c.symbol}) - {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="job-type" className="text-right">Job Type</Label>
                    <Select
                      value={editingJobOrder.type === "Rental" ? "Rental" : "Order"}
                      onValueChange={(value: "Order" | "Rental") =>
                        setEditingJobOrder((prev) => ({
                          ...prev!,
                          type: value,
                          rentalDays: value === "Rental" ? prev?.rentalDays || 1 : undefined,
                        }))
                      }
                    >
                      <SelectTrigger id="job-type" className="col-span-3">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Order">Non-Rental Order</SelectItem>
                        <SelectItem value="Rental">Rental Order</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {editingJobOrder.type === "Rental" && (
                    <RentalPeriodRatePicker
                      startDate={editingJobOrder.rentalStartDate || undefined}
                      endDate={editingJobOrder.rentalEndDate || undefined}
                      rentalDays={editingJobOrder.rentalDays ?? undefined}
                      ratePerDay={editingJobOrder.rentalRatePerDay ?? undefined}
                      currency={activeJobCurrency}
                      onRangeChange={(start, end, days) => {
                        setEditingJobOrder((prev) =>
                          prev
                            ? {
                                ...prev,
                                rentalStartDate: start,
                                rentalEndDate: end,
                                rentalDays: days,
                                items: (prev.items || []).map((it) => ({
                                  ...it,
                                  rentalDays: days > 0 ? days : undefined,
                                })),
                              }
                            : null
                        );
                      }}
                      onRateChange={(rate) => {
                        setEditingJobOrder((prev) => {
                          if (!prev) return null;
                          const prevRate = prev.rentalRatePerDay || 0;
                          return {
                            ...prev,
                            rentalRatePerDay: rate,
                            items: (prev.items || []).map((it) => ({
                              ...it,
                              price: it.price === undefined || it.price === 0 || it.price === prevRate ? rate : it.price,
                            })),
                          };
                        });
                      }}
                    />
                  )}
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="job-number" className="text-right">Job #</Label>
                    <div className="col-span-3 flex items-center gap-2">
                      <Input
                        id="job-number"
                        value={editingJobOrder?.jobOrderNumber || ""}
                        onChange={(e) => setEditingJobOrder((prev) => ({ ...prev!, jobOrderNumber: e.target.value }))}
                      />
                      <Button type="button" variant="outline" size="icon" onClick={handleGenerateJobNumber}>
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <div className="text-right">
                      <Label htmlFor="customer-name" className="text-right block">Customer</Label>
                      <div className="flex items-center justify-end gap-1.5 mt-1">
                        <Switch
                          id="multi-client-toggle"
                          checked={isMultiCustomer}
                          onCheckedChange={setIsMultiCustomer}
                          className="scale-75"
                        />
                        <Label htmlFor="multi-client-toggle" className="text-[10px] text-muted-foreground cursor-pointer whitespace-nowrap">
                          Multi
                        </Label>
                      </div>
                    </div>
                    <div className="col-span-3 space-y-2">
                      <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button variant="outline" role="combobox" className="w-full justify-between">
                            <span className="truncate">
                              {editingJobOrder.customerName ||
                                (isMultiCustomer ? "Select clients..." : "Select or create customer...")}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command filter={(value, search) => (value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}>
                            <CommandInput
                              placeholder={isMultiCustomer ? "Search or select clients..." : "Search or type to create..."}
                              onValueChange={setNewCustomerName}
                            />
                            <CommandList>
                              <CommandEmpty>
                                <Button variant="ghost" className="w-full" onClick={() => setIsNewCustomerDialogOpen(true)}>
                                  Create &ldquo;{newCustomerName}&rdquo;
                                </Button>
                              </CommandEmpty>
                              <CommandGroup>
                                {customers.map((c) => {
                                  const currentIds = (editingJobOrder.customerId?.split(",") || []).map((s) => s.trim()).filter(Boolean);
                                  const currentNames = (editingJobOrder.customerName?.split(",") || []).map((s) => s.trim()).filter(Boolean);
                                  const isSelected = isMultiCustomer
                                    ? currentIds.includes(c.id) || currentNames.some((n) => n.toLowerCase() === c.name.toLowerCase())
                                    : editingJobOrder.customerId === c.id ||
                                      editingJobOrder.customerName?.trim().toLowerCase() === c.name.trim().toLowerCase();
                                  return (
                                    <CommandItem key={c.id} value={c.name} onSelect={() => handleSelectCustomer(c.id)}>
                                      <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                      {c.name}
                                    </CommandItem>
                                  );
                                })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      {(() => {
                        const clientList = (editingJobOrder.customerName?.split(",") || []).map((s) => s.trim()).filter(Boolean);
                        if (clientList.length > 1 || (isMultiCustomer && clientList.length > 0)) {
                          return (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {clientList.map((cName, idx) => (
                                <Badge key={idx} variant="secondary" className="flex items-center gap-1 text-xs py-0.5 px-2 font-normal">
                                  <span className="truncate max-w-[200px]">{cName}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleRemoveCustomerByName(cName);
                                    }}
                                    className="ml-1 text-muted-foreground hover:text-destructive rounded-full"
                                    title={`Remove ${cName}`}
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </Badge>
                              ))}
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 items-start gap-4 pt-2">
                    <Label htmlFor="customer-address" className="text-right pt-2">Cust. Address</Label>
                    <Textarea
                      id="customer-address"
                      value={editingJobOrder?.customerAddress || ""}
                      onChange={(e) => setEditingJobOrder((prev) => (prev ? { ...prev, customerAddress: e.target.value } : null))}
                      className="col-span-3"
                      placeholder="Customer address for billing/delivery..."
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="contact-person" className="text-right">Contact Person</Label>
                    <Input
                      id="contact-person"
                      value={editingJobOrder?.contactPerson || ""}
                      onChange={(e) => setEditingJobOrder((prev) => (prev ? { ...prev, contactPerson: e.target.value } : null))}
                      className="col-span-3"
                      placeholder="e.g. Engr. Johnson / Mrs. Sarah"
                    />
                  </div>
                  <div className="border rounded-lg p-3 bg-muted/20 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 divide-y md:divide-y-0 md:divide-x divide-border">
                      <div className="space-y-2.5 pr-0 md:pr-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <Mail className="h-4 w-4 text-indigo-600" />
                            <div>
                              <Label className="text-xs font-semibold text-foreground">Customer Request</Label>
                              <p className="text-[10px] text-muted-foreground">Pre-quote inquiry / saved mail</p>
                            </div>
                          </div>
                          <div>
                            <input
                              type="file"
                              ref={modalRequestFileInputRef}
                              className="hidden"
                              accept=".pdf,image/*,.doc,.docx,.msg,.eml,.txt"
                              onChange={handleModalCustomerRequestUpload}
                              multiple
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                              disabled={isUploadingModalRequest}
                              onClick={() => modalRequestFileInputRef.current?.click()}
                              title="Upload Customer Request (Saved Mail, RFQ, or Inquiry)"
                            >
                              {isUploadingModalRequest ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Upload className="h-3 w-3 text-indigo-600" />
                              )}
                              <span>Upload</span>
                            </Button>
                          </div>
                        </div>

                        {(() => {
                          const reqDocs =
                            editingJobOrder?.customerRequestDocuments && editingJobOrder.customerRequestDocuments.length > 0
                              ? editingJobOrder.customerRequestDocuments
                              : editingJobOrder?.requestDocuments || [];
                          return reqDocs.length > 0 ? (
                            <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                              {reqDocs.map((docRef, idx) => {
                                const docPath = typeof docRef === "string" ? docRef : docRef.path;
                                const fileName =
                                  (typeof docRef === "object" && docRef.name) || docPath.split("/").pop() || `Request ${idx + 1}`;
                                return (
                                  <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                                    <span className="truncate max-w-[150px] font-mono text-[11px]" title={fileName}>
                                      {fileName}
                                    </span>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 shrink-0"
                                      onClick={() => handleRemoveModalCustomerRequest(idx)}
                                      title="Remove this request document"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-muted-foreground p-2 border border-dashed rounded bg-background/50 text-center">
                              No request attached. Upload saved email, RFQ, or message to prove customer asked for quote.
                            </p>
                          );
                        })()}
                      </div>

                      <div className="space-y-2.5 pt-3 md:pt-0 pl-0 md:pl-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <FileCheck className="h-4 w-4 text-sky-600" />
                            <div>
                              <Label className="text-xs font-semibold text-foreground">Customer PO</Label>
                              <p className="text-[10px] text-muted-foreground">PO No(s) &amp; client PO file</p>
                            </div>
                          </div>
                          <div>
                            <input
                              type="file"
                              ref={modalPoFileInputRef}
                              className="hidden"
                              accept=".pdf,image/*,.doc,.docx"
                              onChange={handleModalPoUpload}
                              multiple
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              disabled={isUploadingModalPo}
                              onClick={() => modalPoFileInputRef.current?.click()}
                              title="Attach Client PO Document"
                            >
                              {isUploadingModalPo ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Upload className="h-3 w-3 text-sky-600" />
                              )}
                              <span>Upload</span>
                            </Button>
                          </div>
                        </div>

                        {(() => {
                          const rawPOs =
                            editingJobOrder?.poNumbers && editingJobOrder.poNumbers.length > 0
                              ? editingJobOrder.poNumbers
                              : editingJobOrder?.poNumber
                              ? [{ id: "po_0", poNumber: editingJobOrder.poNumber, suffix: "A", percentage: null }]
                              : [{ id: "po_0", poNumber: "", suffix: "A", percentage: null }];

                          return (
                            <div className="space-y-1.5">
                              {rawPOs.map((entry, idx) => {
                                const suffix = String.fromCharCode(65 + idx);
                                return (
                                  <div key={entry.id || idx} className="flex items-center gap-1.5">
                                    <Badge variant="outline" className="h-7 px-1.5 text-[10px] font-mono font-bold bg-muted shrink-0 text-foreground">
                                      PO {idx + 1} (-{suffix})
                                    </Badge>
                                    <Input
                                      value={entry.poNumber || ""}
                                      onChange={(e) => {
                                        const newVal = e.target.value;
                                        const updated = rawPOs.map((p, i) => (i === idx ? { ...p, poNumber: newVal, suffix } : p));
                                        setEditingJobOrder((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                poNumber: updated[0]?.poNumber || "",
                                                poNumbers: updated,
                                              }
                                            : null
                                        );
                                      }}
                                      placeholder={`e.g. ${idx === 0 ? "PO-9824" : "PO-" + (9824 + idx)}`}
                                      className="flex-1 font-mono text-xs h-7"
                                    />
                                    {rawPOs.length > 1 && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-destructive hover:bg-destructive/10 shrink-0"
                                        onClick={() => {
                                          const updated = rawPOs
                                            .filter((_, i) => i !== idx)
                                            .map((p, i) => ({ ...p, suffix: String.fromCharCode(65 + i) }));
                                          setEditingJobOrder((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  poNumber: updated[0]?.poNumber || "",
                                                  poNumbers: updated,
                                                }
                                              : null
                                          );
                                        }}
                                        title="Remove this PO"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </Button>
                                    )}
                                  </div>
                                );
                              })}

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 text-[11px] gap-1 text-primary border-dashed hover:border-primary w-full"
                                onClick={() => {
                                  const nextIdx = rawPOs.length;
                                  const nextSuffix = String.fromCharCode(65 + nextIdx);
                                  const updated = [
                                    ...rawPOs,
                                    { id: `po_${Date.now()}_${nextIdx}`, poNumber: "", suffix: nextSuffix, percentage: null },
                                  ];
                                  setEditingJobOrder((prev) => (prev ? { ...prev, poNumbers: updated } : null));
                                }}
                              >
                                <PlusCircle className="h-3 w-3" />
                                <span>Add PO (-{String.fromCharCode(65 + rawPOs.length)})</span>
                              </Button>

                              {(editingJobOrder.poDocuments || []).length > 0 && (
                                <div className="space-y-1 pt-1 max-h-[100px] overflow-y-auto">
                                  {(editingJobOrder.poDocuments || []).map((pDoc, pIdx) => {
                                    const pDocPath = typeof pDoc === "string" ? pDoc : pDoc.path;
                                    const pFileName =
                                      (typeof pDoc === "object" && pDoc.name) || pDocPath.split("/").pop() || `PO Doc ${pIdx + 1}`;
                                    return (
                                      <div key={pIdx} className="flex items-center justify-between text-xs p-1 bg-background rounded border">
                                        <span className="truncate max-w-[150px] font-mono text-[11px]" title={pFileName}>
                                          {pFileName}
                                        </span>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="h-5 px-1 text-xs text-destructive hover:bg-destructive/10"
                                          onClick={() => handleRemoveModalPoDocument(pIdx)}
                                          title="Remove this PO file"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 items-start gap-4 pt-2">
                    <Label htmlFor="job-description" className="text-right pt-2">Description</Label>
                    <Textarea
                      id="job-description"
                      value={editingJobOrder?.description || ""}
                      onChange={(e) => setEditingJobOrder((prev) => ({ ...prev!, description: e.target.value }))}
                      className="col-span-3"
                      placeholder="Provide a detailed description of the job..."
                      required
                    />
                  </div>
                  <div className="grid grid-cols-4 items-start gap-4 pt-2">
                    <Label htmlFor="job-remark" className="text-right pt-2">General Remark</Label>
                    <Textarea
                      id="job-remark"
                      value={editingJobOrder?.generalRemark || ""}
                      onChange={(e) => setEditingJobOrder((prev) => ({ ...prev!, generalRemark: e.target.value }))}
                      className="col-span-3"
                      placeholder="Add any general remarks for this job..."
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="date" className="text-right">Date</Label>
                    <Input
                      id="date"
                      type="date"
                      value={(() => {
                        if (!editingJobOrder?.date) return "";
                        const d = new Date(editingJobOrder.date);
                        return isNaN(d.getTime()) ? "" : format(d, "yyyy-MM-dd");
                      })()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        const d = new Date(val);
                        if (isNaN(d.getTime())) return;
                        const newDateStr = d.toISOString();
                        setEditingJobOrder((prev) => {
                          if (!prev) return null;
                          const updatedJobNum = !prev.id ? generateNewJobNumber(prev.customerName, newDateStr) : prev.jobOrderNumber;
                          return { ...prev, date: newDateStr, jobOrderNumber: updatedJobNum };
                        });
                      }}
                      className="col-span-3"
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="deadline" className="text-right">Deadline</Label>
                    <Input
                      id="deadline"
                      type="date"
                      value={(() => {
                        if (!editingJobOrder?.deadline) return "";
                        const d = new Date(editingJobOrder.deadline);
                        return isNaN(d.getTime()) ? "" : format(d, "yyyy-MM-dd");
                      })()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          setEditingJobOrder((prev) => (prev ? { ...prev, deadline: undefined } : null));
                          return;
                        }
                        const d = new Date(val);
                        if (isNaN(d.getTime())) return;
                        setEditingJobOrder((prev) => (prev ? { ...prev, deadline: d.toISOString() } : null));
                      }}
                      className="col-span-3"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label>Items</Label>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          type="button"
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                          onClick={() => setIsInventoryPosOpen(true)}
                        >
                          <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                          <span className="hidden sm:inline">Pick (POS)</span>
                        </Button>
                        <div className="flex items-center space-x-2">
                          <Switch id="direct-amount-mode-job" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                          <Label htmlFor="direct-amount-mode-job" className="text-sm">Direct Amount</Label>
                        </div>
                        {!isDirectAmount && (
                          <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                          </Button>
                        )}
                      </div>
                    </div>
                    {isDirectAmount ? (
                      <div className="space-y-2 pt-2">
                        <Label htmlFor="direct-amount-job">Gross Job Cost ({activeJobSymbol})</Label>
                        <Input
                          id="direct-amount-job"
                          type="number"
                          step="0.01"
                          placeholder="Enter gross job cost"
                          value={calculateJobSubtotal(editingJobOrder) || ""}
                          onChange={(e) => {
                            const gross = parseFloat(e.target.value) || 0;
                            let discountAmt = editingJobOrder.discount || 0;
                            const discPct = editingJobOrder.discountPercentage;
                            if (discPct && discPct > 0) {
                              discountAmt = Math.round(((gross * discPct) / 100) * 100) / 100;
                            }
                            const net = Math.max(0, gross - discountAmt);
                            let vatAmt = editingJobOrder.vat || 0;
                            const vatPct = editingJobOrder.vatPercentage;
                            if (vatPct && vatPct > 0) {
                              vatAmt = Math.round(((net * vatPct) / 100) * 100) / 100;
                            }
                            setEditingJobOrder((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    items: [
                                      {
                                        id: prev.items?.[0]?.id || uid(),
                                        serialNumber: "1",
                                        description: prev.description || "Direct Amount Entry",
                                        quantity: 1,
                                        price: gross,
                                        remark: "Direct Amount Entry",
                                      },
                                    ],
                                    discount: discPct ? discountAmt : prev.discount,
                                    vat: vatPct ? vatAmt : prev.vat,
                                    finalCost: Math.round((net + vatAmt) * 100) / 100,
                                  }
                                : null
                            );
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        <div className="rounded-md border min-h-[180px] max-h-[250px] overflow-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-12">S/N</TableHead>
                                {editingJobHasPartNumber && <TableHead className="w-24 text-xs">Part #</TableHead>}
                                <TableHead>Description</TableHead>
                                <TableHead className="w-14 text-center">Qty</TableHead>
                                {editingJobOrder.type === "Rental" ? (
                                  <>
                                    <TableHead className="w-28 text-right">Rate / Day ({activeJobSymbol})</TableHead>
                                    <TableHead className="w-16 text-center">Days</TableHead>
                                    <TableHead className="w-24 text-right">Total ({activeJobSymbol})</TableHead>
                                  </>
                                ) : (
                                  canViewFinancials && (
                                    <>
                                      <TableHead className="w-24 text-right">Price ({activeJobSymbol})</TableHead>
                                      <TableHead className="w-24 text-right">Total ({activeJobSymbol})</TableHead>
                                    </>
                                  )
                                )}
                                <TableHead className="text-right w-16">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {(editingJobOrder.items || []).length > 0 ? (
                                (editingJobOrder.items || []).map((item) => (
                                  <TableRow key={item.id}>
                                    <TableCell className="text-xs">{item.serialNumber}</TableCell>
                                    {editingJobHasPartNumber && (
                                      <TableCell className="text-xs font-mono text-muted-foreground">
                                        {item.partNumber || "—"}
                                      </TableCell>
                                    )}
                                    <TableCell className="text-xs font-medium">{item.description}</TableCell>
                                    <TableCell className="text-xs text-center">{item.quantity}</TableCell>
                                    {editingJobOrder.type === "Rental" ? (
                                      <>
                                        <TableCell className="text-right">
                                          <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={item.price || ""}
                                            onChange={(e) => handleUpdateItemPrice(item.id, parseFloat(e.target.value) || 0)}
                                            placeholder="0.00"
                                            className="h-7 w-24 text-right text-xs ml-auto"
                                          />
                                        </TableCell>
                                        <TableCell className="text-center">
                                          <Input
                                            type="number"
                                            min="0"
                                            placeholder="—"
                                            value={
                                              item.rentalDays !== undefined && item.rentalDays !== null && item.rentalDays > 0
                                                ? item.rentalDays
                                                : editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0
                                                ? editingJobOrder.rentalDays
                                                : ""
                                            }
                                            onChange={(e) =>
                                              handleUpdateItemRentalDays(item.id, e.target.value === "" ? 0 : parseInt(e.target.value) || 0)
                                            }
                                            className="h-7 w-14 text-center text-xs mx-auto"
                                          />
                                        </TableCell>
                                        <TableCell className="text-right text-xs font-semibold">
                                          {activeJobSymbol}
                                          {(
                                            (item.price || 0) *
                                            item.quantity *
                                            (item.rentalDays && item.rentalDays > 0
                                              ? item.rentalDays
                                              : editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0
                                              ? editingJobOrder.rentalDays
                                              : 1)
                                          ).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </TableCell>
                                      </>
                                    ) : (
                                      canViewFinancials && (
                                        <>
                                          <TableCell className="text-right text-xs">
                                            {activeJobSymbol}
                                            {(item.price || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </TableCell>
                                          <TableCell className="text-right text-xs font-semibold">
                                            {activeJobSymbol}
                                            {((item.price || 0) * item.quantity).toLocaleString("en-US", {
                                              minimumFractionDigits: 2,
                                              maximumFractionDigits: 2,
                                            })}
                                          </TableCell>
                                        </>
                                      )
                                    )}
                                    <TableCell className="text-right">
                                      <Button variant="ghost" size="icon" type="button" onClick={() => handleOpenItemDialog(item)}>
                                        <Edit className="h-4 w-4" />
                                      </Button>
                                      <Button variant="ghost" size="icon" type="button" onClick={() => handleDeleteItem(item.id)}>
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))
                              ) : (
                                <TableRow>
                                  <TableCell
                                    colSpan={editingJobOrder.type === "Rental" ? 7 : canViewFinancials ? 6 : 4}
                                    className="h-24 text-center text-muted-foreground"
                                  >
                                    No items added yet.
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </div>
                        {canViewFinancials && (
                          <div className="space-y-1 text-right text-xs text-muted-foreground pr-2 pt-1">
                            {editingJobOrder.type === "Rental" ? (
                              <div>
                                Equipment Rental{" "}
                                {editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0
                                  ? `(${editingJobOrder.rentalDays} day(s))`
                                  : "(Daily Rate)"}
                                : {activeJobSymbol}
                                {((editingJobOrder.items || []).length > 0
                                  ? (editingJobOrder.items || []).reduce(
                                      (acc, item) =>
                                        acc +
                                        (item.price || 0) *
                                          item.quantity *
                                          (item.rentalDays && item.rentalDays > 0
                                            ? item.rentalDays
                                            : editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0
                                            ? editingJobOrder.rentalDays
                                            : 1),
                                      0
                                    )
                                  : editingJobOrder.rentalRatePerDay || 0
                                ).toFixed(2)}
                              </div>
                            ) : (
                              <div>
                                Items Subtotal: {activeJobSymbol}
                                {(editingJobOrder.items || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0).toFixed(2)}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {editingJobOrder.type === "Rental" && (
                    <div className="space-y-2 pt-2 border-t">
                      <div className="flex justify-between items-center">
                        <Label className="font-semibold text-sm">Other Charges (e.g. LIH, Redress, Mob/Demob)</Label>
                        <Button size="sm" variant="outline" type="button" onClick={handleAddRentalCharge}>
                          <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Charge
                        </Button>
                      </div>
                      <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[180px] overflow-y-auto bg-muted/10">
                        {(editingJobOrder.rentalCharges || []).length > 0 ? (
                          (editingJobOrder.rentalCharges || []).map((charge) => (
                            <div key={charge.id} className="flex items-center gap-2">
                              <Input
                                placeholder="Charge Name (e.g. LIH / Replacement Cost)"
                                value={charge.name}
                                onChange={(e) => handleRentalChargeChange(charge.id, "name", e.target.value)}
                                className="h-8 flex-1 text-xs"
                              />
                              <Input
                                type="number"
                                step="0.01"
                                placeholder="Amount"
                                value={charge.amount || ""}
                                onChange={(e) =>
                                  handleRentalChargeChange(charge.id, "amount", parseFloat(e.target.value) || 0)
                                }
                                className="h-8 w-28 text-xs font-mono"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive"
                                onClick={() => handleRemoveRentalCharge(charge.id)}
                                title="Remove Charge"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-center text-muted-foreground p-2">
                            No other charges added. Click &ldquo;Add Charge&rdquo; to input charge name and amount.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {canViewFinancials && (
                    <>
                      <div className="bg-muted/30 border rounded-lg p-3 space-y-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Gross Subtotal:</span>
                          <span className="font-semibold text-foreground text-sm font-mono">
                            {activeJobSymbol}
                            {calculateJobSubtotal(editingJobOrder).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <Label className="text-xs flex items-center gap-1">
                                <Percent className="h-3 w-3 text-muted-foreground" /> Discount Given (%)
                              </Label>
                              {editingJobOrder.discountPercentage !== undefined &&
                                editingJobOrder.discountPercentage !== null &&
                                editingJobOrder.discountPercentage > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleRemoveJobDiscountPercentage}
                                    className="text-[10px] text-muted-foreground hover:text-red-600 underline font-medium"
                                    title="Remove percentage and keep exact discount amount"
                                  >
                                    Remove %
                                  </button>
                                )}
                            </div>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              placeholder="0.00"
                              value={
                                editingJobOrder.discountPercentage !== undefined &&
                                editingJobOrder.discountPercentage !== null
                                  ? editingJobOrder.discountPercentage
                                  : ""
                              }
                              onChange={(e) => handleJobDiscountPercentageChange(e.target.value)}
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Discount Amount ({activeJobSymbol})</Label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={
                                editingJobOrder.discount !== undefined && editingJobOrder.discount !== null
                                  ? editingJobOrder.discount
                                  : ""
                              }
                              onChange={(e) => handleJobDiscountAmountChange(e.target.value)}
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div className="space-y-2 pt-1 border-t">
                          {taxes.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                              <span className="text-[11px] font-medium text-muted-foreground">Apply Tax from Settings:</span>
                              <div className="flex flex-wrap items-center gap-3">
                                {taxes.map((defTax) => {
                                  const isVatType = defTax.name.toLowerCase().includes("vat");
                                  const isApplied = isVatType
                                    ? editingJobOrder.vatPercentage !== undefined &&
                                      editingJobOrder.vatPercentage !== null &&
                                      Math.abs(editingJobOrder.vatPercentage - defTax.rate) < 0.01
                                    : (editingJobOrder.otherTaxes || []).some(
                                        (t) => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase()
                                      );
                                  const taxLabel = defTax.name.includes(`${defTax.rate}%`)
                                    ? defTax.name
                                    : `${defTax.name} (${defTax.rate}%)`;
                                  return (
                                    <div key={defTax.id} className="flex items-center space-x-1.5">
                                      <Checkbox
                                        id={`dash-job-form-tax-${defTax.id}`}
                                        checked={isApplied}
                                        onCheckedChange={(checked) => {
                                          if (isVatType) {
                                            handleJobVatPercentageChange(checked ? String(defTax.rate) : "");
                                          } else {
                                            if (checked) {
                                              handleAddOtherTax(defTax);
                                            } else {
                                              const existing = (editingJobOrder.otherTaxes || []).find(
                                                (t) => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase()
                                              );
                                              if (existing) handleRemoveOtherTax(existing.id);
                                            }
                                          }
                                        }}
                                      />
                                      <Label
                                        htmlFor={`dash-job-form-tax-${defTax.id}`}
                                        className="text-xs font-medium text-primary cursor-pointer"
                                      >
                                        {taxLabel}
                                      </Label>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <Label className="text-xs flex items-center gap-1">
                                  <Percent className="h-3 w-3 text-muted-foreground" /> VAT Rate (%)
                                </Label>
                                {editingJobOrder.vatPercentage || editingJobOrder.vat ? (
                                  <button
                                    type="button"
                                    onClick={() => handleJobVatPercentageChange("")}
                                    className="text-[10px] text-destructive hover:underline"
                                  >
                                    Clear VAT
                                  </button>
                                ) : null}
                              </div>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                placeholder="0.00"
                                value={
                                  editingJobOrder.vatPercentage !== undefined && editingJobOrder.vatPercentage !== null
                                    ? editingJobOrder.vatPercentage
                                    : ""
                                }
                                onChange={(e) => handleJobVatPercentageChange(e.target.value)}
                                className="h-8 text-xs font-mono"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">VAT Amount ({activeJobSymbol})</Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={
                                  editingJobOrder.vat !== undefined && editingJobOrder.vat !== null
                                    ? editingJobOrder.vat
                                    : ""
                                }
                                onChange={(e) => handleJobVatAmountChange(e.target.value)}
                                className="h-8 text-xs font-mono"
                              />
                            </div>
                          </div>

                          {(editingJobOrder.otherTaxes || []).map((tax) => (
                            <div key={tax.id} className="p-2 rounded-md border bg-muted/20 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 flex-1 max-w-[200px]">
                                  <Label className="text-[11px] text-muted-foreground shrink-0 font-medium">Tax Name:</Label>
                                  <Input
                                    value={tax.name}
                                    onChange={(e) => handleOtherTaxChange(tax.id, "name", e.target.value)}
                                    placeholder="e.g. WHT, NCD"
                                    className="h-6 text-xs px-2 py-0 font-medium bg-background"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOtherTax(tax.id)}
                                  className="text-[10px] text-destructive hover:underline flex items-center gap-1"
                                >
                                  <Trash2 className="h-3 w-3" /> Remove Tax
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <Label className="text-xs flex items-center gap-1">
                                    <Percent className="h-3 w-3 text-muted-foreground" /> {tax.name || "Tax"} Rate (%)
                                  </Label>
                                  <Input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.01"
                                    placeholder="0.00"
                                    value={tax.rate !== undefined && tax.rate !== null ? tax.rate : ""}
                                    onChange={(e) => handleOtherTaxChange(tax.id, "rate", e.target.value)}
                                    className="h-8 text-xs font-mono bg-background"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs">
                                    {tax.name || "Tax"} Amount ({activeJobSymbol})
                                  </Label>
                                  <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0.00"
                                    value={tax.amount !== undefined && tax.amount !== null ? tax.amount : ""}
                                    onChange={(e) => handleOtherTaxChange(tax.id, "amount", e.target.value)}
                                    className="h-8 text-xs font-mono bg-background"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}

                          <div className="flex items-center justify-between pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleAddOtherTax()}
                              className="text-xs text-primary hover:underline font-medium flex items-center gap-1"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Other Tax (WHT, NCD, etc.)
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                          <span>Net Job Total:</span>
                          <span className="text-base text-primary font-mono">
                            {activeJobSymbol}
                            {(editingJobOrder.finalCost !== undefined && editingJobOrder.finalCost !== null
                              ? editingJobOrder.finalCost
                              : Math.max(
                                  0,
                                  calculateJobSubtotal(editingJobOrder) -
                                    (editingJobOrder.discount || 0) +
                                    (editingJobOrder.vat || 0) +
                                    (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0)
                                )
                            ).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <Label htmlFor="payment-status">Payment Status</Label>
                        <Select
                          value={editingJobOrder.paymentStatus}
                          onValueChange={(value: PaymentStatus) => handleJobPaymentStatusChange(value)}
                        >
                          <SelectTrigger id="payment-status">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Unpaid">Unpaid</SelectItem>
                            <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                            <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <Label>Payment History</Label>
                          <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Payment
                          </Button>
                        </div>
                        <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[160px] overflow-y-auto">
                          {(editingJobOrder.payments || []).length > 0 ? (
                            (editingJobOrder.payments || []).map((p) => (
                              <div key={p.id} className="flex items-center gap-2">
                                <Input
                                  type="date"
                                  value={(() => {
                                    if (!p.date) return "";
                                    const d = new Date(p.date);
                                    return isNaN(d.getTime()) ? "" : format(d, "yyyy-MM-dd");
                                  })()}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    const d = new Date(val);
                                    if (isNaN(d.getTime())) return;
                                    handlePaymentChange(p.id, "date", d.toISOString());
                                  }}
                                  className="h-8"
                                />
                                <Input
                                  type="number"
                                  placeholder="Enter partial amount..."
                                  value={p.amount === 0 ? "" : p.amount}
                                  onChange={(e) => handlePaymentChange(p.id, "amount", parseFloat(e.target.value) || 0)}
                                  className="h-8"
                                />
                                <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, "method", value)}>
                                  <SelectTrigger className="h-8">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {paymentTypes.map((pt) => (
                                      <SelectItem key={pt.id} value={pt.name}>
                                        {pt.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePayment(p.id)}>
                                  <XCircle className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  <Separator />

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="font-semibold text-sm flex items-center gap-1.5">
                        <Paperclip className="h-4 w-4 text-primary" /> Attached Documents / Files
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          onClick={() => setIsUploadDialogOpen(true)}
                          className="gap-1 text-xs h-8"
                          title="Link from File Manager or Upload & File"
                        >
                          <FolderUp className="h-3.5 w-3.5 text-primary" />
                          <span className="hidden sm:inline">File Manager / Link</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          onClick={() => jobOrderFileInputRef.current?.click()}
                          disabled={isUploadingJobOrderDoc}
                          className="gap-1 text-xs h-8"
                          title="Attach Local File"
                        >
                          {isUploadingJobOrderDoc ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">{isUploadingJobOrderDoc ? "Uploading..." : "Attach File"}</span>
                        </Button>
                      </div>
                      <input
                        type="file"
                        ref={jobOrderFileInputRef}
                        onChange={handleJobOrderFileUpload}
                        multiple
                        className="hidden"
                      />
                    </div>
                    <div className="space-y-1.5 rounded-md border p-2 min-h-[50px] max-h-[140px] overflow-y-auto bg-muted/20">
                      {(editingJobOrder.requestDocuments || []).length > 0 ? (
                        (editingJobOrder.requestDocuments || []).map((docRef, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                            <span className="truncate max-w-[280px] font-mono">
                              {typeof docRef === "string" ? (docRef as string).split("/").pop() : docRef.path.split("/").pop()}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 gap-1 shrink-0"
                              onClick={() => handleRemoveJobOrderDocument(idx)}
                              title="Unlink this document from job order"
                            >
                              <Unlink className="h-3 w-3" />
                              <span className="hidden sm:inline">Unlink</span>
                            </Button>
                          </div>
                        ))
                      ) : (
                        <p className="text-[11px] text-center text-muted-foreground p-2">
                          No documents attached. You can attach drawings, customer PO, delivery notes, or job photos.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={onClose} disabled={isSaving}>
                  Cancel
                </Button>
                <Button onClick={handleSaveJobOrder} disabled={isSaving}>
                  {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save Job Order
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="p-4 sm:p-5 pb-3 border-b shrink-0 bg-muted/10 pr-24">
            <div className="flex justify-between items-center gap-2">
              <DialogTitle className="text-base font-semibold">
                {editingItem && editingJobOrder?.items?.some((i) => i.id === editingItem.id) ? "Edit Item" : "Add New Item"}
              </DialogTitle>
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setIsItemDialogOpen(false);
                    setIsSheetModalOpen(true);
                  }}
                  className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 text-xs gap-1.5 h-8 px-2.5"
                  title="Open Spreadsheet Sheet to paste multiple items"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Sheet (Paste)
                </Button>
                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={handleExportTemplate}>
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Template
                </Button>
                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => fileInputRef.current?.click()}>
                  <Import className="mr-1.5 h-3.5 w-3.5" /> Import
                </Button>
                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
              </div>
            </div>
          </DialogHeader>
          {editingItem && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="flex items-center space-x-4 bg-muted/20 p-2.5 rounded-md border text-sm">
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="radio" id="dash-from-inventory-job" name="dash-item-source-job" checked={!isManualItem} onChange={() => handleSetManualItem(false)} />
                  <span>Select from Inventory</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input type="radio" id="dash-manual-job" name="dash-item-source-job" checked={isManualItem} onChange={() => handleSetManualItem(true)} />
                  <span>Add Manually</span>
                </label>
              </div>

              {!isManualItem ? (
                <div className="space-y-2">
                  <Label>Inventory Item</Label>
                  <Popover open={inventoryPopoverOpen} onOpenChange={setInventoryPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" role="combobox" aria-expanded={inventoryPopoverOpen} className="w-full justify-between">
                        <span className="truncate">
                          {editingItem.inventoryItemId
                            ? inventory.find((i) => i.id === editingItem.inventoryItemId)?.name
                            : "Select an item..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <div className="p-2 border-b">
                        <Input
                          placeholder="Search inventory..."
                          value={inventorySearch}
                          onChange={(e) => setInventorySearch(e.target.value)}
                          className="h-8"
                        />
                      </div>
                      <ScrollArea className="h-64">
                        <Accordion type="single" collapsible className="w-full">
                          {inventoryCategories.map((category) => {
                            const categoryItems = inventory.filter(
                              (item) =>
                                item.inventoryCategoryId === category.id &&
                                (inventorySearch === "" || item.name.toLowerCase().includes(inventorySearch.toLowerCase()))
                            );
                            if (categoryItems.length === 0) return null;
                            return (
                              <AccordionItem value={category.id} key={category.id}>
                                <AccordionTrigger className="px-4 py-2 text-sm hover:no-underline">
                                  {category.name}
                                </AccordionTrigger>
                                <AccordionContent>
                                  <div className="flex flex-col">
                                    {categoryItems.map((item) => (
                                      <Button
                                        key={item.id}
                                        variant="ghost"
                                        className="justify-start h-auto px-4 py-2 text-left"
                                        onClick={() => handleInventoryItemSelect(item)}
                                        disabled={item.quantity <= 0}
                                      >
                                        <div className="flex items-center gap-2">
                                          <Check className={cn("h-4 w-4", editingItem?.inventoryItemId === item.id ? "opacity-100" : "opacity-0")} />
                                          <div>
                                            <p className={cn(item.quantity <= 0 ? "text-muted-foreground" : "")}>{item.name}</p>
                                            <p className="text-xs text-muted-foreground">{item.quantity} in stock</p>
                                          </div>
                                        </div>
                                      </Button>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                        {inventory.filter((i) => inventorySearch === "" || i.name.toLowerCase().includes(inventorySearch.toLowerCase())).length === 0 && (
                          <p className="p-4 text-sm text-center text-muted-foreground">No items found for &ldquo;{inventorySearch}&rdquo;.</p>
                        )}
                      </ScrollArea>
                    </PopoverContent>
                  </Popover>
                  <div className="space-y-2 pt-1">
                    <Label htmlFor="dash-item-part-no-inv" className="flex items-center gap-1.5 text-xs">
                      Part Number <span className="text-[11px] text-muted-foreground font-normal">(Optional)</span>
                    </Label>
                    <Input
                      id="dash-item-part-no-inv"
                      placeholder="e.g. PN-45920 or OEM-012"
                      value={editingItem?.partNumber || ""}
                      onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, partNumber: e.target.value } : null))}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="dash-item-sn">S/N</Label>
                      <Input
                        id="dash-item-sn"
                        value={editingItem?.serialNumber || ""}
                        onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, serialNumber: e.target.value } : null))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="dash-item-part-no" className="flex items-center gap-1.5">
                        Part Number <span className="text-[11px] text-muted-foreground font-normal">(Optional)</span>
                      </Label>
                      <Input
                        id="dash-item-part-no"
                        placeholder="e.g. PN-45920 or OEM-012"
                        value={editingItem?.partNumber || ""}
                        onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, partNumber: e.target.value } : null))}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dash-item-desc">Equipment Description</Label>
                    <Textarea
                      id="dash-item-desc"
                      rows={2}
                      value={editingItem?.description || ""}
                      onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, description: e.target.value } : null))}
                      required
                    />
                    {matchingCatalogSuggestions.length > 0 && (
                      <div className="p-2 border rounded-md bg-muted/30 space-y-1 mt-1 max-h-32 overflow-y-auto">
                        <span className="text-[10px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                          <Database className="h-3 w-3 text-indigo-600" />
                          Data Center Suggestions (Click to fill description):
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {matchingCatalogSuggestions.map((sug) => (
                            <button
                              key={sug.id}
                              type="button"
                              onClick={() => setEditingItem((prev) => (prev ? { ...prev, description: sug.displayName } : null))}
                              className="text-xs px-2 py-0.5 rounded border bg-card hover:bg-indigo-50 hover:border-indigo-400 dark:hover:bg-indigo-950 text-left transition-colors font-medium truncate max-w-full"
                            >
                              {sug.displayName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div
                className={cn(
                  "grid gap-4",
                  editingJobOrder?.type === "Rental"
                    ? canViewFinancials || isManualItem
                      ? "grid-cols-3"
                      : "grid-cols-2"
                    : canViewFinancials || isManualItem
                    ? "grid-cols-2"
                    : "grid-cols-1"
                )}
              >
                <div className="space-y-2">
                  <Label htmlFor="dash-item-qty">Quantity</Label>
                  <Input
                    id="dash-item-qty"
                    type="number"
                    min="1"
                    value={editingItem?.quantity || 1}
                    onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, quantity: parseInt(e.target.value) || 1 } : null))}
                  />
                </div>
                {editingJobOrder?.type === "Rental" && (
                  <div className="space-y-2">
                    <Label htmlFor="dash-item-days">Rental Days</Label>
                    <Input
                      id="dash-item-days"
                      type="number"
                      min="0"
                      placeholder="Blank / Open"
                      value={
                        editingItem?.rentalDays !== undefined && editingItem?.rentalDays !== null && editingItem.rentalDays > 0
                          ? editingItem.rentalDays
                          : ""
                      }
                      onChange={(e) =>
                        setEditingItem((prev) =>
                          prev ? { ...prev, rentalDays: e.target.value === "" ? undefined : parseInt(e.target.value) || undefined } : null
                        )
                      }
                    />
                  </div>
                )}
                {(canViewFinancials || isManualItem || editingJobOrder?.type === "Rental") && (
                  <div className="space-y-2">
                    <Label htmlFor="dash-item-price">
                      {editingJobOrder?.type === "Rental" ? `Rate / Day (${activeJobSymbol})` : `Price (${activeJobSymbol})`}
                    </Label>
                    <Input
                      id="dash-item-price"
                      type="number"
                      step="0.01"
                      value={editingItem?.price || 0}
                      onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, price: parseFloat(e.target.value) || 0 } : null))}
                      disabled={!isManualItem && editingJobOrder?.type !== "Rental"}
                    />
                  </div>
                )}
              </div>

              {itemPriceSuggestions && itemPriceSuggestions.allClientPrices.length > 0 && (
                <div className="p-3 rounded-lg border border-indigo-200/80 bg-indigo-50/40 dark:bg-indigo-950/20 dark:border-indigo-900/60 space-y-2 mt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                      <Database className="h-3.5 w-3.5 text-indigo-600" />
                      Data Center Pricing Intelligence
                    </span>
                    <span className="text-[10px] text-muted-foreground">Click a rate to apply</span>
                  </div>
                  {itemPriceSuggestions.clientSpecificPrice && (
                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-md flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold block">
                          Last rate for this client ({itemPriceSuggestions.clientSpecificPrice.clientName}):
                        </span>
                        <span className="font-mono font-bold text-xs text-emerald-900 dark:text-emerald-200">
                          {itemPriceSuggestions.clientSpecificPrice.currency}{" "}
                          {itemPriceSuggestions.clientSpecificPrice.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        onClick={() =>
                          setEditingItem((prev) =>
                            prev ? { ...prev, price: itemPriceSuggestions.clientSpecificPrice!.price } : null
                          )
                        }
                      >
                        Apply Rate
                      </Button>
                    </div>
                  )}
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Rates Charged to Other Clients:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {itemPriceSuggestions.allClientPrices.slice(0, 4).map((cp, idx) => {
                        const isCurrentPrice = editingItem?.price === cp.price;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setEditingItem((prev) => (prev ? { ...prev, price: cp.price } : null))}
                            className={cn(
                              "text-[11px] font-mono px-2.5 py-1 rounded border text-left transition-colors flex items-center gap-1.5",
                              isCurrentPrice
                                ? "bg-emerald-100/80 border-emerald-400 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400 font-bold"
                                : "bg-card hover:bg-indigo-50 hover:border-indigo-400 dark:hover:bg-indigo-950"
                            )}
                            title={`Click to set unit price to ${cp.currency} ${cp.price.toLocaleString()}`}
                          >
                            <span className="font-semibold text-foreground truncate max-w-[150px]">{cp.clientName}:</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              {cp.currency} {cp.price.toLocaleString()}
                            </span>
                            {isCurrentPrice && (
                              <span className="text-[9px] bg-emerald-600 text-white px-1 rounded font-sans font-medium">Applied</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="dash-item-remark">Remark</Label>
                <Textarea
                  id="dash-item-remark"
                  rows={2}
                  value={editingItem?.remark || ""}
                  onChange={(e) => setEditingItem((prev) => (prev ? { ...prev, remark: e.target.value } : null))}
                />
              </div>
            </div>
          )}
          <DialogFooter className="p-4 border-t bg-muted/20 shrink-0 flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveItem}>Save Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSaveNewCustomer}>
            <DialogHeader>
              <DialogTitle>Create New Customer</DialogTitle>
              <DialogDescription>Add a new customer to your client base.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="dash-new-customer-name">
                  Company / Client Name <span className="text-destructive">*</span>
                </Label>
                <Input id="dash-new-customer-name" name="name" defaultValue={newCustomerName} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dash-new-customer-code" className="text-xs">Company Code (Short Name)</Label>
                  <Input id="dash-new-customer-code" name="companyCode" placeholder="e.g. MEL, MIL" className="font-mono uppercase text-xs" />
                  <p className="text-[10px] text-muted-foreground">Used in Quote &amp; Invoice numbers (replaces -CUST-)</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dash-new-customer-contact" className="text-xs">Contact Person</Label>
                  <Input id="dash-new-customer-contact" name="contactPerson" placeholder="e.g. Engr. David" className="text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dash-new-customer-email" className="text-xs">Email</Label>
                  <Input id="dash-new-customer-email" name="email" type="email" className="text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dash-new-customer-phone" className="text-xs">Phone</Label>
                  <Input id="dash-new-customer-phone" name="phone" className="text-xs" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Default Bank Account(s) for Invoices</Label>
                <div className="rounded-md border p-2 space-y-1.5 max-h-36 overflow-y-auto bg-muted/20">
                  {!businessProfile?.bankAccounts || businessProfile.bankAccounts.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-1">No company bank accounts configured.</p>
                  ) : (
                    businessProfile.bankAccounts.map((b) => (
                      <label key={b.id} className="flex items-start gap-2 p-1.5 rounded-sm border cursor-pointer hover:bg-muted/50 border-transparent bg-background text-xs">
                        <input type="checkbox" name="defaultBankAccountIds" value={b.id} className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary" />
                        <div className="leading-snug">
                          <span className="font-medium text-foreground">{b.bankName}</span>
                          <span className="text-muted-foreground font-mono text-[11px] ml-1">({b.accountNumber})</span>
                          {b.accountName && <p className="text-[10px] text-muted-foreground">{b.accountName}</p>}
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="dash-new-customer-address">Address</Label>
                <Textarea id="dash-new-customer-address" name="address" placeholder="Customer physical address..." className="text-xs min-h-[60px]" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setIsNewCustomerDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Customer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentUploadDialog
        isOpen={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        jobOrder={editingJobOrder as JobOrder}
        onUploadComplete={handleUploadComplete}
        onUnlinkComplete={handleUnlinkComplete}
      />

      <InventoryPosPickerModal
        isOpen={isInventoryPosOpen}
        onClose={() => setIsInventoryPosOpen(false)}
        onConfirm={handleConfirmPosPicks}
        hidePrice={!canViewFinancials}
        title={editingJobOrder?.type === "Rental" ? "Select Rental Equipment from Inventory (POS)" : "Select Order Items from Inventory (POS)"}
        description={
          editingJobOrder?.type === "Rental"
            ? "Browse warehouse equipment and tools to add for rental."
            : "Browse warehouse items, choose quantities and unit prices for this order."
        }
        initialItems={
          editingJobOrder?.items?.map((it) => ({
            inventoryItemId: it.inventoryItemId || null,
            name: it.description,
            quantity: it.quantity,
            price: it.price || 0,
          })) || []
        }
      />

      <SheetPasteModal
        isOpen={isSheetModalOpen}
        onClose={() => setIsSheetModalOpen(false)}
        onSave={handleSaveSheetItems}
        existingItems={(editingJobOrder?.items || []).map((it, idx) => ({
          sn: it.serialNumber || String(idx + 1),
          description: it.description,
          unitPrice: it.price || 0,
          quantity: it.quantity || 1,
        }))}
        currency={activeJobCurrency}
        customerName={currentCustomerName}
        dataCenterCatalog={dataCenterCatalog}
        title="Job Order Sheet Items (Spreadsheet Option)"
        description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row."
      />
    </>
  );
}
