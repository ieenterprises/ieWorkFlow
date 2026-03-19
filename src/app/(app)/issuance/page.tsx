
"use client";

import { useMemo, useState, useRef, useCallback } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlusCircle, HandHelping, Check, UserCheck, Search, Loader2, ArrowRight, XCircle, ShoppingCart, Warehouse, ChevronsUpDown, Edit, Trash2, Send, Download, Import, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { doc, runTransaction, collection, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Request, RequestItem, InventoryItem } from "@/lib/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { useRouter, usePathname } from "next/navigation";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

export default function IssuancePage() {
    const { requests, users, jobOrders, inventory, inventoryCategories, loggedInUser, currency, addRequest } = useSettings();
    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [isIssuanceDialogOpen, setIsIssuanceDialogOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    const [authorizerId, setAuthorizerId] = useState<string>('');
    const [issueQuantities, setIssueQuantities] = useState<Record<string, number>>({});
    const [isSaving, setIsSaving] = useState(false);

    const [isNewIssuanceDialogOpen, setIsNewIssuanceDialogOpen] = useState(false);
    const [newIssuanceRecipient, setNewIssuanceRecipient] = useState<string>('');
    const [newIssuanceAuthorizer, setNewIssuanceAuthorizer] = useState<string>('');
    const [newIssuanceJobId, setNewIssuanceJobId] = useState<string>('GENERAL_EXPENSE');
    const [newIssuanceDescription, setNewIssuanceDescription] = useState('');
    const [newIssuanceItems, setNewIssuanceItems] = useState<RequestItem[]>([]);
    const [isDirectAmount, setIsDirectAmount] = useState(false);
    const [directAmount, setDirectAmount] = useState(0);
    
    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
    const [isManualItem, setIsManualItem] = useState(true);
    const [inventoryPopoverOpen, setInventoryPopoverOpen] = useState(false);
    const [inventorySearch, setInventorySearch] = useState("");

    const pendingRequests = useMemo(() => {
        return requests.filter(r => r.status === 'Pending' || r.status === 'For Review')
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [requests]);

    const issuanceHistory = useMemo(() => {
        return requests.filter(r => r.status === 'Completed')
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [requests]);

    const handleOpenIssuance = (req: Request) => {
        setSelectedRequest(req);
        setAuthorizerId('');
        const initialQtys: Record<string, number> = {};
        req.items.forEach(item => {
            initialQtys[item.id] = item.quantity;
        });
        setIssueQuantities(initialQtys);
        setIsIssuanceDialogOpen(true);
    };

    const handleConfirmIssuance = async () => {
        if (!selectedRequest || !authorizerId || !loggedInUser?.businessId) {
            toast({ title: "Authorizer Required", description: "Please select who verbally authorized this release.", variant: "destructive" });
            return;
        }

        setIsSaving(true);
        try {
            await runTransaction(db, async (transaction) => {
                // 1. ALL READS FIRST
                const requestRef = doc(db, 'requests', selectedRequest.id);
                const reqDoc = await transaction.get(requestRef);
                if (!reqDoc.exists()) throw new Error("Request no longer exists.");

                const inventoryRefs: Record<string, any> = {};
                for (const item of selectedRequest.items) {
                    if (item.inventoryItemId && (issueQuantities[item.id] || 0) > 0) {
                        const invRef = doc(db, 'inventory', item.inventoryItemId);
                        const invDoc = await transaction.get(invRef);
                        if (!invDoc.exists()) throw new Error(`Inventory item ${item.name} not found.`);
                        inventoryRefs[item.inventoryItemId] = { ref: invRef, doc: invDoc };
                    }
                }

                // 2. ALL WRITES AFTER READS
                const currentRequest = reqDoc.data() as Request;
                const authorizer = users.find(u => u.id === authorizerId);

                const updatedItems = currentRequest.items.map(item => ({
                    ...item,
                    utilizedQuantity: issueQuantities[item.id] || 0
                }));

                const newApproval = {
                    userId: authorizerId,
                    userName: authorizer?.name || 'N/A',
                    date: new Date().toISOString(),
                    note: `Verbal Approval recorded by ${loggedInUser.name}`
                };

                // Update Request
                transaction.update(requestRef, {
                    items: updatedItems,
                    status: 'Completed',
                    approvedById: authorizerId,
                    approvals: [...(currentRequest.approvals || []), newApproval]
                });

                // Update Inventory
                for (const item of updatedItems) {
                    if (item.inventoryItemId && item.utilizedQuantity! > 0) {
                        const invRef = inventoryRefs[item.inventoryItemId].ref;
                        const invData = inventoryRefs[item.inventoryItemId].doc.data() as InventoryItem;
                        const newQty = (invData.quantity || 0) - item.utilizedQuantity!;
                        if (newQty < 0) throw new Error(`Insufficient stock for ${item.name}.`);
                        transaction.update(invRef, { quantity: newQty });
                    }
                }
            });

            toast({ title: "Issuance Recorded", description: "Stock updated and request completed." });
            setIsIssuanceDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Issuance Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleOpenNewIssuance = () => {
        setNewIssuanceRecipient('');
        setNewIssuanceAuthorizer('');
        setNewIssuanceJobId('GENERAL_EXPENSE');
        setNewIssuanceDescription('');
        setNewIssuanceItems([]);
        setIsDirectAmount(false);
        setDirectAmount(0);
        setIsNewIssuanceDialogOpen(true);
    };

    const handleOpenItemDialog = (item: RequestItem | null) => {
        setEditingItem(item ? { ...item } : { id: uid(), name: '', quantity: 1, price: 0, inventoryItemId: null });
        setIsManualItem(!item?.inventoryItemId);
        setIsItemDialogOpen(true);
    };

    const handleSaveItem = () => {
        if (!editingItem) return;
        setNewIssuanceItems(prev => {
            const exists = prev.findIndex(i => i.id === editingItem.id);
            if (exists > -1) return prev.map(i => i.id === editingItem.id ? editingItem : i);
            return [...prev, editingItem];
        });
        setIsItemDialogOpen(false);
    };

    const handleSaveNewIssuance = async () => {
        if (!newIssuanceRecipient || !newIssuanceAuthorizer || !newIssuanceDescription || !loggedInUser?.businessId) {
            toast({ title: "Incomplete Details", description: "Please fill in all details.", variant: "destructive" });
            return;
        }

        const finalItems = isDirectAmount 
            ? [{ id: uid(), name: newIssuanceDescription, quantity: 1, price: directAmount, inventoryItemId: null }]
            : newIssuanceItems;

        if (finalItems.length === 0) {
            toast({ title: "Items Required", description: "Please add items or use direct amount mode.", variant: "destructive" });
            return;
        }

        setIsSaving(true);
        try {
            const authorizer = users.find(u => u.id === newIssuanceAuthorizer);
            const totalCost = isDirectAmount ? directAmount : finalItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);

            const issuanceData: Omit<Request, 'id'> = {
                requestedById: newIssuanceRecipient,
                createdBy: loggedInUser.id,
                approvedById: newIssuanceAuthorizer,
                jobOrderId: newIssuanceJobId,
                description: newIssuanceDescription,
                date: new Date().toISOString(),
                status: 'Completed',
                paymentStatus: 'Fully Paid',
                payments: [{ id: uid(), amount: totalCost, date: new Date().toISOString(), method: 'Stock release' }],
                items: finalItems.map(i => ({ ...i, utilizedQuantity: i.quantity })),
                totalCost,
                businessId: loggedInUser.businessId,
                isStockRequisition: finalItems.every(i => !!i.inventoryItemId),
                approvals: [{
                    userId: newIssuanceAuthorizer,
                    userName: authorizer?.name || 'N/A',
                    date: new Date().toISOString(),
                    note: `Verbal approval for immediate release recorded by ${loggedInUser.name}`
                }]
            };

            await runTransaction(db, async (transaction) => {
                // 1. ALL READS FIRST
                const inventoryRefs: Record<string, any> = {};
                for (const item of finalItems) {
                    if (item.inventoryItemId) {
                        const invRef = doc(db, 'inventory', item.inventoryItemId);
                        const invDoc = await transaction.get(invRef);
                        if (!invDoc.exists()) throw new Error(`Inventory item ${item.name} not found.`);
                        inventoryRefs[item.inventoryItemId] = { ref: invRef, doc: invDoc };
                    }
                }

                // 2. ALL WRITES AFTER READS
                for (const item of finalItems) {
                    if (item.inventoryItemId) {
                        const invRef = inventoryRefs[item.inventoryItemId].ref;
                        const invData = inventoryRefs[item.inventoryItemId].doc.data() as InventoryItem;
                        const newQty = (invData.quantity || 0) - item.quantity;
                        if (newQty < 0) throw new Error(`Insufficient stock for ${item.name}.`);
                        transaction.update(invRef, { quantity: newQty });
                    }
                }
                const newReqRef = doc(collection(db, 'requests'));
                transaction.set(newReqRef, issuanceData);
            });

            toast({ title: "Success", description: "Quick issuance recorded and stock updated." });
            setIsNewIssuanceDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleExportTemplate = async () => {
        if (!loggedInUser?.businessId) return;
        const headers = ["Item Name", "Quantity", "Unit Price"];
        const csv = Papa.unparse([headers]);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const fileName = "issuance_items_template.csv";
        const filePath = `generated_documents/${fileName}`;

        try {
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, filePath);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
            toast({ title: "Template Generation Failed", description: error.message, variant: "destructive" });
        }
    };

    const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                try {
                    const newItems = results.data.map((row: any, index: number) => {
                        const name = row["Item Name"];
                        const quantity = parseInt(row["Quantity"], 10);
                        const unitPrice = parseFloat(row["Unit Price"]);

                        if (!name || isNaN(quantity) || isNaN(unitPrice)) {
                            throw new Error(`Row ${index + 2}: Missing required fields.`);
                        }

                        return {
                            id: uid(),
                            name,
                            quantity,
                            price: unitPrice,
                            inventoryItemId: null,
                        };
                    });

                    setNewIssuanceItems(prev => [...prev, ...newItems]);
                    toast({ title: "Import Successful", description: `${newItems.length} items added.` });
                } catch (error: any) {
                    toast({ title: "Import Error", description: error.message, variant: "destructive" });
                }
            },
        });
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    return (
        <div className="space-y-8">
            <PageHeader title="Issuance" description="Process release of materials authorized verbally or through pending requests." />

            <Tabs defaultValue="pending">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
                    <TabsList>
                        <TabsTrigger value="pending">Pending Requests ({pendingRequests.length})</TabsTrigger>
                        <TabsTrigger value="history">Issuance History</TabsTrigger>
                    </TabsList>
                    <Button onClick={handleOpenNewIssuance} className="w-full sm:w-auto">
                        <PlusCircle className="mr-2 h-4 w-4" /> Quick Direct Issuance
                    </Button>
                </div>

                <TabsContent value="pending">
                    <Card>
                        <CardHeader>
                            <CardTitle>Awaiting Fulfillment</CardTitle>
                            <CardDescription>Requests that need items to be physically issued from store.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Recipient</TableHead>
                                            <TableHead>Description</TableHead>
                                            <TableHead>Job</TableHead>
                                            <TableHead className="text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pendingRequests.map(req => (
                                            <TableRow key={req.id}>
                                                <TableCell className="text-xs">{format(new Date(req.date), 'MMM d, p')}</TableCell>
                                                <TableCell className="font-medium">{users.find(u => u.id === req.requestedById)?.name}</TableCell>
                                                <TableCell>{req.description}</TableCell>
                                                <TableCell className="text-xs">
                                                    {req.jobOrderId === 'GENERAL_EXPENSE' ? 'General' : jobOrders.find(j => j.id === req.jobOrderId)?.jobOrderNumber || 'Stock'}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button variant="outline" size="sm" onClick={() => handleOpenIssuance(req)}>
                                                        <HandHelping className="mr-2 h-4 w-4" /> Issue Items
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {pendingRequests.length === 0 && (
                                            <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground">No pending releases found.</TableCell></TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="history">
                    <Card>
                        <CardHeader>
                            <CardTitle>Completed Releases</CardTitle>
                            <CardDescription>History of all items released from the store.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Recipient</TableHead>
                                            <TableHead>Description</TableHead>
                                            <TableHead>Authorized By</TableHead>
                                            <TableHead className="text-right">Total Cost</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {issuanceHistory.map(req => (
                                            <TableRow key={req.id}>
                                                <TableCell className="text-xs">{format(new Date(req.date), 'MMM d, yyyy')}</TableCell>
                                                <TableCell className="font-medium">{users.find(u => u.id === req.requestedById)?.name}</TableCell>
                                                <TableCell className="text-sm">{req.description}</TableCell>
                                                <TableCell>{users.find(u => u.id === req.approvedById)?.name || 'System'}</TableCell>
                                                <TableCell className="text-right font-mono">{currency}{req.totalCost.toFixed(2)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <Dialog open={isIssuanceDialogOpen} onOpenChange={setIsIssuanceDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Issue Materials for #{selectedRequest?.id.substring(0, 5)}</DialogTitle>
                        <DialogDescription>Record verbal authorization and release quantities.</DialogDescription>
                    </DialogHeader>
                    {selectedRequest && (
                        <div className="py-4 space-y-6">
                            <div className="space-y-2">
                                <Label>Verbal Authorization Received From:</Label>
                                <Select value={authorizerId} onValueChange={setAuthorizerId}>
                                    <SelectTrigger><SelectValue placeholder="Select who authorized this release..." /></SelectTrigger>
                                    <SelectContent>
                                        {users.map(user => (
                                            <SelectItem key={user.id} value={user.id}>{user.name} ({user.department})</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <Separator />
                            <div className="space-y-4">
                                <Label>Confirm Quantities Released:</Label>
                                <Table>
                                    <TableHeader><TableRow><TableHead>Item Name</TableHead><TableHead className="text-center">Requested</TableHead><TableHead className="text-right w-32">Issued Qty</TableHead></TableRow></TableHeader>
                                    <TableBody>
                                        {selectedRequest.items.map(item => (
                                            <TableRow key={item.id}>
                                                <TableCell>{item.name}</TableCell>
                                                <TableCell className="text-center">{item.quantity}</TableCell>
                                                <TableCell className="text-right">
                                                    <Input 
                                                        type="number" 
                                                        className="h-8 text-right"
                                                        value={issueQuantities[item.id] || 0}
                                                        onChange={e => setIssueQuantities(p => ({...p, [item.id]: Number(e.target.value)}))}
                                                        max={item.quantity}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsIssuanceDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmIssuance} disabled={isSaving}>
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />}
                            Process Release
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isNewIssuanceDialogOpen} onOpenChange={setIsNewIssuanceDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                    <DialogHeader>
                        <DialogTitle>Record Quick Direct Issuance</DialogTitle>
                        <DialogDescription>Skip the approval workflow for immediate verbal requests.</DialogDescription>
                    </DialogHeader>
                    <ScrollArea className="flex-1 pr-4">
                        <div className="py-4 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label>Verbal Authorization From:</Label>
                                        <Select value={newIssuanceAuthorizer} onValueChange={setNewIssuanceAuthorizer}>
                                            <SelectTrigger><SelectValue placeholder="Who authorized this?" /></SelectTrigger>
                                            <SelectContent>{users.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Issuing Items To (Recipient):</Label>
                                        <Select value={newIssuanceRecipient} onValueChange={setNewIssuanceRecipient}>
                                            <SelectTrigger><SelectValue placeholder="Who is receiving?" /></SelectTrigger>
                                            <SelectContent>{users.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Job / Account Association:</Label>
                                        <Select value={newIssuanceJobId} onValueChange={setNewIssuanceJobId}>
                                            <SelectTrigger><SelectValue/></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="GENERAL_EXPENSE">General / Operational Expense</SelectItem>
                                                <SelectItem value="FOR_STOCK">Restocking Internal Inventory</SelectItem>
                                                <Separator className="my-1"/>
                                                {jobOrders.map(j => <SelectItem key={j.id} value={j.id}>#{j.jobOrderNumber} - {j.customerName}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Description / Occasion:</Label>
                                        <Textarea placeholder="e.g., Immediate release of cutting disks for Imoh per MD call." value={newIssuanceDescription} onChange={e => setNewIssuanceDescription(e.target.value)} rows={2} />
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center">
                                        <Label className="text-lg font-semibold">Items Released</Label>
                                        <div className="flex items-center gap-2">
                                            <div className="flex items-center space-x-2">
                                                <Switch id="is-direct-amt" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                                <Label htmlFor="is-direct-amt" className="text-xs">Direct Amount</Label>
                                            </div>
                                            {!isDirectAmount && (
                                                <Button variant="outline" size="sm" onClick={() => handleOpenItemDialog(null)}>
                                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    {isDirectAmount ? (
                                        <div className="space-y-2 p-4 border rounded-md bg-muted/20">
                                            <Label htmlFor="direct-amt">Total Issuance Amount</Label>
                                            <Input id="direct-amt" type="number" step="0.01" value={directAmount || ''} onChange={e => setDirectAmount(Number(e.target.value))} placeholder="0.00" />
                                        </div>
                                    ) : (
                                        <div className="rounded-md border p-2 min-h-[200px] space-y-2 bg-muted/20">
                                            {newIssuanceItems.map(item => (
                                                <div key={item.id} className="flex items-center justify-between p-2 border rounded-md bg-background shadow-sm">
                                                    <div>
                                                        <p className="font-medium">{item.name}</p>
                                                        <p className="text-xs text-muted-foreground">{item.quantity} units x {currency}{item.price.toFixed(2)}</p>
                                                    </div>
                                                    <div className="flex gap-1">
                                                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4"/></Button>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setNewIssuanceItems(prev => prev.filter(i => i.id !== item.id))}><Trash2 className="h-4 w-4 text-destructive"/></Button>
                                                    </div>
                                                </div>
                                            ))}
                                            {newIssuanceItems.length === 0 && (
                                                <p className="text-sm text-muted-foreground text-center py-12">No items added to this release.</p>
                                            )}
                                        </div>
                                    )}
                                    <div className="text-right text-lg font-bold">Total Release Value: {currency}{(isDirectAmount ? directAmount : newIssuanceItems.reduce((acc, i) => acc + i.price * i.quantity, 0)).toFixed(2)}</div>
                                </div>
                            </div>
                        </div>
                    </ScrollArea>
                    <DialogFooter className="mt-4">
                        <Button variant="outline" onClick={() => setIsNewIssuanceDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveNewIssuance} disabled={isSaving}>
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />}
                            Record & Release
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex justify-between items-center">
                            <DialogTitle>Select Stock Item</DialogTitle>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleExportTemplate}><Download className="mr-2 h-4 w-4" /> Template</Button>
                                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Import className="mr-2 h-4 w-4" /> Import</Button>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                            </div>
                        </div>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="flex items-center space-x-4 mb-4">
                            <Button variant={!isManualItem ? 'default' : 'outline'} className="flex-1" onClick={() => setIsManualItem(false)}><Warehouse className="mr-2 h-4 w-4"/> Inventory</Button>
                            <Button variant={isManualItem ? 'default' : 'outline'} className="flex-1" onClick={() => setIsManualItem(true)}><ShoppingCart className="mr-2 h-4 w-4"/> Manual</Button>
                        </div>
                        {editingItem && (
                            <div className="space-y-4">
                                {!isManualItem ? (
                                    <div className="space-y-2">
                                        <Label>Inventory Item</Label>
                                        <Popover open={inventoryPopoverOpen} onOpenChange={setInventoryPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" role="combobox" className="w-full justify-between">
                                                    <span className="truncate">{editingItem.inventoryItemId ? inventory.find(i => i.id === editingItem.inventoryItemId)?.name : "Select an item..."}</span>
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <div className="p-2 border-b"><Input placeholder="Search inventory..." value={inventorySearch} onChange={e => setInventorySearch(e.target.value)} className="h-8" /></div>
                                                <ScrollArea className="h-64">
                                                    <Accordion type="single" collapsible className="w-full">
                                                        {inventoryCategories.map(cat => {
                                                            const items = inventory.filter(i => i.inventoryCategoryId === cat.id && i.name.toLowerCase().includes(inventorySearch.toLowerCase()));
                                                            if (items.length === 0) return null;
                                                            return (
                                                                <AccordionItem key={cat.id} value={cat.id}>
                                                                    <AccordionTrigger className="px-4 py-2 hover:no-underline">{cat.name}</AccordionTrigger>
                                                                    <AccordionContent>
                                                                        <div className="flex flex-col">
                                                                            {items.map(item => (
                                                                                <Button key={item.id} variant="ghost" className="justify-start h-auto px-4 py-2" onClick={() => { setEditingItem({...editingItem, name: item.name, price: item.price, inventoryItemId: item.id}); setInventoryPopoverOpen(false); }}>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <Check className={cn("h-4 w-4", editingItem.inventoryItemId === item.id ? "opacity-100" : "opacity-0")} />
                                                                                        <div><p>{item.name}</p><p className="text-xs text-muted-foreground">{item.quantity} in stock</p></div>
                                                                                    </div>
                                                                                </Button>
                                                                            ))}
                                                                        </div>
                                                                    </AccordionContent>
                                                                </AccordionItem>
                                                            );
                                                        })}
                                                    </Accordion>
                                                </ScrollArea>
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                ) : (
                                    <div className="space-y-2"><Label>Item Description</Label><Input value={editingItem.name} onChange={e => setEditingItem({...editingItem, name: e.target.value})} placeholder="e.g., Petty Cash Release" /></div>
                                )}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Quantity</Label><Input type="number" value={editingItem.quantity} onChange={e => setEditingItem({...editingItem, quantity: Number(e.target.value)})} min={1} /></div>
                                    <div className="space-y-2"><Label>Value / Price</Label><Input type="number" value={editingItem.price} onChange={e => setEditingItem({...editingItem, price: Number(e.target.value)})} step="0.01" /></div>
                                </div>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveItem}>Confirm Item</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
