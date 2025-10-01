
"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MoreHorizontal, PlusCircle, Edit, Trash2, Search, Download } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { InventoryItem } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


const EMPTY_INVENTORY_ITEM: Partial<InventoryItem> = {
  name: "",
  quantity: 0,
  price: 0,
  type: "Raw Material",
};

const InventoryTable = ({ items, currency, onEdit, onDelete }: { items: InventoryItem[], currency: string, onEdit: (item: InventoryItem) => void, onDelete: (id: string) => void }) => (
    <div className="overflow-x-auto">
        <Table>
            <TableHeader>
            <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
            </TableHeader>
            <TableBody>
            {items.length > 0 ? (
                items.map((item) => (
                <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell className="text-right">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                        <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => onEdit(item)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(item.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    </TableCell>
                </TableRow>
                ))
            ) : (
                <TableRow><TableCell colSpan={4} className="h-24 text-center">No inventory items found.</TableCell></TableRow>
            )}
            </TableBody>
        </Table>
    </div>
);


export default function InventoryPage() {
  const { inventory, loggedInUser, currency } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Partial<InventoryItem> | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();

  const filteredItems = useMemo(() => {
    if (!searchTerm) return inventory;
    const lowercasedTerm = searchTerm.toLowerCase();
    return inventory.filter(item =>
      item.name.toLowerCase().includes(lowercasedTerm)
    );
  }, [inventory, searchTerm]);

  const rawMaterials = useMemo(() => filteredItems.filter(item => item.type === 'Raw Material'), [filteredItems]);
  const finishedGoods = useMemo(() => filteredItems.filter(item => item.type === 'Finished Good'), [filteredItems]);


  const handleOpenDialog = (item: Partial<InventoryItem> | null) => {
    setEditingItem(item ? { ...item } : EMPTY_INVENTORY_ITEM);
    setIsDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    if (!open) setEditingItem(null);
    setIsDialogOpen(open);
  };

  const handleSaveItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingItem || !loggedInUser?.businessId) return;

    const formData = new FormData(event.currentTarget);
    const itemData = {
      name: formData.get("name") as string,
      quantity: parseInt(formData.get("quantity") as string, 10),
      price: parseFloat(formData.get("price") as string),
      type: formData.get("type") as 'Raw Material' | 'Finished Good',
      businessId: loggedInUser.businessId,
    };

    try {
      if (editingItem.id) {
        await updateDoc(doc(db, 'inventory', editingItem.id), itemData);
        toast({ title: "Item Updated" });
      } else {
        await addDoc(collection(db, 'inventory'), itemData);
        toast({ title: "Item Created" });
      }
      handleDialogClose(false);
    } catch (error: any) {
      toast({ title: "Error saving item", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      await deleteDoc(doc(db, 'inventory', itemId));
      toast({ title: "Item Deleted", variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting item", description: error.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Inventory" description="Manage your stock of items and materials." />
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle>Inventory Items</CardTitle>
              <CardDescription>All items available in your store.</CardDescription>
            </div>
            <Button onClick={() => handleOpenDialog(null)} size="sm"><PlusCircle className="mr-2 h-4 w-4" />Add Item</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="raw_materials">
            <div className="flex justify-between items-center mb-4">
                <TabsList>
                    <TabsTrigger value="raw_materials">Raw Materials</TabsTrigger>
                    <TabsTrigger value="finished_goods">Finished Goods</TabsTrigger>
                </TabsList>
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search items..."
                        className="pl-9"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>
            <TabsContent value="raw_materials">
                <InventoryTable items={rawMaterials} currency={currency} onEdit={handleOpenDialog} onDelete={handleDeleteItem} />
            </TabsContent>
            <TabsContent value="finished_goods">
                <InventoryTable items={finishedGoods} currency={currency} onEdit={handleOpenDialog} onDelete={handleDeleteItem} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
      <Dialog open={isDialogOpen} onOpenChange={handleDialogClose}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveItem}>
            <DialogHeader>
              <DialogTitle>{editingItem?.id ? 'Edit Item' : 'Add New Item'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="item-name" className="text-right">Name</Label>
                <Input id="item-name" name="name" defaultValue={editingItem?.name || ''} className="col-span-3" required />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="item-price" className="text-right">Price</Label>
                <Input id="item-price" name="price" type="number" step="0.01" defaultValue={editingItem?.price || 0} className="col-span-3" required />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="item-quantity" className="text-right">Quantity</Label>
                <Input id="item-quantity" name="quantity" type="number" defaultValue={editingItem?.quantity || 0} className="col-span-3" required />
              </div>
               <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="item-type" className="text-right">Type</Label>
                 <Select name="type" required defaultValue={editingItem?.type}>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Select a type" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Raw Material">Raw Material</SelectItem>
                        <SelectItem value="Finished Good">Finished Good</SelectItem>
                    </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => handleDialogClose(false)}>Cancel</Button>
              <Button type="submit">Save Item</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

    