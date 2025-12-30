
"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Camera, RefreshCcw, Save, Loader2, Image as ImageIcon, FileScan, ArrowRight, ArrowLeft, Briefcase, ShoppingCart, Warehouse, ChevronsUpDown, Check } from 'lucide-react';
import { doc, collection, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { InventoryItem, Request, JobOrder, Customer, Supplier } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { cn } from '@/lib/utils';


type EntryType = 'stock' | 'job' | 'requisition';

export default function QuickEntryPage() {
    const { inventoryCategories, loggedInUser, customers, suppliers, jobOrders, addRequest, addJobOrder, addInventoryItem, addSupplier, addCustomer } = useSettings();
    const router = useRouter();
    const { toast } = useToast();

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [step, setStep] = useState(0);
    const [entryType, setEntryType] = useState<EntryType>('stock');
    
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [capturedItemImage, setCapturedItemImage] = useState<string | null>(null);
    const [capturedDocumentImage, setCapturedDocumentImage] = useState<string | null>(null);
    
    // Common fields
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [unitPrice, setUnitPrice] = useState(0);
    const [totalPrice, setTotalPrice] = useState(0);

    // Type-specific fields
    const [categoryId, setCategoryId] = useState('');
    const [customerId, setCustomerId] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [supplierName, setSupplierName] = useState('');

    const [isSaving, setIsSaving] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    
    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState('');
    const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
    
    const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
    const [newVendorName, setNewVendorName] = useState('');
    const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);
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
            if (streamRef.current) {
                 if (videoRef.current && !videoRef.current.srcObject) {
                    videoRef.current.srcObject = streamRef.current;
                }
                return;
            }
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
            stopCamera();
        }

        return () => {
            if (!isCaptureStep) {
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
    
    const handleSave = async () => {
        if (!capturedItemImage || !capturedDocumentImage || !name || !loggedInUser?.businessId) {
            toast({ variant: 'destructive', title: 'Missing Information', description: 'Please complete all steps.' });
            return;
        }

        setIsSaving(true);

        try {
            const docImageFile = await (await fetch(capturedDocumentImage)).blob().then(b => new File([b], `document-${Date.now()}.jpg`, {type: 'image/jpeg'}));
            const itemImageFile = await (await fetch(capturedItemImage)).blob().then(b => new File([b], `item-${Date.now()}.jpg`, {type: 'image/jpeg'}));
            
            let docPath: string;
            
            if (entryType === 'stock') {
                await handleSaveStock(itemImageFile, docImageFile);
            } else if (entryType === 'job') {
                await handleSaveJobOrder(itemImageFile, docImageFile);
            } else if (entryType === 'requisition') {
                await handleSaveRequisition(itemImageFile, docImageFile);
            }

            router.push(entryType === 'stock' ? '/inventory' : entryType === 'job' ? '/job-orders' : '/requisitions');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Saving', description: error.message });
            setIsSaving(false);
        }
    };
    
    const handleSaveStock = async (itemImageFile: File, invoiceImageFile: File) => {
        if (!categoryId) throw new Error("Category must be selected for stock items.");
        
        const newItemId = doc(collection(db, 'inventory')).id;

        // Upload Item Image
        setUploadProgress(10);
        const itemImagePath = `inventory_images/${newItemId}/${itemImageFile.name}`;
        await uploadFile(loggedInUser!.businessId, `inventory_images/${newItemId}`, itemImageFile, (p) => setUploadProgress(10 + p * 0.4));
        const imageUrl = await getPublicUrl(loggedInUser!.businessId, itemImagePath);

        // Upload Invoice Image
        setUploadProgress(50);
        const invoicePath = `inventory_invoices/${newItemId}/${invoiceImageFile.name}`;
        await uploadFile(loggedInUser!.businessId, `inventory_invoices/${newItemId}`, invoiceImageFile, (p) => setUploadProgress(50 + p * 0.4));

        // Save inventory item
        setUploadProgress(90);
        const itemData: Omit<InventoryItem, 'id'> = {
            name, quantity, price: unitPrice, inventoryCategoryId: categoryId, imageUrl, invoicePath, businessId: loggedInUser!.businessId,
        };
        await addInventoryItem(itemData, newItemId);
        toast({ title: "Item Saved to Inventory!" });

        // Auto-generate a requisition for this stock purchase
        await addRequest({
            requestedById: loggedInUser!.id,
            date: new Date().toISOString(), status: 'Pending',
            items: [{ id: `item_${Date.now()}`, name, quantity, price: unitPrice, inventoryItemId: newItemId }],
            totalCost: totalPrice,
            description: `Auto-generated from Quick Entry for new stock: ${name}`,
            requestDocuments: [{path: invoicePath, isPrivate: false}]
        });
        setUploadProgress(100);
        toast({ title: "Requisition Created", description: "Purchase requisition automatically recorded." });
    };

    const handleSaveJobOrder = async (itemImageFile: File, docImageFile: File) => {
        if (!customerId) throw new Error("Customer must be selected for Job Orders.");
        const currentYear = new Date().getFullYear();
        const jobOrderNumber = `${currentYear}-${(jobOrders.length + 1).toString().padStart(3, '0')}`;

        // Upload Document
        setUploadProgress(33);
        const docPath = `${customerName}/${jobOrderNumber}/delivery_note.jpg`;
        await uploadFile(loggedInUser!.businessId, `${customerName}/${jobOrderNumber}`, docImageFile, (p) => setUploadProgress(33 + p * 0.33));
        
        // Upload Item Image as a document
        setUploadProgress(66);
        const itemPath = `${customerName}/${jobOrderNumber}/material_image.jpg`;
        await uploadFile(loggedInUser!.businessId, `${customerName}/${jobOrderNumber}`, itemImageFile, (p) => setUploadProgress(66 + p * 0.33));
        
        const newJobOrder: Omit<JobOrder, 'id' | 'businessId'> = {
            jobOrderNumber, customerId, customerName, date: new Date().toISOString(),
            type: 'Order', status: 'Not Started', paymentStatus: 'Unpaid', payments: [],
            items: [{ id: uid(), serialNumber: '1', description: name, quantity: quantity, price: unitPrice, remark: description }],
            requestDocuments: [{ path: docPath, isPrivate: false }, { path: itemPath, isPrivate: false }],
            finalCost: totalPrice,
        };
        await addJobOrder(newJobOrder);
        setUploadProgress(100);
        toast({ title: "Job Order Created!" });
    };

    const handleSaveRequisition = async (itemImageFile: File, waybillImageFile: File) => {
        if (!supplierId) throw new Error("Supplier must be selected for Requisitions.");
        const reqId = doc(collection(db, 'requests')).id;
        
        // Upload Waybill
        setUploadProgress(33);
        const docPath = `requests/${reqId}/waybill.jpg`;
        await uploadFile(loggedInUser!.businessId, `requests/${reqId}`, waybillImageFile, (p) => setUploadProgress(33 + p * 0.33));

        // Upload Item Image as a document
        setUploadProgress(66);
        const itemPath = `requests/${reqId}/item_image.jpg`;
        await uploadFile(loggedInUser!.businessId, `requests/${reqId}`, itemImageFile, (p) => setUploadProgress(66 + p * 0.33));

        await addRequest({
            requestedById: loggedInUser!.id,
            vendorId: supplierId,
            vendorName: supplierName,
            date: new Date().toISOString(),
            status: 'Pending',
            items: [{ id: uid(), name, quantity, price: unitPrice, inventoryItemId: null }],
            totalCost: totalPrice,
            description: `Quick Entry: ${name}. ${description}`,
            requestDocuments: [{ path: docPath, isPrivate: false }, { path: itemPath, isPrivate: false }],
            isStockRequisition: true,
        });
        setUploadProgress(100);
        toast({ title: "Requisition Created!" });
    };

    const nextStep = () => {
        if (step === 0) setStep(1);
        else if (step === 1 && capturedItemImage) setStep(2);
        else if (step === 2) setStep(3);
    };

    const isNextDisabled = () => {
        if (step === 0) return false;
        if (step === 1 && !capturedItemImage) return true;
        if (step === 2 && (!name || (entryType==='stock' && !categoryId) || (entryType==='job' && !customerId) || (entryType==='requisition' && !supplierId))) return true;
        return false;
    };
    
    const getStepTitle = () => {
      switch(step) {
        case 0: return "Step 1: Select Entry Type";
        case 1: return "Step 2: Capture Material/Item";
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

    return (
        <div className="space-y-8">
            <PageHeader title="Quick Book-In" description="Quickly record incoming items, new jobs, or stock purchases." />

            <div className="flex items-center justify-center space-x-2 mb-8">
                {[0,1,2,3].map(s => (
                    <>
                        <div className="flex items-center gap-2">
                            <span className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= s ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{s+1}</span>
                        </div>
                        {s < 3 && <div className={`flex-1 h-px ${step > s ? 'bg-primary' : 'bg-border'}`}></div>}
                    </>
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
                                <Button variant={entryType === 'stock' ? 'default' : 'outline'} onClick={() => setEntryType('stock')} className="h-20 text-lg"><Warehouse className="mr-4 h-6 w-6"/>New Stock Item</Button>
                                <Button variant={entryType === 'job' ? 'default' : 'outline'} onClick={() => setEntryType('job')} className="h-20 text-lg"><Briefcase className="mr-4 h-6 w-6"/>New Job Order</Button>
                                <Button variant={entryType === 'requisition' ? 'default' : 'outline'} onClick={() => setEntryType('requisition')} className="h-20 text-lg"><ShoppingCart className="mr-4 h-6 w-6"/>New Purchase</Button>
                            </div>
                        )}
                        {(step === 1 || step === 3) && (
                            <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                               {hasCameraPermission === false && (
                                    <Alert variant="destructive">
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>
                                            Please allow camera access in your browser settings to use this feature.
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
                    <div className="space-y-4" style={{ opacity: step >= 2 ? 1 : 0.5, pointerEvents: step >= 2 ? 'auto' : 'none' }}>
                         <div className="space-y-2">
                            <Label>{entryType === 'job' ? 'Job Name / Material' : 'Item Name'}</Label>
                            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={entryType === 'job' ? 'e.g., Drill Pipe Refacing' : 'e.g., Stainless Steel Pipe'} />
                        </div>

                         <div className="space-y-2">
                            <Label>Description / Remarks</Label>
                            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add any relevant details..." />
                        </div>
                        
                        {entryType === 'stock' && (
                            <div className="space-y-2">
                                <Label>Category</Label>
                                <Select value={categoryId} onValueChange={setCategoryId}><SelectTrigger><SelectValue placeholder="Select a category..." /></SelectTrigger><SelectContent>{inventoryCategories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                            </div>
                        )}
                        {entryType === 'job' && (
                            <div className="space-y-2">
                                <Label>Customer</Label>
                                <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                                    <PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{customerName || "Select or create customer..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v, s) => v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewCustomerName} /><CommandList><CommandEmpty><Button variant="ghost" onClick={() => addCustomer({name: newCustomerName}).then(() => setCustomerPopoverOpen(false))}>Create "{newCustomerName}"</Button></CommandEmpty><CommandGroup>{customers.map(c => <CommandItem key={c.id} value={c.name} onSelect={() => {setCustomerId(c.id); setCustomerName(c.name); setCustomerPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", customerId === c.id ? "opacity-100":"opacity-0")}/>{c.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent>
                                </Popover>
                            </div>
                        )}
                        {entryType === 'requisition' && (
                            <div className="space-y-2">
                                <Label>Vendor / Supplier</Label>
                                <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                                    <PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{supplierName || "Select or create supplier..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v,s)=>v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewVendorName}/><CommandList><CommandEmpty><Button variant="ghost" onClick={()=>addSupplier({name: newVendorName}).then(()=>setVendorPopoverOpen(false))}>Create "{newVendorName}"</Button></CommandEmpty><CommandGroup>{suppliers.map(s => <CommandItem key={s.id} value={s.name} onSelect={()=>{setSupplierId(s.id); setSupplierName(s.name); setVendorPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", supplierId === s.id ? "opacity-100":"opacity-0")}/>{s.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent>
                                </Popover>
                            </div>
                        )}

                        <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-2"><Label>Quantity</Label><Input type="number" value={quantity} onChange={e => {setQuantity(parseInt(e.target.value, 10) || 0); setTotalPrice((parseInt(e.target.value, 10) || 0) * unitPrice);}} /></div>
                            <div className="space-y-2"><Label>Unit Price</Label><Input type="number" step="0.01" value={unitPrice} onChange={e => {setUnitPrice(parseFloat(e.target.value) || 0); setTotalPrice(quantity * (parseFloat(e.target.value) || 0));}} /></div>
                            <div className="space-y-2"><Label>Total Price</Label><Input type="number" step="0.01" value={totalPrice} onChange={e => {setTotalPrice(parseFloat(e.target.value) || 0); if(quantity>0)setUnitPrice(parseFloat(((parseFloat(e.target.value) || 0)/quantity).toFixed(2)));}} /></div>
                        </div>
                    </div>
                </CardContent>
                <CardHeader className="p-4 md:p-6 border-t flex flex-row justify-between items-center">
                    <Button variant="outline" onClick={() => setStep(step - 1)} disabled={step === 0}><ArrowLeft className="mr-2 h-4 w-4" /> Previous</Button>
                    <div>
                        {step < 3 && <Button onClick={nextStep} disabled={isNextDisabled()}>Next <ArrowRight className="ml-2 h-4 w-4" /></Button>}
                        {step === 3 && <Button size="lg" onClick={handleSave} disabled={!capturedDocumentImage || isSaving}>{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} {isSaving ? 'Saving...' : 'Save Entry'}</Button>}
                    </div>
                </CardHeader>
            </Card>
        </div>
    );
}

    