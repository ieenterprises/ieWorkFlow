"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Customer, Supplier } from "@/lib/types";
import { PlusCircle, Landmark } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getCustomerColumns, getSupplierColumns } from "./columns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { writeBatch, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const EMPTY_CUSTOMER: Partial<Customer> = {
  name: "",
  email: "",
  phone: "",
  address: "",
  contactPerson: "",
  companyCode: "",
  defaultBankAccountId: "",
  defaultBankAccountIds: [],
};
const EMPTY_SUPPLIER: Partial<Supplier> = { name: "", email: "", phone: "", address: "", contactPerson: "", vendorCode: "" };

export default function ClientBasePage() {
  const { 
    customers, 
    addCustomer, 
    updateCustomer, 
    deleteCustomer, 
    suppliers, 
    addSupplier, 
    updateSupplier, 
    deleteSupplier, 
    businessProfile, 
    loggedInUser 
  } = useSettings();

  const [isCustomerDialogOpen, setIsCustomerDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Partial<Customer> | null>(null);

  const [isSupplierDialogOpen, setIsSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Partial<Supplier> | null>(null);

  const { toast } = useToast();

  // Customer Handlers
  const handleOpenCustomerDialog = (customer: Partial<Customer> | null) => {
    if (!customer) {
      setEditingCustomer({ ...EMPTY_CUSTOMER, defaultBankAccountIds: [] });
    } else {
      let ids: string[] = [];
      if (Array.isArray(customer.defaultBankAccountIds) && customer.defaultBankAccountIds.length > 0) {
        ids = customer.defaultBankAccountIds;
      } else if (customer.defaultBankAccountId) {
        ids = [customer.defaultBankAccountId];
      }
      setEditingCustomer({
        ...customer,
        defaultBankAccountIds: ids,
        defaultBankAccountId: ids[0] || null,
      });
    }
    setIsCustomerDialogOpen(true);
  };
  
  const handleSaveCustomer = async () => {
    if (!editingCustomer || !loggedInUser?.businessId || !editingCustomer.name) {
        toast({ title: "Name is required", variant: "destructive" });
        return;
    }

    const bankIds = (editingCustomer.defaultBankAccountIds && editingCustomer.defaultBankAccountIds.length > 0)
      ? editingCustomer.defaultBankAccountIds
      : (editingCustomer.defaultBankAccountId ? [editingCustomer.defaultBankAccountId] : []);

    const customerData = { 
        name: editingCustomer.name, 
        email: editingCustomer.email || null, 
        phone: editingCustomer.phone || null,
        address: editingCustomer.address || null,
        contactPerson: editingCustomer.contactPerson || null,
        companyCode: editingCustomer.companyCode ? editingCustomer.companyCode.trim().toUpperCase() : null,
        defaultBankAccountId: bankIds[0] || null,
        defaultBankAccountIds: bankIds.length > 0 ? bankIds : null,
    };

    try {
      if (editingCustomer.id) {
        await updateCustomer(editingCustomer.id, customerData);
        toast({ title: "Customer Updated" });
      } else {
        await addCustomer(customerData);
        toast({ title: "Customer Created" });
      }
      setIsCustomerDialogOpen(false);
      setEditingCustomer(null);
    } catch(error: any) {
          console.error("Application error:", error);
      toast({ title: "Error saving customer", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    try {
      await deleteCustomer(id);
      toast({ title: "Customer Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error deleting customer", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDeleteCustomers = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "customers", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} customer(s) deleted`, variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error deleting customers", description: error.message, variant: "destructive" });
    }
  };
  
  // Supplier Handlers
  const handleOpenSupplierDialog = (supplier: Partial<Supplier> | null) => {
    setEditingSupplier(supplier ? { ...supplier } : { ...EMPTY_SUPPLIER });
    setIsSupplierDialogOpen(true);
  };

  const handleSaveSupplier = async () => {
    if (!editingSupplier || !loggedInUser?.businessId || !editingSupplier.name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }

    const supplierData = { 
        name: editingSupplier.name, 
        email: editingSupplier.email, 
        phone: editingSupplier.phone,
        address: editingSupplier.address,
        contactPerson: editingSupplier.contactPerson?.trim() || null,
        vendorCode: editingSupplier.vendorCode?.trim() || null,
    };

    try {
      if (editingSupplier.id) {
        await updateSupplier(editingSupplier.id, supplierData);
        toast({ title: "Supplier Updated" });
      } else {
        await addSupplier(supplierData);
        toast({ title: "Supplier Created" });
      }
      setIsSupplierDialogOpen(false);
      setEditingSupplier(null);
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error saving supplier", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    try {
      await deleteSupplier(id);
      toast({ title: "Supplier Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error deleting supplier", description: error.message, variant: "destructive" });
    }
  };
  
  const handleBulkDeleteSuppliers = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "suppliers", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} supplier(s) deleted`, variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error deleting suppliers", description: error.message, variant: "destructive" });
    }
  };


  const customerColumns = useMemo(
    () => getCustomerColumns(handleOpenCustomerDialog, handleDeleteCustomer, businessProfile?.bankAccounts || []),
    [handleOpenCustomerDialog, handleDeleteCustomer, businessProfile?.bankAccounts]
  );
  const supplierColumns = useMemo(() => getSupplierColumns(handleOpenSupplierDialog, handleDeleteSupplier), []);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  return (
    <div className="space-y-8">
      <PageHeader title="Client Base" description="Manage your customers and suppliers." />
      
      <Tabs defaultValue="customers">
        <TabsList className="mb-4 grid w-full grid-cols-2">
            <TabsTrigger value="customers">Customers</TabsTrigger>
            <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
        </TabsList>
        <TabsContent value="customers">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle>Customers</CardTitle>
                  <CardDescription>A list of all your customers.</CardDescription>
                </div>
                <Button onClick={() => handleOpenCustomerDialog(null)} size="sm" title="Add Customer">
                  <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
                  <span className="hidden lg:inline">Add Customer</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <DataTable columns={customerColumns} data={customers}>
                <DataTableToolbar onDelete={canBulkDelete ? handleBulkDeleteCustomers : undefined} />
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="suppliers">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle>Suppliers</CardTitle>
                  <CardDescription>A list of all your vendors and suppliers.</CardDescription>
                </div>
                <Button onClick={() => handleOpenSupplierDialog(null)} size="sm" title="Add Supplier">
                  <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
                  <span className="hidden lg:inline">Add Supplier</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <DataTable columns={supplierColumns} data={suppliers}>
                <DataTableToolbar onDelete={canBulkDelete ? handleBulkDeleteSuppliers : undefined} />
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Customer Dialog */}
      <Dialog open={isCustomerDialogOpen} onOpenChange={setIsCustomerDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingCustomer?.id ? "Edit Customer" : "Add New Customer"}</DialogTitle>
            <DialogDescription>
              Manage client details, contact person, custom short code, and default billing bank account.
            </DialogDescription>
          </DialogHeader>
          {editingCustomer && (
            <div className="space-y-4 py-3">
              <div className="space-y-2">
                <Label htmlFor="customer-name">Company / Client Name <span className="text-destructive">*</span></Label>
                <Input
                  id="customer-name"
                  placeholder="e.g. MELVON NIGERIA LIMITED"
                  value={editingCustomer.name || ""}
                  onChange={(e) => setEditingCustomer(p => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="customer-code" className="text-xs">Company Code (Short Name)</Label>
                  </div>
                  <Input
                    id="customer-code"
                    placeholder="e.g. MEL, STG, MIL"
                    value={editingCustomer.companyCode || ""}
                    onChange={(e) => setEditingCustomer(p => ({ ...p, companyCode: e.target.value.toUpperCase() }))}
                    className="font-mono uppercase text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">Used in Quote & Invoice numbers (replaces -CUST-)</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="customer-contact" className="text-xs">Contact Person</Label>
                  <Input
                    id="customer-contact"
                    placeholder="e.g. Engr. David Okon"
                    value={editingCustomer.contactPerson || ""}
                    onChange={(e) => setEditingCustomer(p => ({ ...p, contactPerson: e.target.value }))}
                    className="text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">Primary representative or focal person</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="customer-email" className="text-xs">Email</Label>
                  <Input
                    id="customer-email"
                    type="email"
                    placeholder="contact@company.com"
                    value={editingCustomer.email || ""}
                    onChange={(e) => setEditingCustomer(p => ({ ...p, email: e.target.value }))}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="customer-phone" className="text-xs">Phone</Label>
                  <Input
                    id="customer-phone"
                    placeholder="+234..."
                    value={editingCustomer.phone || ""}
                    onChange={(e) => setEditingCustomer(p => ({ ...p, phone: e.target.value }))}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium">Default Bank Account(s) for Invoices</Label>
                  {(businessProfile?.bankAccounts || []).length > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="text-[11px] text-primary hover:underline font-medium"
                        onClick={() => {
                          const allIds = (businessProfile?.bankAccounts || []).map((b) => b.id);
                          setEditingCustomer((p) => ({
                            ...p,
                            defaultBankAccountIds: allIds,
                            defaultBankAccountId: allIds[0] || null,
                          }));
                        }}
                      >
                        Select All
                      </button>
                      <span className="text-muted-foreground text-xs">•</span>
                      <button
                        type="button"
                        className="text-[11px] text-muted-foreground hover:underline"
                        onClick={() => {
                          setEditingCustomer((p) => ({
                            ...p,
                            defaultBankAccountIds: [],
                            defaultBankAccountId: null,
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-md border p-2 space-y-1.5 max-h-48 overflow-y-auto bg-muted/20">
                  {(!businessProfile?.bankAccounts || businessProfile.bankAccounts.length === 0) ? (
                    <p className="text-xs text-muted-foreground p-2 text-center">
                      No company bank accounts configured. You can add them in Settings.
                    </p>
                  ) : (
                    businessProfile.bankAccounts.map((b) => {
                      const selectedIds = editingCustomer.defaultBankAccountIds || (editingCustomer.defaultBankAccountId ? [editingCustomer.defaultBankAccountId] : []);
                      const isChecked = selectedIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className={`flex items-start gap-2.5 p-2 rounded-sm border cursor-pointer transition-colors text-xs ${
                            isChecked
                              ? "bg-primary/5 border-primary/40 font-medium"
                              : "hover:bg-muted/50 border-transparent bg-background"
                          }`}
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={(checked) => {
                              const current = new Set(editingCustomer.defaultBankAccountIds || (editingCustomer.defaultBankAccountId ? [editingCustomer.defaultBankAccountId] : []));
                              if (checked) {
                                current.add(b.id);
                              } else {
                                current.delete(b.id);
                              }
                              const updated = Array.from(current);
                              setEditingCustomer((p) => ({
                                ...p,
                                defaultBankAccountIds: updated,
                                defaultBankAccountId: updated[0] || null,
                              }));
                            }}
                            className="mt-0.5"
                          />
                          <div className="flex-1 leading-snug">
                            <div className="flex items-center gap-1.5">
                              <Landmark className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              <span className="font-semibold text-foreground">{b.bankName}</span>
                              <span className="text-muted-foreground font-mono text-[11px]">({b.accountNumber})</span>
                            </div>
                            {b.accountName && (
                              <p className="text-[10px] text-muted-foreground mt-0.5">{b.accountName}</p>
                            )}
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Select one, two, or more accounts. They will be automatically checked by default when generating or printing invoices for this customer.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="customer-address" className="text-xs">Address</Label>
                <Textarea
                  id="customer-address"
                  placeholder="Physical or mailing address..."
                  value={editingCustomer.address || ""}
                  onChange={(e) => setEditingCustomer(p => ({ ...p, address: e.target.value }))}
                  className="text-xs min-h-[60px]"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCustomerDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveCustomer}>Save Customer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Supplier Dialog */}
      <Dialog open={isSupplierDialogOpen} onOpenChange={setIsSupplierDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSupplier?.id ? "Edit Supplier" : "Add New Supplier"}</DialogTitle>
          </DialogHeader>
          {editingSupplier && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                  <Label htmlFor="supplier-name">Name</Label>
                  <Input id="supplier-name" value={editingSupplier.name || ""} onChange={(e) => setEditingSupplier(p => ({...p, name: e.target.value}))} required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                    <Label htmlFor="supplier-contact-person">Contact Person</Label>
                    <Input id="supplier-contact-person" placeholder="e.g. John Doe" value={editingSupplier.contactPerson || ""} onChange={(e) => setEditingSupplier(p => ({...p, contactPerson: e.target.value}))} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="supplier-vendor-code">Vendor No. / ID</Label>
                    <Input id="supplier-vendor-code" placeholder="e.g. VND-00142" value={editingSupplier.vendorCode || ""} onChange={(e) => setEditingSupplier(p => ({...p, vendorCode: e.target.value}))} />
                </div>
              </div>
              <div className="space-y-2">
                  <Label htmlFor="supplier-email">Email</Label>
                  <Input id="supplier-email" type="email" value={editingSupplier.email || ""} onChange={(e) => setEditingSupplier(p => ({...p, email: e.target.value}))} />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="supplier-phone">Phone</Label>
                  <Input id="supplier-phone" value={editingSupplier.phone || ""} onChange={(e) => setEditingSupplier(p => ({...p, phone: e.target.value}))} />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="supplier-address">Address</Label>
                  <Textarea id="supplier-address" value={editingSupplier.address || ""} onChange={(e) => setEditingSupplier(p => ({...p, address: e.target.value}))} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSupplierDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveSupplier}>Save Supplier</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
