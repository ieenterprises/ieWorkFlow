

"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Camera, RefreshCcw, Save, Loader2, Image as ImageIcon, FileScan, ArrowRight, ArrowLeft, Briefcase, ShoppingCart, Warehouse, ChevronsUpDown, Check, PlusCircle, Edit, Trash2 } from 'lucide-react';
import { doc, collection, addDoc } from "firebase/firestore";
import { db } from '@/lib/firebase';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { InventoryItem, Request, JobOrder, Customer, Supplier } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DialogContent } from '@radix-ui/react-dialog';


type EntryType = 'stock' | 'job' | 'requisition';

type QuickItem = {
    id: string;
    name: string;
    description: string;
    quantity: number;
    price: number;
    categoryId?: string;
};

const EMPTY_ITEM: Omit<QuickItem, 'id'> = {
    name: '',
    description: '',
    quantity: 1,
    price: 0,
};

export default function QuickEntryPage() {
    const { inventoryCategories, loggedInUser, customers, suppliers, jobOrders, addRequest, addJobOrder, addInventoryItem, addSupplier, addCustomer, currency, users } = useSettings();
    const router = useRouter();
    const { toast } = useToast();

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [step, setStep] = useState(0);
    const [entryType, setEntryType] = useState<EntryType>('stock');
    
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [capturedItemImage, setCapturedItemImage] = useState<string | null>(null);
    const [capturedDocumentImage, setCapturedDocumentImage] = useState<string | null>(null);
    
    // State for multiple items
    const [items, setItems] = useState<QuickItem[]>([]);
    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<QuickItem | null>(null);
    
    // Type-specific fields
    const [description, setDescription] = useState("");
    const [customerId, setCustomerId] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [jobType, setJobType] = useState<'Order' | 'Quote' | 'Rental'>('Order');
    const [jobDate, setJobDate] = useState(new Date().toISOString().split('T')[0]);
    const [jobDeadline, setJobDeadline] = useState(new Date(new Date().setDate(new Date().getDate() + 7)).toISOString().split('T')[0]);
    const [supplierId, setSupplierId] = useState('');
    const [supplierName, setSupplierName] = useState('');
    const [jobAssociationId, setJobAssociationId] = useState("FOR_STOCK");
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]);


    const [isSaving, setIsSaving] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    
    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState('');
    
    const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
    const [newVendorName, setNewVendorName] = useState('');
    
    const [jobOrderPopoverOpen, setJobOrderPopoverOpen] = useState(false);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);

    const streamRef = useRef<MediaStream | null>(null);

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
    }, []);

    useEffect(() => {
        const isCaptureStep = step === 1 || step === 3;
    
        const getCameraPermission = async () => {
          try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('Camera not supported');
            }
            // If we already have a stream, just use it
            if (streamRef.current) {
                 if (videoRef.current && !videoRef.current.srcObject) {
                    videoRef.current.srcObject = streamRef.current;
                }
                setHasCameraPermission(true);
                return;
            }
            // Otherwise, get a new stream
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = stream;
            setHasCameraPermission(true);
    
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          } catch (error) {
            console.error('Error accessing camera:', error);
            setHasCameraPermission(false);
            toast({
              variant: 'destructive',
              title: 'Camera Access Denied',
              description: 'Please enable camera permissions in your browser settings.',
            });
          }
        };

        if (isCaptureStep) {
            getCameraPermission();
        } else {
            // Stop the camera when not on a capture step
            stopCamera();
        }

        // Cleanup function to stop camera when the component unmounts or step changes
        return () => {
            if (isCaptureStep) {
                stopCamera();
            }
        };
    }, [step, toast, stopCamera]);
    
    const handleSnap = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            const context = canvas.getContext('2d');
            if (context) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
                const dataUrl = canvas.toDataURL('image/jpeg');
                if (step === 1) setCapturedItemImage(dataUrl);
                else if (step === 3) setCapturedDocumentImage(dataUrl);
            }
        }
    };
    
    const handleRetake = () => {
        if (step === 1) setCapturedItemImage(null);
        else if (step === 3) setCapturedDocumentImage(null);
    };

    const handleOpenItemDialog = (item: QuickItem | null) => {
        setEditingItem(item ? { ...item } : { id: `item_${Date.now()}`, ...EMPTY_ITEM });
        setIsItemDialogOpen(true);
    };
    
    const handleSaveItem = () => {
        if (!editingItem || !editingItem.name) {
            toast({ variant: 'destructive', title: 'Item name is required.' });
            return;
        }

        setItems(prev => {
            const existingIndex = prev.findIndex(i => i.id === editingItem.id);
            if (existingIndex > -1) {
                const newItems = [...prev];
                newItems[existingIndex] = editingItem;
                return newItems;
            } else {
                return [...prev, editingItem];
            }
        });
        setIsItemDialogOpen(false);
    };
    
    const handleDeleteItem = (itemId: string) => {
        setItems(prev => prev.filter(i => i.id !== itemId));
    };

    const handleSave = async () => {
        if (!capturedDocumentImage || items.length === 0 || !loggedInUser?.businessId) {
            toast({ variant: 'destructive', title: 'Missing Information', description: 'Please complete all steps and add at least one item.' });
            return;
        }

        setIsSaving(true);

        try {
            if (entryType === 'stock') {
                await handleSaveStock();
            } else if (entryType === 'job') {
                await handleSaveJobOrder();
            } else if (entryType === 'requisition') {
                await handleSaveRequisition();
            }

            router.push(entryType === 'stock' ? '/inventory' : entryType === 'job' ? '/job-orders' : '/requisitions');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Saving', description: error.message });
            setIsSaving(false);
        }
    };
    
    const handleSaveStock = async () => {
        if (!capturedItemImage) return;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.categoryId) throw new Error("Category must be selected for all stock items.");
            
            const itemImageFile = await (await fetch(capturedItemImage)).blob().then(b => new File([b], `item-${item.name}-${Date.now()}.jpg`, {type: 'image/jpeg'}));
            const invoiceImageFile = await (await fetch(capturedDocumentImage!)).blob().then(b => new File([b], `document-${item.name}-${Date.now()}.jpg`, {type: 'image/jpeg'}));

            const newItemId = doc(collection(db, 'inventory')).id;

            setUploadProgress((i / items.length) * 100);
            const itemImagePath = `inventory_images/${newItemId}/${itemImageFile.name}`;
            await uploadFile(loggedInUser!.businessId, `inventory_images/${newItemId}`, itemImageFile, () => {});
            const imageUrl = await getPublicUrl(loggedInUser!.businessId, itemImagePath);

            const invoicePath = `inventory_invoices/${newItemId}/${invoiceImageFile.name}`;
            await uploadFile(loggedInUser!.businessId, `inventory_invoices/${newItemId}`, invoiceImageFile, () => {});

            const itemData: Omit<InventoryItem, 'id'> = {
                name: item.name, quantity: item.quantity, price: item.price, inventoryCategoryId: item.categoryId, imageUrl, invoicePath, businessId: loggedInUser!.businessId,
            };
            await addInventoryItem(itemData, newItemId);
            
            await addRequest({
                requestedById: loggedInUser!.id,
                date: new Date().toISOString(), status: 'Pending',
                items: [{ id: `item_${Date.now()}`, name: item.name, quantity: item.quantity, price: item.price, inventoryItemId: newItemId }],
                totalCost: item.price * item.quantity,
                description: `Quick Entry: ${item.name}`,
                requestDocuments: [{path: invoicePath, isPrivate: false}]
            });
        }
        setUploadProgress(100);
        toast({ title: `${items.length} Item(s) Saved to Inventory!` });
    };

    const handleSaveJobOrder = async () => {
        if (!customerId) throw new Error("Customer must be selected for Job Orders.");
        const currentYear = new Date().getFullYear();
        const jobOrderNumber = `${currentYear}-${(jobOrders.length + 1).toString().padStart(3, '0')}`;
        const docImageFile = await (await fetch(capturedDocumentImage!)).blob().then(b => new File([b], `delivery_note-${Date.now()}.jpg`, {type: 'image/jpeg'}));

        setUploadProgress(50);
        const docPath = `${customerName}/${jobOrderNumber}/delivery_note.jpg`;
        await uploadFile(loggedInUser!.businessId, `${customerName}/${jobOrderNumber}`, docImageFile, () => {});
        
        const newJobOrder: Omit<JobOrder, 'id' | 'businessId'> = {
            jobOrderNumber, customerId, customerName, date: jobDate, deadline: jobDeadline,
            description: description || `Quick job entry for ${customerName}`,
            type: jobType, status: 'Not Started', paymentStatus: 'Unpaid', payments: [],
            items: items.map(item => ({ id: `item_${Date.now()}`, serialNumber: 'N/A', description: item.name, quantity: item.quantity, price: item.price, remark: item.description })),
            requestDocuments: [{ path: docPath, isPrivate: false }],
            finalCost: items.reduce((acc, item) => acc + item.price * item.quantity, 0),
        };
        await addJobOrder(newJobOrder);
        setUploadProgress(100);
        toast({ title: "Job Order Created!" });
    };

    const handleSaveRequisition = async () => {
        if (!supplierId) throw new Error("Supplier must be selected for Requisitions.");
        const reqId = doc(collection(db, 'requests')).id;
        const docImageFile = await (await fetch(capturedDocumentImage!)).blob().then(b => new File([b], `waybill.jpg`, {type: 'image/jpeg'}));
        
        setUploadProgress(50);
        const docPath = `requests/${reqId}/waybill.jpg`;
        await uploadFile(loggedInUser!.businessId, `requests/${reqId}`, docImageFile, () => {});

        await addRequest({
            requestedById: loggedInUser!.id,
            vendorId: supplierId,
            vendorName: supplierName,
            assignedToIds: assigneeIds,
            jobOrderId: jobAssociationId,
            date: new Date().toISOString(),
            status: 'Pending',
            items: items.map(item => ({ id: `item_${Date.now()}`, name: item.name, quantity: item.quantity, price: item.price, inventoryItemId: null })),
            totalCost: items.reduce((acc, item) => acc + item.price * item.quantity, 0),
            description: description || `Quick Entry for ${items.length} item(s)`,
            requestDocuments: [{ path: docPath, isPrivate: false }],
            isStockRequisition: jobAssociationId === 'FOR_STOCK',
        });
        setUploadProgress(100);
        toast({ title: "Requisition Created!" });
    };

    const nextStep = () => {
        if (step === 0) setStep(1);
        else if (step === 1 && capturedItemImage) setStep(2);
        else if (step === 2 && items.length > 0) setStep(3);
    };

    const isNextDisabled = () => {
        if (step === 0) return false;
        if (step === 1 && !capturedItemImage) return true;
        if (step === 2) {
            if (items.length === 0) return true;
            if (entryType==='stock' && items.some(i => !i.categoryId)) return true;
            if (entryType==='job' && !customerId) return true;
            if (entryType==='requisition' && (!supplierId || assigneeIds.length === 0)) return true;
        }
        return false;
    };
    
    const getStepTitle = () => {
      switch(step) {
        case 0: return "Step 1: Select Entry Type";
        case 1: return "Step 2: Capture Main Item/Material Image";
        case 2: return "Step 3: Enter Details";
        case 3: return `Step 4: Capture ${entryType === 'stock' ? 'Invoice' : entryType === 'job' ? 'Delivery Note' : 'Waybill'}`;
        default: return "";
      }
    };
    
    const getCapturedImage = () => {
        if (step === 1) return capturedItemImage;
        if (step === 3) return capturedDocumentImage;
        return null;
    };

    const entryTypes = [
        { type: 'stock', label: 'New Stock Item', icon: Warehouse },
        { type: 'job', label: 'New Job Order', icon: Briefcase },
        { type: 'requisition', label: 'New Purchase', icon: ShoppingCart },
    ] as const;

    return (
        <div className="space-y-8">
            <PageHeader title="Quick Book-In" description="Quickly record incoming items, new jobs, or stock purchases." />

            <div className="flex items-center justify-center space-x-2 mb-8">
                {[0,1,2,3].map(s => (
                    <React.Fragment key={s}>
                        <div className="flex items-center gap-2">
                            <span className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= s ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{s+1}</span>
                        </div>
                        {s < 3 && <div className={`flex-1 h-px ${step > s ? 'bg-primary' : 'bg-border'}`}></div>}
                    </React.Fragment>
                ))}
            </div>

            <Card>
                 <CardHeader>
                    <CardTitle className="text-xl">{getStepTitle()}</CardTitle>
                </CardHeader>
                <CardContent className="p-4 md:p-6 grid gap-6 md:grid-cols-2">
                    {/* --- Camera / Selection View --- */}
                    <div className="space-y-4">
                        {step === 0 && (
                            <div className="grid grid-cols-1 gap-4">
                                {entryTypes.map(et => (
                                    <Button key={et.type} variant={entryType === et.type ? 'default' : 'outline'} onClick={() => setEntryType(et.type)} className="h-20 text-lg">
                                        <et.icon className="mr-4 h-6 w-6"/>{et.label}
                                    </Button>
                                ))}
                            </div>
                        )}
                        {(step === 1 || step === 3) && (
                            <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                               {hasCameraPermission === false && (
                                    <Alert variant="destructive">
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>
                                            Please allow camera access to use this feature.
                                        </AlertDescription>
                                    </Alert>
                                )}
                               <video ref={videoRef} className={`w-full h-full object-cover ${getCapturedImage() || hasCameraPermission === false ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                               <canvas ref={canvasRef} className="hidden" />
                               {getCapturedImage() && <img src={getCapturedImage()!} alt="Captured" className="w-full h-full object-cover" />}
                               <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4">
                                   {!getCapturedImage() ? <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0" disabled={hasCameraPermission === false}><Camera className="h-8 w-8" /></Button> : <Button onClick={handleRetake} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" /> Retake</Button>}
                               </div>
                            </div>
                        )}
                         {isSaving && <Progress value={uploadProgress} className="mt-2" />}
                    </div>

                    {/* --- Details Form --- */}
                    <div className="space-y-4">
                         {step === 2 && (
                             <div className="space-y-4">
                                {entryType === 'job' && (
                                    <>
                                        <h3 className="font-semibold text-lg">New Job Order Details</h3>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Job Type</Label>
                                                <Select value={jobType} onValueChange={(v) => setJobType(v as any)}>
                                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="Order">Order</SelectItem>
                                                        <SelectItem value="Quote">Quote</SelectItem>
                                                        <SelectItem value="Rental">Rental</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Job Number</Label>
                                                <Input value={`${new Date().getFullYear()}-${(jobOrders.length + 1).toString().padStart(3, '0')}`} disabled />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Customer</Label>
                                            <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{customerName || "Select or create customer..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v, s) => v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewCustomerName} /><CommandList><CommandEmpty><Button variant="ghost" onClick={() => addCustomer({name: newCustomerName}).then(() => setCustomerPopoverOpen(false))}>Create "{newCustomerName}"</Button></CommandEmpty><CommandGroup>{customers.map(c => <CommandItem key={c.id} value={c.name} onSelect={() => {setCustomerId(c.id); setCustomerName(c.name); setCustomerPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", customerId === c.id ? "opacity-100":"opacity-0")}/>{c.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                         <div className="space-y-2">
                                            <Label>Description</Label>
                                            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Enter a brief job description..."/>
                                        </div>
                                         <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Job Date</Label>
                                                <Input type="date" value={jobDate} onChange={(e) => setJobDate(e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Deadline</Label>
                                                <Input type="date" value={jobDeadline} onChange={(e) => setJobDeadline(e.target.value)} />
                                            </div>
                                        </div>
                                    </>
                                )}
                                {(entryType === 'requisition' || entryType === 'stock') && (
                                    <>
                                        <h3 className="font-semibold text-lg">{entryType === 'stock' ? 'New Stock Details' : 'New Purchase Details'}</h3>
                                        <div className="space-y-2">
                                            <Label>Vendor / Supplier</Label>
                                            <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{supplierName || "Select or create supplier..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v,s)=>v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewVendorName}/><CommandList><CommandEmpty><Button variant="ghost" onClick={()=>addSupplier({name: newVendorName}).then(()=>setVendorPopoverOpen(false))}>Create "{newVendorName}"</Button></CommandEmpty><CommandGroup>{suppliers.map(s => <CommandItem key={s.id} value={s.name} onSelect={()=>{setSupplierId(s.id); setSupplierName(s.name); setVendorPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", supplierId === s.id ? "opacity-100":"opacity-0")}/>{s.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                         <div className="space-y-2">
                                            <Label>Job Association</Label>
                                            <Popover open={jobOrderPopoverOpen} onOpenChange={setJobOrderPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{jobAssociationId === 'FOR_STOCK' ? 'For Stock' : jobAssociationId === 'GENERAL_EXPENSE' ? 'General Expense' : jobOrders.find(j => j.id === jobAssociationId)?.jobOrderNumber || "Select..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput placeholder="Search jobs..."/><CommandList><CommandEmpty>No jobs found.</CommandEmpty><CommandGroup><CommandItem onSelect={() => {setJobAssociationId('FOR_STOCK'); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === 'FOR_STOCK' ? "opacity-100":"opacity-0")}/>For Stock</CommandItem><CommandItem onSelect={() => {setJobAssociationId('GENERAL_EXPENSE'); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === 'GENERAL_EXPENSE' ? "opacity-100":"opacity-0")}/>General Expense</CommandItem>{jobOrders.map(j => <CommandItem key={j.id} value={j.jobOrderNumber} onSelect={() => {setJobAssociationId(j.id); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === j.id ? "opacity-100":"opacity-0")}/>#{j.jobOrderNumber}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Assign To</Label>
                                            <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{assigneeIds.length > 0 ? `${assigneeIds.length} user(s) selected` : "Select users for approval..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput/><CommandList><CommandEmpty>No users found.</CommandEmpty><CommandGroup>{users.map(u => <CommandItem key={u.id} onSelect={() => setAssigneeIds(p => p.includes(u.id) ? p.filter(id => id !== u.id) : [...p, u.id])}><Check className={cn("mr-2 h-4 w-4", assigneeIds.includes(u.id) ? "opacity-100":"opacity-0")}/>{u.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Description</Label>
                                            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Enter a brief purchase description..."/>
                                        </div>
                                    </>
                                )}
                                <div className="flex justify-between items-center pt-2">
                                    <h3 className="font-semibold">Items List</h3>
                                    <Button size="sm" variant="outline" onClick={() => handleOpenItemDialog(null)}>
                                        <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                    </Button>
                                </div>
                                <div className="rounded-md border p-2 min-h-[150px] max-h-[250px] overflow-y-auto">
                                    {items.length > 0 ? (
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="w-20"></TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {items.map(item => (
                                                    <TableRow key={item.id}><TableCell className="font-medium truncate max-w-xs">{item.name}</TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{currency}{(item.price * item.quantity).toFixed(2)}</TableCell><TableCell className="text-right"><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell></TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                                            Click "Add Item" to start.
                                        </div>
                                    )}
                                </div>
                             </div>
                         )}
                         {(step === 0 || step === 1 || step === 3) && (
                            <div className="flex items-center justify-center h-full bg-muted/50 rounded-md text-muted-foreground text-center p-8">
                                Complete previous steps to enter details.
                            </div>
                         )}
                    </div>
                </CardContent>
                <CardFooter className="p-4 md:p-6 border-t flex flex-row justify-between items-center">
                    <Button variant="outline" onClick={() => setStep(step - 1)} disabled={step === 0}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Previous
                    </Button>
                    <div>
                        {step < 3 && <Button onClick={nextStep} disabled={isNextDisabled()}>Next <ArrowRight className="ml-2 h-4 w-4" /></Button>}
                        {step === 3 && <Button size="lg" onClick={handleSave} disabled={!capturedDocumentImage || isSaving}>{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} {isSaving ? 'Saving...' : 'Save Entry'}</Button>}
                    </div>
                </CardFooter>
            </Card>

            <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingItem?.id.startsWith('item_') ? 'Add New Item' : 'Edit Item'}</DialogTitle>
                    </DialogHeader>
                    {editingItem && (
                        <div className="py-4 space-y-4">
                             <div className="space-y-2">
                                <Label>Item Name</Label>
                                <Input value={editingItem.name} onChange={(e) => setEditingItem(p => p ? {...p, name: e.target.value} : null)} placeholder="e.g., Flange, Bolt" />
                            </div>
                            <div className="space-y-2">
                                <Label>Description / Remarks</Label>
                                <Textarea value={editingItem.description} onChange={(e) => setEditingItem(p => p ? {...p, description: e.target.value} : null)} placeholder="Add any relevant details..." />
                            </div>
                            {entryType === 'stock' && (
                                <div className="space-y-2">
                                    <Label>Category</Label>
                                    <Select value={editingItem.categoryId} onValueChange={(val) => setEditingItem(p => p ? {...p, categoryId: val} : null)}><SelectTrigger><SelectValue placeholder="Select a category..." /></SelectTrigger><SelectContent>{inventoryCategories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                                </div>
                            )}
                             <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Quantity</Label>
                                    <Input type="number" value={editingItem.quantity} onChange={(e) => setEditingItem(p => p ? {...p, quantity: parseInt(e.target.value, 10) || 0} : null)} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Unit Price</Label>
                                    <Input type="number" step="0.01" value={editingItem.price} onChange={(e) => setEditingItem(p => p ? {...p, price: parseFloat(e.target.value) || 0} : null)} />
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveItem}>Save Item</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
