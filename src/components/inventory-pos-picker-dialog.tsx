"use client";

import { useState, useMemo, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Search,
  LayoutGrid,
  List,
  Plus,
  Minus,
  Trash2,
  Check,
  ShoppingCart,
  Store,
  Package,
  AlertCircle,
  X,
  Layers,
  ArrowRight,
  Filter,
} from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { InventoryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";

export interface PosPickedItem {
  id: string; // unique item id in cart
  inventoryItemId: string;
  name: string;
  price: number;
  quantity: number;
  categoryName?: string;
  availableStock: number;
  imageUrl?: string | null;
  currency?: string;
  exchangeRate?: number;
}

interface InventoryPosPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (selectedItems: PosPickedItem[]) => void;
  title?: string;
  description?: string;
  mode?: "requisition" | "issuance" | "job_order" | "general";
  initialSelectedItems?: {
    inventoryItemId?: string | null;
    name?: string;
    quantity?: number;
    price?: number;
  }[];
}

export function InventoryPosPickerDialog({
  open,
  onOpenChange,
  onConfirm,
  title = "Point of Sale - Stock & Inventory Picker",
  description = "Browse catalog in grid or list view, select items, adjust quantities in your cart, and confirm your selection.",
  mode = "requisition",
  initialSelectedItems = [],
}: InventoryPosPickerDialogProps) {
  const { inventory, inventoryCategories, currency, exchangeRates } = useSettings();
  const baseSym = getCurrencySymbol(currency);

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "IN_STOCK" | "OUT_OF_STOCK">("ALL");

  // Cart state: map of inventoryItemId -> PosPickedItem
  const [cart, setCart] = useState<{ [key: string]: PosPickedItem }>({});
  const [mobileShowCart, setMobileShowCart] = useState(false);

  // Initialize cart when opened
  useEffect(() => {
    if (open) {
      const initialCart: { [key: string]: PosPickedItem } = {};
      if (initialSelectedItems && initialSelectedItems.length > 0) {
        initialSelectedItems.forEach((init) => {
          if (init.inventoryItemId) {
            const matched = inventory.find((inv) => inv.id === init.inventoryItemId);
            if (matched) {
              const cat = inventoryCategories.find((c) => c.id === matched.inventoryCategoryId);
              const mCurr = matched.currency || currency;
              const mRate = matched.exchangeRate || (exchangeRates && mCurr ? exchangeRates[mCurr] : 1) || 1;
              initialCart[matched.id] = {
                id: `picked-${matched.id}`,
                inventoryItemId: matched.id,
                name: matched.name,
                price: typeof init.price === "number" ? init.price : matched.price,
                quantity: init.quantity || 1,
                categoryName: cat?.name || "General",
                availableStock: matched.quantity,
                imageUrl: matched.imageUrl,
                currency: mCurr,
                exchangeRate: mRate,
              };
            }
          }
        });
      }
      setCart(initialCart);
      setSearchQuery("");
      setSelectedCategoryId("ALL");
      setStockFilter("ALL");
      setMobileShowCart(false);
    }
  }, [open, initialSelectedItems, inventory, inventoryCategories]);

  // Filtered catalog items
  const filteredItems = useMemo(() => {
    return inventory.filter((item) => {
      // Category filter
      if (selectedCategoryId !== "ALL" && item.inventoryCategoryId !== selectedCategoryId) {
        return false;
      }
      // Stock filter
      if (stockFilter === "IN_STOCK" && item.quantity <= 0) {
        return false;
      }
      if (stockFilter === "OUT_OF_STOCK" && item.quantity > 0) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
        const nameMatch = item.name.toLowerCase().includes(q);
        const catMatch = cat?.name.toLowerCase().includes(q);
        const typeMatch = item.type?.toLowerCase().includes(q);
        if (!nameMatch && !catMatch && !typeMatch) {
          return false;
        }
      }
      return true;
    });
  }, [inventory, inventoryCategories, selectedCategoryId, stockFilter, searchQuery]);

  // Cart operations
  const handleAddToCart = (item: InventoryItem) => {
    const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
    setCart((prev) => {
      const existing = prev[item.id];
      if (existing) {
        return {
          ...prev,
          [item.id]: {
            ...existing,
            quantity: existing.quantity + 1,
          },
        };
      }
      const itCurr = item.currency || currency;
      const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
      return {
        ...prev,
        [item.id]: {
          id: `picked-${item.id}-${Date.now()}`,
          inventoryItemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
          categoryName: cat?.name || "General",
          availableStock: item.quantity,
          imageUrl: item.imageUrl,
          currency: itCurr,
          exchangeRate: itRate,
        },
      };
    });
  };

  const handleDecrement = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const next = { ...prev };
        delete next[itemId];
        return next;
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

  const handleSetQuantity = (itemId: string, qty: number) => {
    if (qty <= 0) {
      handleRemoveItem(itemId);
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

  const handleRemoveItem = (itemId: string) => {
    setCart((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleClearCart = () => {
    setCart({});
  };

  const cartItemsList = useMemo(() => Object.values(cart), [cart]);
  const totalUniqueItems = cartItemsList.length;
  const totalQuantity = cartItemsList.reduce((acc, curr) => acc + curr.quantity, 0);
  const totalAmount = cartItemsList.reduce((acc, curr) => acc + curr.price * curr.quantity, 0);

  const totalBaseAmount = useMemo(() => {
    return cartItemsList.reduce((acc, curr) => {
      const itCurr = curr.currency || currency;
      const itRate = curr.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
      const conv = convertToBaseCurrency(curr.price * curr.quantity, itCurr, currency, exchangeRates, itRate);
      return acc + conv.baseAmount;
    }, 0);
  }, [cartItemsList, currency, exchangeRates]);

  const allSameCurrency = useMemo(() => {
    if (cartItemsList.length === 0) return true;
    const firstCurr = cartItemsList[0].currency || currency;
    return cartItemsList.every((it) => (it.currency || currency) === firstCurr);
  }, [cartItemsList, currency]);

  const commonCartCurrency = cartItemsList[0]?.currency || currency;
  const isCartForeign = commonCartCurrency.toUpperCase() !== currency.toUpperCase();

  const handleConfirmSelection = () => {
    onConfirm(cartItemsList);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden bg-background">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                {title}
                <Badge variant="secondary" className="font-normal text-xs">
                  POS Mode
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground line-clamp-1">
                {description}
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* View Mode Switcher */}
            <div className="flex items-center rounded-lg border bg-background p-1 shadow-xs">
              <Button
                type="button"
                variant={viewMode === "grid" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => setViewMode("grid")}
                title="Grid View (POS Tiles)"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </Button>
              <Button
                type="button"
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => setViewMode("list")}
                title="List View (Compact Rows)"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">List</span>
              </Button>
            </div>

            {/* Mobile Cart Toggle Button */}
            <Button
              type="button"
              variant={mobileShowCart ? "default" : "outline"}
              size="sm"
              className="lg:hidden h-8 text-xs relative"
              onClick={() => setMobileShowCart(!mobileShowCart)}
            >
              <ShoppingCart className="h-4 w-4 mr-1.5" />
              <span>Picks</span>
              {totalUniqueItems > 0 && (
                <span className="ml-1.5 px-1.5 py-0.2 bg-primary text-primary-foreground rounded-full text-[10px] font-bold">
                  {totalUniqueItems}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Main Content Area: Left Catalog & Right Cart */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Inventory Catalog (65% width) */}
          <div
            className={cn(
              "flex-1 flex flex-col h-full overflow-hidden border-r bg-muted/10",
              mobileShowCart ? "hidden lg:flex" : "flex"
            )}
          >
            {/* Search & Category Filter Toolbar */}
            <div className="p-4 border-b bg-background space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                {/* Search Input */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by item name, SKU, or category..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 pr-8 h-9 text-sm"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Stock Level Filter */}
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant={stockFilter === "ALL" ? "secondary" : "ghost"}
                    size="sm"
                    className="h-9 text-xs px-2.5"
                    onClick={() => setStockFilter("ALL")}
                  >
                    All Stock
                  </Button>
                  <Button
                    type="button"
                    variant={stockFilter === "IN_STOCK" ? "secondary" : "ghost"}
                    size="sm"
                    className="h-9 text-xs px-2.5 text-emerald-700 dark:text-emerald-400"
                    onClick={() => setStockFilter("IN_STOCK")}
                  >
                    In Stock
                  </Button>
                  <Button
                    type="button"
                    variant={stockFilter === "OUT_OF_STOCK" ? "secondary" : "ghost"}
                    size="sm"
                    className="h-9 text-xs px-2.5 text-amber-700 dark:text-amber-400"
                    onClick={() => setStockFilter("OUT_OF_STOCK")}
                  >
                    Out of Stock
                  </Button>
                </div>
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                <Button
                  type="button"
                  size="sm"
                  variant={selectedCategoryId === "ALL" ? "default" : "outline"}
                  className="h-7 text-xs rounded-full px-3 shrink-0"
                  onClick={() => setSelectedCategoryId("ALL")}
                >
                  All Categories ({inventory.length})
                </Button>
                {inventoryCategories.map((cat) => {
                  const count = inventory.filter((i) => i.inventoryCategoryId === cat.id).length;
                  const isSelected = selectedCategoryId === cat.id;
                  return (
                    <Button
                      key={cat.id}
                      type="button"
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      className="h-7 text-xs rounded-full px-3 shrink-0"
                      onClick={() => setSelectedCategoryId(cat.id)}
                    >
                      {cat.name} ({count})
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Catalog Items Display */}
            <ScrollArea className="flex-1 p-4">
              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground space-y-2">
                  <Package className="h-12 w-12 text-muted-foreground/50 mb-1" />
                  <p className="text-base font-medium text-foreground">No inventory items found</p>
                  <p className="text-xs max-w-sm">
                    {searchQuery
                      ? `No items matching "${searchQuery}" in this category.`
                      : "No inventory items have been created under this filter yet."}
                  </p>
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 text-xs"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategoryId("ALL");
                        setStockFilter("ALL");
                      }}
                    >
                      Reset Search & Filters
                    </Button>
                  )}
                </div>
              ) : viewMode === "grid" ? (
                /* GRID VIEW (POS TILES) */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredItems.map((item) => {
                    const inCartItem = cart[item.id];
                    const inCartQty = inCartItem ? inCartItem.quantity : 0;
                    const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);
                    const isOutOfStock = item.quantity <= 0;

                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "group relative flex flex-col justify-between p-3.5 rounded-xl border bg-card text-card-foreground shadow-xs transition-all duration-200 hover:shadow-md",
                          inCartQty > 0
                            ? "border-primary/80 ring-2 ring-primary/20 bg-primary/[0.02]"
                            : "border-border hover:border-primary/40",
                          isOutOfStock && mode === "issuance" && "opacity-60 bg-muted/40"
                        )}
                      >
                        <div>
                          {/* Top Tag & Stock Status */}
                          <div className="flex items-center justify-between gap-1 mb-2.5">
                            <span className="text-[11px] font-medium text-muted-foreground truncate max-w-[120px] bg-muted/60 px-2 py-0.5 rounded-md">
                              {cat?.name || "General"}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-medium border-0 px-2 py-0.5",
                                item.quantity > 5
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : item.quantity > 0
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              )}
                            >
                              {item.quantity > 0 ? `${item.quantity} in stock` : "Out of stock"}
                            </Badge>
                          </div>

                          {/* Item Thumbnail & Name */}
                          <div className="flex items-start gap-3 mb-3">
                            <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center shrink-0 border overflow-hidden">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="font-bold text-xs text-muted-foreground flex flex-col items-center">
                                  <Package className="h-5 w-5 text-muted-foreground/70" />
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="text-sm font-semibold text-foreground leading-snug line-clamp-2">
                                {item.name}
                              </h4>
                              {(() => {
                                const itCurr = item.currency || currency;
                                const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                                const itSym = getCurrencySymbol(itCurr);
                                const isItForeign = itCurr.toUpperCase() !== currency.toUpperCase();
                                const itConv = convertToBaseCurrency(item.price, itCurr, currency, exchangeRates, itRate);
                                return (
                                  <div className="mt-1">
                                    <p className="text-sm font-bold text-primary">
                                      {itSym}
                                      {item.price.toLocaleString(undefined, {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                    </p>
                                    {isItForeign && itConv.isConverted && (
                                      <p className="text-[10px] text-muted-foreground font-normal">
                                        ≈ {baseSym} {itConv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        {/* Action Control: Add or In-Card Stepper */}
                        <div className="pt-2 border-t mt-2">
                          {inCartQty > 0 ? (
                            <div className="flex items-center justify-between bg-primary/10 rounded-lg p-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-md hover:bg-primary/20 text-primary"
                                onClick={() => handleDecrement(item.id)}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <div className="flex items-center gap-1 px-2">
                                <span className="text-xs font-bold text-primary">
                                  {inCartQty} in cart
                                </span>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-md hover:bg-primary/20 text-primary"
                                onClick={() => handleAddToCart(item)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full h-8 text-xs font-medium justify-center hover:bg-primary hover:text-primary-foreground transition-colors group-hover:border-primary/50"
                              onClick={() => handleAddToCart(item)}
                            >
                              <Plus className="h-3.5 w-3.5 mr-1.5" />
                              Add to Picks
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* LIST VIEW (COMPACT ROWS) */
                <div className="space-y-2">
                  {filteredItems.map((item) => {
                    const inCartItem = cart[item.id];
                    const inCartQty = inCartItem ? inCartItem.quantity : 0;
                    const cat = inventoryCategories.find((c) => c.id === item.inventoryCategoryId);

                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "flex items-center justify-between p-3 rounded-lg border bg-card transition-all hover:border-primary/40",
                          inCartQty > 0 && "border-primary/80 ring-1 ring-primary/30 bg-primary/[0.02]"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0 border overflow-hidden">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 pr-3">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold truncate text-foreground">
                                {item.name}
                              </h4>
                              <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 bg-muted rounded">
                                {cat?.name || "General"}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs mt-0.5">
                              {(() => {
                                const itCurr = item.currency || currency;
                                const itRate = item.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                                const itSym = getCurrencySymbol(itCurr);
                                const isItForeign = itCurr.toUpperCase() !== currency.toUpperCase();
                                const itConv = convertToBaseCurrency(item.price, itCurr, currency, exchangeRates, itRate);
                                return (
                                  <div className="flex flex-col">
                                    <span className="font-semibold text-primary">
                                      {itSym}
                                      {item.price.toFixed(2)}
                                    </span>
                                    {isItForeign && itConv.isConverted && (
                                      <span className="text-[10px] text-muted-foreground font-normal">
                                        ≈ {baseSym} {itConv.baseAmount.toFixed(2)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                              <span className="text-muted-foreground">•</span>
                              <span
                                className={cn(
                                  "font-medium",
                                  item.quantity > 5
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : item.quantity > 0
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-rose-600 dark:text-rose-400"
                                )}
                              >
                                {item.quantity} in stock
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Action Stepper or Add button */}
                        <div className="shrink-0 flex items-center gap-2">
                          {inCartQty > 0 ? (
                            <div className="flex items-center border rounded-lg p-0.5 bg-muted/40">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded"
                                onClick={() => handleDecrement(item.id)}
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <span className="w-8 text-center text-xs font-bold">{inCartQty}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded"
                                onClick={() => handleAddToCart(item)}
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 px-3 text-xs"
                              onClick={() => handleAddToCart(item)}
                            >
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              Add
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Right Column: Shopping Cart / Item Picks Tray (35% width) */}
          <div
            className={cn(
              "w-full lg:w-[380px] xl:w-[420px] flex flex-col h-full bg-card shrink-0",
              mobileShowCart ? "flex" : "hidden lg:flex"
            )}
          >
            {/* Cart Header */}
            <div className="p-4 border-b flex items-center justify-between bg-muted/20">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Item Picks</h3>
                <Badge variant="secondary" className="text-xs">
                  {totalUniqueItems} {totalUniqueItems === 1 ? "item" : "items"}
                </Badge>
              </div>
              {totalUniqueItems > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={handleClearCart}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  Clear All
                </Button>
              )}
            </div>

            {/* Cart Items List */}
            <ScrollArea className="flex-1 p-4">
              {cartItemsList.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground px-4">
                  <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-3">
                    <ShoppingCart className="h-8 w-8 text-muted-foreground/60" />
                  </div>
                  <h4 className="text-sm font-semibold text-foreground">Your picks tray is empty</h4>
                  <p className="text-xs mt-1 text-muted-foreground max-w-[240px]">
                    Click any item in the catalog on the left to add it to your order.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cartItemsList.map((picked) => {
                    const lineTotal = picked.price * picked.quantity;
                    const stockShortage = mode === "issuance" && picked.quantity > picked.availableStock;

                    return (
                      <div
                        key={picked.inventoryItemId}
                        className={cn(
                          "p-3 rounded-lg border bg-background space-y-2 relative group",
                          stockShortage && "border-amber-500 bg-amber-50/20"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <h5 className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                              {picked.name}
                            </h5>
                            {(() => {
                              const itCurr = picked.currency || currency;
                              const itRate = picked.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                              const itSym = getCurrencySymbol(itCurr);
                              const isItForeign = itCurr.toUpperCase() !== currency.toUpperCase();
                              const itConv = convertToBaseCurrency(picked.price, itCurr, currency, exchangeRates, itRate);
                              return (
                                <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                                  <span>
                                    {itSym}
                                    {picked.price.toFixed(2)} / unit
                                    {isItForeign && itConv.isConverted && (
                                      <span className="ml-1 text-[10px]">
                                        (≈ {baseSym}{itConv.baseAmount.toFixed(2)})
                                      </span>
                                    )}
                                  </span>
                                  <span>•</span>
                                  <span>Stock: {picked.availableStock}</span>
                                </div>
                              );
                            })()}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(picked.inventoryItemId)}
                            className="text-muted-foreground hover:text-destructive p-1 transition-colors"
                            title="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {stockShortage && (
                          <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-100/60 dark:bg-amber-950/40 p-1.5 rounded">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Requested qty exceeds warehouse stock ({picked.availableStock})</span>
                          </div>
                        )}

                        {/* Quantity Stepper & Line Total */}
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center border rounded-md bg-muted/20">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-l"
                              onClick={() => handleDecrement(picked.inventoryItemId)}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              value={picked.quantity}
                              onChange={(e) =>
                                handleSetQuantity(
                                  picked.inventoryItemId,
                                  Math.max(1, parseInt(e.target.value) || 1)
                                )
                              }
                              className="h-7 w-12 text-center text-xs font-semibold p-0 border-0 focus-visible:ring-0"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-r"
                              onClick={() => handleAddToCart({ id: picked.inventoryItemId } as any)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>

                          <div className="text-right">
                            {(() => {
                              const itCurr = picked.currency || currency;
                              const itRate = picked.exchangeRate || (exchangeRates && itCurr ? exchangeRates[itCurr] : 1) || 1;
                              const itSym = getCurrencySymbol(itCurr);
                              const isItForeign = itCurr.toUpperCase() !== currency.toUpperCase();
                              const lineConv = convertToBaseCurrency(lineTotal, itCurr, currency, exchangeRates, itRate);
                              return (
                                <div>
                                  <span className="text-xs font-bold text-foreground">
                                    {itSym}
                                    {lineTotal.toLocaleString(undefined, {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                  </span>
                                  {isItForeign && lineConv.isConverted && (
                                    <div className="text-[10px] text-muted-foreground">
                                      ≈ {baseSym} {lineConv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            {/* Cart Footer Summary & Confirm Button */}
            <div className="p-4 border-t bg-muted/20 space-y-3">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Unique Items</span>
                  <span className="font-semibold text-foreground">{totalUniqueItems}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Total Quantity</span>
                  <span className="font-semibold text-foreground">{totalQuantity} units</span>
                </div>
                <Separator className="my-1" />
                <div className="flex justify-between text-sm font-bold text-foreground">
                  <span>Grand Total</span>
                  <div className="text-right">
                    <span className="text-primary text-base font-bold">
                      {allSameCurrency ? getCurrencySymbol(commonCartCurrency) : baseSym}
                      {(allSameCurrency ? totalAmount : totalBaseAmount).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                    {allSameCurrency && isCartForeign && (
                      <div className="text-[10px] text-muted-foreground font-normal">
                        ≈ {baseSym} {totalBaseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 h-9 text-xs"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flex-2 h-9 text-xs font-semibold gap-1.5 shadow-sm"
                  disabled={totalUniqueItems === 0}
                  onClick={handleConfirmSelection}
                >
                  <Check className="h-4 w-4" />
                  Confirm & Add ({totalQuantity})
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
