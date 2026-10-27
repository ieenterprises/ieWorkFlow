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
import { PlusCircle } from "lucide-react";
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
};
const EMPTY_SUPPLIER: Partial<Supplier> = { name: "", email: "", phone: "", address: "" };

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
    setEditingCustomer(customer ? { ...customer } : { ...EMPTY_CUSTOMER });
    setIsCustomerDialogOpen(true);
  };
  
  const handleSaveCustomer = async () => {
    if (!editingCustomer || !loggedInUser?.businessId || !editingCustomer.name) {
        toast({ title: "Name is required", variant: "destructive" });
        return;
    }

    const customerData = { 
        name: editingCustomer.name, 
        email: editingCustomer.email || null, 
        phone: editingCustomer.phone || null,
        address: editingCustomer.address || null,
        contactPerson: editingCustomer.contactPerson || null,
        companyCode: editingCustomer.companyCode ? editingCustomer.companyCode.trim().toUpperCase() : null,
        defaultBankAccountId: editingCustomer.defaultBankAccountId || null,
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

              <div className="space-y-1.5">
                <Label htmlFor="customer-bank" className="text-xs">Default Bank Account for Invoices</Label>
                <Select
                  value={editingCustomer.defaultBankAccountId || "none"}
                  onValueChange={(val) => setEditingCustomer(p => ({ ...p, defaultBankAccountId: val === "none" ? null : val }))}
                >
                  <SelectTrigger id="customer-bank" className="text-xs">
                    <SelectValue placeholder="Select default bank account (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (Use default)</SelectItem>
                    {(businessProfile?.bankAccounts || []).map(b => (
                      <SelectItem key={b.id} value={b.id} className="text-xs">
                        {b.bankName} - {b.accountNumber} ({b.accountName})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  By default, this bank account will be automatically pre-selected when generating or printing invoices for this customer, unless unchecked.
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
