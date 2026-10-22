"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Search,
  X,
  LayoutGrid,
  List,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Check,
  CheckCircle2,
  Package,
  Boxes,
  AlertTriangle,
  Layers,
  Filter,
  Sparkles,
  ArrowRight,
  Store,
  PlusCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSettings } from "@/hooks/use-settings";
import { cn } from "@/lib/utils";
import type { InventoryItem } from "@/lib/types";
import { AddMultipleInventoryItemsDialog } from "@/components/add-multiple-inventory-items-dialog";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";

export interface SelectedInventoryPick {
  inventoryItemId: string;
  name: string;
  quantity: number;
  price: number;
  categoryName?: string;
  imageUrl?: string | null;
  type?: "Raw Material" | "Finished Good";
  maxAvailableQuantity: number;
  currency?: string;
  exchangeRate?: number;
}

interface InventoryPosPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedItems: SelectedInventoryPick[]) => void;
  title?: string;
  description?: string;
  initialItems?: {
    inventoryItemId?: string | null;
    name?: string;
    quantity?: number;
    price?: number;
  }[];
  allowZeroStock?: boolean;
  hidePrice?: boolean;
  isRestock?: boolean;
  inventory?: InventoryItem[];
  categories?: any[];
  currency?: string;
}

const EMPTY_INITIAL_ITEMS: any[] = [];

export function InventoryPosPickerModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  initialItems = EMPTY_INITIAL_ITEMS,
  allowZeroStock = true,
  hidePrice = false,
  isRestock = false,
  currency: propCurrency,
}: InventoryPosPickerModalProps) {
  const modalTitle = title || (isRestock ? "Select Stock Items to Restock (POS)" : "Select from Inventory (POS Catalog)");
  const modalDescription = description || (isRestock ? "Browse warehouse inventory, choose quantities and unit prices to restock your inventory." : "Browse warehouse stock, search items, and add them to your selection cart.");
  const { inventory, inventoryCategories, currency: globalCurrency, exchangeRates, loggedInUser } = useSettings();
  const effectiveCurrency = propCurrency || globalCurrency || "NGN";
  const baseSym = getCurrencySymbol(effectiveCurrency);
  const canViewFinancials = canUserViewFinancials(loggedInUser);
  const effectiveHidePrice = hidePrice || !canViewFinancials;

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [isAddStockItemsOpen, setIsAddStockItemsOpen] = useState(false);

  // Cart state: map inventoryItemId -> item pick details
  const [cart, setCart] = useState<Record<string, SelectedInventoryPick>>({});

  // Track open state transition to prevent infinite update loops
  const wasOpenRef = useRef(false);

  // Handler for when new items are created via AddMultipleInventoryItemsDialog
  const handleItemsAdded = (newItems: InventoryItem[]) => {
    newItems.forEach((item) => {
      const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
      const itCurr = item.currency || effectiveCurrency;
      const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
      setCart((prev) => ({
        ...prev,
        [item.id]: {
          inventoryItemId: item.id,
          name: item.name,
          quantity: Math.max(1, item.quantity > 0 ? 1 : 1),
          price: typeof item.price === "number" ? item.price : 0,
          categoryName: cat?.name || "General",
          imageUrl: item.imageUrl,
          type: item.type,
          maxAvailableQuantity: item.quantity,
          currency: itCurr,
          exchangeRate: itRate,
        },
      }));
    });
    setSelectedCategoryId("ALL");
    setSearchTerm("");
  };

  // Sync initial items when modal opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const initialMap: Record<string, SelectedInventoryPick> = {};
      if (initialItems && initialItems.length > 0) {
        initialItems.forEach((init) => {
          if (init.inventoryItemId) {
            const matchedInv = inventory.find((i) => i.id === init.inventoryItemId);
            const cat = inventoryCategories.find((c) => c.id === matchedInv?.inventoryCategoryId);
            const itCurr = matchedInv?.currency || effectiveCurrency;
            const itRate = matchedInv?.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
            initialMap[init.inventoryItemId] = {
              inventoryItemId: init.inventoryItemId,
              name: init.name || matchedInv?.name || "Inventory Item",
              quantity: Math.max(1, init.quantity || 1),
              price: typeof init.price === "number" ? init.price : (matchedInv?.price || 0),
              categoryName: cat?.name || "General",
              imageUrl: matchedInv?.imageUrl,
              type: matchedInv?.type,
              maxAvailableQuantity: matchedInv?.quantity ?? 0,
              currency: itCurr,
              exchangeRate: itRate,
            };
          }
        });
      }
      setCart(initialMap);
      setSearchTerm("");
    } else if (!isOpen) {
      wasOpenRef.current = false;
    }
  }, [isOpen]);

  // Categories with count
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: inventory.length };
    inventory.forEach((item) => {
      const catId = item.inventoryCategoryId || "uncategorized";
      counts[catId] = (counts[catId] || 0) + 1;
    });
    return counts;
  }, [inventory]);

  // Filtered inventory items
  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      // Category filter
      if (selectedCategoryId !== "ALL" && item.inventoryCategoryId !== selectedCategoryId) {
        return false;
      }
      // Stock filter
      if (inStockOnly && item.quantity <= 0) {
        return false;
      }
      // Search filter
      if (searchTerm.trim() !== "") {
        const query = searchTerm.toLowerCase().trim();
        const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
        const nameMatch = item.name?.toLowerCase().includes(query);
        const catMatch = cat?.name?.toLowerCase().includes(query);
        const typeMatch = item.type?.toLowerCase().includes(query);
        if (!nameMatch && !catMatch && !typeMatch) {
          return false;
        }
      }
      return true;
    });
  }, [inventory, selectedCategoryId, inStockOnly, searchTerm, inventoryCategories]);

  // Add / Increment item in cart
  const handleAddItem = (item: InventoryItem) => {
    const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
    const itCurr = item.currency || effectiveCurrency;
    const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
    setCart((prev) => {
      const existing = prev[item.id];
      const currentQty = existing ? existing.quantity : 0;
      return {
        ...prev,
        [item.id]: {
          inventoryItemId: item.id,
          name: item.name,
          quantity: currentQty + 1,
          price: typeof item.price === "number" ? item.price : 0,
          categoryName: cat?.name || "General",
          imageUrl: item.imageUrl,
          type: item.type,
          maxAvailableQuantity: item.quantity,
          currency: itCurr,
          exchangeRate: itRate,
        },
      };
    });
  };

  // Increment item in cart
  const handleIncrementItem = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: {
          ...existing,
          quantity: existing.quantity + 1,
        },
      };
    });
  };

  // Decrement item in cart
  const handleDecrementItem = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const newCart = { ...prev };
        delete newCart[itemId];
        return newCart;
      }
      return {
        ...prev,
        [itemId]: {
          ...existing,
          quantity: existing.quantity - 1,
        },
      };
    });
  };

  // Set explicit quantity
  const handleSetQuantity = (itemId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => {
        const newCart = { ...prev };
        delete newCart[itemId];
        return newCart;
      });
      return;
    }
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: {
          ...existing,
          quantity: qty,
        },
      };
    });
  };

  // Remove completely from cart
  const handleRemoveItem = (itemId: string) => {
    setCart((prev) => {
      const newCart = { ...prev };
      delete newCart[itemId];
      return newCart;
    });
  };

  // Clear cart
  const handleClearCart = () => {
    setCart({});
  };

  // Cart summary calculations
  const cartList = useMemo(() => Object.values(cart), [cart]);
  const totalCartUnits = useMemo(
    () => cartList.reduce((sum, item) => sum + item.quantity, 0),
    [cartList]
  );
  const totalCartAmount = useMemo(
    () => cartList.reduce((sum, item) => sum + item.quantity * item.price, 0),
    [cartList]
  );
  const totalCartBaseAmount = useMemo(() => {
    return cartList.reduce((sum, item) => {
      const itCurr = item.currency || effectiveCurrency;
      const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
      const conv = convertToBaseCurrency(item.quantity * item.price, itCurr, effectiveCurrency, exchangeRates, itRate);
      return sum + conv.baseAmount;
    }, 0);
  }, [cartList, effectiveCurrency, exchangeRates]);

  const allCartSameCurrency = useMemo(() => {
    if (cartList.length === 0) return true;
    const firstCurr = cartList[0].currency || effectiveCurrency;
    return cartList.every((it) => (it.currency || effectiveCurrency) === firstCurr);
  }, [cartList, effectiveCurrency]);

  const commonCartCurrency = cartList[0]?.currency || effectiveCurrency;
  const isCartForeign = commonCartCurrency.toUpperCase() !== effectiveCurrency.toUpperCase();

  const handleConfirmPicks = () => {
    onConfirm(cartList);
    onClose();
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-6xl w-[96vw] h-[90vh] max-h-[850px] p-0 flex flex-col gap-0 overflow-hidden bg-background shadow-2xl border">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-6 py-4 border-b bg-muted/30 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                {modalTitle}
                <Badge variant="outline" className={cn("text-xs", isRestock ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300" : "bg-primary/5 text-primary border-primary/20")}>
                  {isRestock ? "Restock (POS)" : hidePrice ? "Stock Issue" : "POS Mode"}
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {modalDescription}
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center mr-6">
            <div className="flex items-center bg-muted/60 p-1 rounded-lg border text-muted-foreground">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "p-1.5 rounded-md flex items-center gap-1.5 text-xs font-medium transition-all",
                  viewMode === "grid"
                    ? "bg-background text-foreground shadow-xs"
                    : "hover:text-foreground"
                )}
                title="Grid View (POS Cards)"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "p-1.5 rounded-md flex items-center gap-1.5 text-xs font-medium transition-all",
                  viewMode === "list"
                    ? "bg-background text-foreground shadow-xs"
                    : "hover:text-foreground"
                )}
                title="List View (Table Rows)"
              >
                <List className="w-4 h-4" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="px-6 py-3 border-b bg-background flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by item name, SKU, or category..."
              className="pl-9 pr-8 h-9 text-sm rounded-lg"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddStockItemsOpen(true)}
              className="h-8 text-xs font-semibold border-emerald-300 text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 hover:text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 shrink-0"
              title="Add New Item(s) to Stock"
            >
              <PlusCircle className="w-3.5 h-3.5 mr-1.5 text-emerald-600 dark:text-emerald-400" />
              Add Item(s)
            </Button>

            <Button
              type="button"
              variant={inStockOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setInStockOnly(!inStockOnly)}
              className="h-8 text-xs font-medium shrink-0"
            >
              <Boxes className="w-3.5 h-3.5 mr-1.5" />
              In Stock Only
            </Button>

            <span className="text-xs text-muted-foreground whitespace-nowrap pl-2 border-l">
              Showing <strong className="text-foreground">{filteredInventory.length}</strong> items
            </span>
          </div>
        </div>

        {/* Category Filter Chips Bar */}
        <div className="px-6 py-2 border-b bg-muted/15 flex items-center gap-1.5 overflow-x-auto scrollbar-none text-xs">
          <span className="text-muted-foreground font-medium flex items-center mr-1">
            <Filter className="w-3 h-3 mr-1" /> Category:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategoryId("ALL")}
            className={cn(
              "px-3 py-1 rounded-full whitespace-nowrap text-xs font-medium transition-all",
              selectedCategoryId === "ALL"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground"
            )}
          >
            All Items ({categoryCounts["ALL"] || 0})
          </button>
          {inventoryCategories.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  "px-3 py-1 rounded-full whitespace-nowrap text-xs font-medium transition-all",
                  selectedCategoryId === cat.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground"
                )}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>

        {/* Main Content Area: Left Catalog (65-70%) + Right Cart Drawer (30-35%) */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Catalog View */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-muted/10">
            {filteredInventory.length === 0 ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center p-8">
                <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-3">
                  <Package className="w-7 h-7" />
                </div>
                <h4 className="font-semibold text-base">No inventory items found</h4>
                <p className="text-sm text-muted-foreground max-w-sm mt-1">
                  {searchTerm
                    ? `No items match "${searchTerm}". Try a different keyword or category.`
                    : "There are currently no items in this inventory category."}
                </p>
                {(searchTerm || selectedCategoryId !== "ALL" || inStockOnly) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedCategoryId("ALL");
                      setInStockOnly(false);
                    }}
                  >
                    Reset Filters
                  </Button>
                )}
              </div>
            ) : viewMode === "grid" ? (
              /* POS Grid View */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3.5">
                {filteredInventory.map((item) => {
                  const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
                  const inCart = cart[item.id];
                  const isOutOfStock = item.quantity <= 0;
                  const isLowStock = item.quantity > 0 && item.quantity <= 5;

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "group relative rounded-xl border bg-card p-3.5 flex flex-col justify-between transition-all duration-200 hover:shadow-md",
                        inCart
                          ? "border-primary ring-2 ring-primary/20 bg-primary/[0.02]"
                          : "hover:border-primary/40",
                        isOutOfStock && !allowZeroStock && "opacity-60 pointer-events-none"
                      )}
                    >
                      {/* Top row: Category tag & Stock badge */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-medium text-muted-foreground truncate max-w-[120px]">
                          {cat?.name || item.type || "Inventory"}
                        </span>

                        {item.quantity < 0 ? (
                          <Badge
                            variant="destructive"
                            className="text-[10px] px-1.5 py-0 h-4 bg-rose-600 text-white font-bold"
                          >
                            Deficit: {item.quantity}
                          </Badge>
                        ) : isOutOfStock ? (
                          <Badge
                            variant={isRestock ? "outline" : "destructive"}
                            className={cn(
                              "text-[10px] px-1.5 py-0 h-4",
                              isRestock && "border-rose-400 text-rose-600 bg-rose-50 dark:bg-rose-950/40"
                            )}
                          >
                            {isRestock ? "Needs Restock" : "Out of Stock"}
                          </Badge>
                        ) : isLowStock ? (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950/40">
                            Low: {item.quantity}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40">
                            Stock: {item.quantity}
                          </Badge>
                        )}
                      </div>

                      {/* Middle: Thumbnail + Title + Price */}
                      <div className="flex items-start gap-3 my-1">
                        {/* Thumbnail */}
                        <div className="w-12 h-12 rounded-lg bg-muted flex-shrink-0 flex items-center justify-center overflow-hidden border border-border/60">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-primary/5 to-muted text-primary/70 font-bold text-xs uppercase">
                              {item.name ? item.name.slice(0, 2) : <Package className="w-5 h-5" />}
                            </div>
                          )}
                        </div>

                        {/* Title and Price / Category */}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-sm leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                            {item.name}
                          </h4>
                          {!effectiveHidePrice ? (
                            (() => {
                              const itCurr = item.currency || effectiveCurrency;
                              const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                              const itSym = getCurrencySymbol(itCurr);
                              const isItForeign = itCurr.toUpperCase() !== effectiveCurrency.toUpperCase();
                              const itConv = convertToBaseCurrency(item.price || 0, itCurr, effectiveCurrency, exchangeRates, itRate);
                              return (
                                <div className="mt-1">
                                  <div className="text-base font-bold text-foreground">
                                    {itSym}
                                    {Number(item.price || 0).toLocaleString(undefined, {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                  </div>
                                  {isItForeign && itConv.isConverted && (
                                    <div className="text-[10px] text-muted-foreground font-normal">
                                      ≈ {baseSym} {itConv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            <div className="text-xs text-muted-foreground mt-1 font-medium">
                              {cat?.name || "General"}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Action: Add or Stepper */}
                      <div className="mt-3 pt-2.5 border-t flex items-center justify-between">
                        {inCart ? (
                          <div className="flex items-center justify-between w-full bg-primary/10 rounded-lg p-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleDecrementItem(item.id)}
                              className="h-7 w-7 rounded-md hover:bg-background text-primary hover:text-primary shadow-xs"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="font-bold text-sm px-2 text-primary">
                              {inCart.quantity} {isRestock ? "to restock" : "in cart"}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleAddItem(item)}
                              className="h-7 w-7 rounded-md hover:bg-background text-primary hover:text-primary shadow-xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddItem(item)}
                            className="w-full h-8 text-xs font-medium hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all duration-150 shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 mr-1" />
                            {isRestock ? "Add to Restock" : "Add to Picks"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* POS List View */
              <div className="rounded-xl border bg-card overflow-hidden divide-y divide-border/60">
                {filteredInventory.map((item) => {
                  const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
                  const inCart = cart[item.id];
                  const isOutOfStock = item.quantity <= 0;
                  const isLowStock = item.quantity > 0 && item.quantity <= 5;

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "p-3 flex items-center justify-between gap-3 hover:bg-muted/40 transition-colors",
                        inCart && "bg-primary/[0.02]"
                      )}
                    >
                      {/* Left: Thumbnail & Name & Category */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-lg bg-muted flex-shrink-0 flex items-center justify-center overflow-hidden border">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm truncate">{item.name}</h4>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span>{cat?.name || "General"}</span>
                            <span>•</span>
                            {item.quantity < 0 ? (
                              <span className="text-rose-600 font-bold">Deficit: {item.quantity}</span>
                            ) : isOutOfStock ? (
                              <span className="text-destructive font-medium">Out of Stock</span>
                            ) : isLowStock ? (
                              <span className="text-amber-600 font-medium">{item.quantity} left</span>
                            ) : (
                              <span className="text-emerald-600 font-medium">{item.quantity} available</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Price & Stepper */}
                      <div className="flex items-center gap-4">
                        {!effectiveHidePrice && (
                          (() => {
                            const itCurr = item.currency || effectiveCurrency;
                            const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                            const itSym = getCurrencySymbol(itCurr);
                            const isItForeign = itCurr.toUpperCase() !== effectiveCurrency.toUpperCase();
                            const itConv = convertToBaseCurrency(item.price || 0, itCurr, effectiveCurrency, exchangeRates, itRate);
                            return (
                              <div className="text-right">
                                <div className="font-bold text-sm">
                                  {itSym}
                                  {Number(item.price || 0).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                  })}
                                </div>
                                {isItForeign && itConv.isConverted && (
                                  <div className="text-[10px] text-muted-foreground font-normal">
                                    ≈ {baseSym} {itConv.baseAmount.toFixed(2)}
                                  </div>
                                )}
                                <span className="text-[10px] text-muted-foreground">unit price</span>
                              </div>
                            );
                          })()
                        )}

                        {inCart ? (
                          <div className="flex items-center border rounded-lg bg-background p-0.5 shadow-xs">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleDecrementItem(item.id)}
                              className="h-7 w-7 rounded-md"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="font-semibold text-xs px-2 min-w-[28px] text-center">
                              {inCart.quantity}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleAddItem(item)}
                              className="h-7 w-7 rounded-md"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddItem(item)}
                            className="h-8 text-xs font-medium"
                          >
                            <Plus className="w-3.5 h-3.5 mr-1" /> {isRestock ? "Restock" : "Add"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Shopping Cart / Item Picks Tray */}
          <div className="w-full md:w-80 lg:w-96 border-t md:border-t-0 md:border-l bg-card flex flex-col justify-between flex-shrink-0 shadow-sm">
            {/* Cart Header */}
            <div className="p-4 border-b flex items-center justify-between bg-muted/20">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-primary" />
                <h3 className="font-bold text-sm">Selected Picks</h3>
                <Badge variant="secondary" className="text-xs px-2 py-0.5">
                  {cartList.length} items
                </Badge>
              </div>

              {cartList.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCart}
                  className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[300px] md:max-h-none">
              {cartList.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center p-4">
                  <div className="w-12 h-12 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground mb-2">
                    <ShoppingCart className="w-5 h-5 opacity-40" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">Your picks cart is empty</p>
                  <p className="text-[11px] text-muted-foreground max-w-[200px] mt-1">
                    Click items in the catalog to add them to your requisition or order.
                  </p>
                </div>
              ) : (
                cartList.map((item) => {
                  const lineTotal = item.quantity * item.price;
                  const exceedsStock = !isRestock && item.maxAvailableQuantity > 0 && item.quantity > item.maxAvailableQuantity;

                  return (
                    <div
                      key={item.inventoryItemId}
                      className="p-2.5 rounded-lg border bg-background/80 hover:bg-background transition-colors flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h5 className="font-medium text-xs leading-tight text-foreground truncate">
                            {item.name}
                          </h5>
                          {!effectiveHidePrice ? (
                            (() => {
                              const itCurr = item.currency || effectiveCurrency;
                              const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                              const itSym = getCurrencySymbol(itCurr);
                              const isItForeign = itCurr.toUpperCase() !== effectiveCurrency.toUpperCase();
                              const itConv = convertToBaseCurrency(item.price || 0, itCurr, effectiveCurrency, exchangeRates, itRate);
                              return (
                                <span className="text-[10px] text-muted-foreground">
                                  {itSym}
                                  {Number(item.price).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                  })}{" "}
                                  each
                                  {isItForeign && itConv.isConverted && (
                                    <span className="ml-1 text-[9px]">
                                      (≈ {baseSym}{itConv.baseAmount.toFixed(2)})
                                    </span>
                                  )}
                                </span>
                              );
                            })()
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              {item.categoryName || "Stock Item"}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.inventoryItemId)}
                          className="text-muted-foreground hover:text-destructive p-1 rounded-sm transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Stock warning if applicable */}
                      {exceedsStock && (
                        <div className="flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                          <span>Exceeds stock ({item.maxAvailableQuantity} available)</span>
                        </div>
                      )}
                      {!isRestock && item.maxAvailableQuantity <= 0 && (
                        <div className="flex items-center gap-1 text-[10px] text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded font-medium">
                          <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                          <span>Issuing on deficit ({item.maxAvailableQuantity} in warehouse)</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 border-t border-dashed">
                        {/* Stepper */}
                        <div className="flex items-center border rounded-md bg-muted/20 p-0.5">
                          <button
                            type="button"
                            onClick={() => handleDecrementItem(item.inventoryItemId)}
                            className="w-6 h-6 flex items-center justify-center rounded hover:bg-background text-foreground"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              handleSetQuantity(
                                item.inventoryItemId,
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-10 text-center text-xs font-bold bg-transparent border-none focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleIncrementItem(item.inventoryItemId)}
                            className="w-6 h-6 flex items-center justify-center rounded hover:bg-background text-foreground"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Line total */}
                        {!effectiveHidePrice ? (
                          (() => {
                            const itCurr = item.currency || effectiveCurrency;
                            const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                            const itSym = getCurrencySymbol(itCurr);
                            const isItForeign = itCurr.toUpperCase() !== effectiveCurrency.toUpperCase();
                            const lineConv = convertToBaseCurrency(lineTotal, itCurr, effectiveCurrency, exchangeRates, itRate);
                            return (
                              <div className="text-right">
                                <div className="font-bold text-xs">
                                  {itSym}
                                  {Number(lineTotal).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                  })}
                                </div>
                                {isItForeign && lineConv.isConverted && (
                                  <div className="text-[9px] text-muted-foreground font-normal">
                                    ≈ {baseSym} {lineConv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <div className="text-right font-semibold text-xs text-muted-foreground">
                            {item.quantity} {item.quantity === 1 ? "unit" : "units"}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Cart Footer / Summary & Actions */}
            <div className="p-4 border-t bg-muted/20 space-y-3">
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Total Units:</span>
                  <span className="font-semibold text-foreground">{totalCartUnits} units</span>
                </div>
                {!effectiveHidePrice ? (
                  <div className="flex items-center justify-between text-base font-bold pt-1 border-t">
                    <span>Grand Total:</span>
                    <div className="text-right">
                      <span className="text-primary font-black">
                        {allCartSameCurrency ? getCurrencySymbol(commonCartCurrency) : baseSym}
                        {Number(allCartSameCurrency ? totalCartAmount : totalCartBaseAmount).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      {allCartSameCurrency && isCartForeign && (
                        <div className="text-[10px] text-muted-foreground font-normal">
                          ≈ {baseSym} {Number(totalCartBaseAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs font-semibold pt-1 border-t text-muted-foreground">
                    <span>Selection Mode:</span>
                    <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[10px]">
                      {isRestock ? "Restock Catalog" : "Inventory Selection"}
                    </Badge>
                  </div>
                )}
                {isRestock && (
                  <div className="flex items-center justify-between text-xs font-semibold pt-1 border-t text-muted-foreground">
                    <span>Requisition Mode:</span>
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 text-[10px]">
                      Restocking (Adds to Stock)
                    </Badge>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  className="flex-1 h-9 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={cartList.length === 0}
                  onClick={handleConfirmPicks}
                  className="flex-1 h-9 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  {isRestock ? `Confirm Restock (${cartList.length})` : `Confirm (${cartList.length})`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <AddMultipleInventoryItemsDialog
      isOpen={isAddStockItemsOpen}
      onClose={() => setIsAddStockItemsOpen(false)}
      defaultCategoryId={selectedCategoryId !== "ALL" ? selectedCategoryId : undefined}
      onItemsAdded={handleItemsAdded}
    />
  </>
  );
}
