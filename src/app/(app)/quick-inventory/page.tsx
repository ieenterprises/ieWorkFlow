
"use client";

import * as React from 'react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Camera, RefreshCcw, Save, Loader2, Image as ImageIcon, ArrowRight, ArrowLeft, Briefcase, ShoppingCart, Warehouse, ChevronsUpDown, Check, PlusCircle, Edit, Trash2, UploadCloud, Eye, ExternalLink, Download, Import } from "lucide-react";
import { doc, collection, addDoc } from "firebase/firestore";
import { db } from '@/lib/firebase';
import { uploadFile, createFolder, getPublicUrl } from '@/lib/firebase-storage';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { InventoryItem, Request, JobOrder, Customer, Supplier, DocumentReference } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogHeader, DialogTitle, DialogFooter, DialogContent, DialogDescription } from '@/components/ui/dialog';
import Image from "next/image";
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import Papa from "papaparse";
import { Switch } from '@/components/ui/switch';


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

const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) {
        throw new Error('Invalid data URL');
    }
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
};

const PreviewContent = ({ fileUrl, fileType }: { fileUrl: string, fileType: string }) => {
    if (fileType.startsWith('image/')) {
        return <Image src={fileUrl} alt="File preview" width={800} height={600} className="max-w-full max-h-[80vh] mx-auto object-contain" />;
    }
    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <p className="text-lg font-semibold mb-4">Preview not available for this file type.</p>
        </div>
    );
};


export default function QuickEntryPage() {
    const { inventoryCategories, loggedInUser, customers, suppliers, jobOrders, addRequest, addJobOrder, addInventoryItem, addSupplier, currency, users, requests, addCustomer } = useSettings();
    const router = useRouter();
    const { toast } = useToast();

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [step, setStep] = useState(0);
    const [entryType, setEntryType] = useState<EntryType>('stock');
    
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [capturedItemImage, setCapturedItemImage] = useState<string | null>(null);
    const [capturedDocumentImage, setCapturedDocumentImage] = useState<string | null>(null);
    
    const [uploadedItemImageUrl, setUploadedItemImageUrl] = useState<string | null>(null);
    const [uploadedItemImagePath, setUploadedItemImagePath] = useState<string | null>(null);
    
    const [uploadedDocumentImageUrl, setUploadedDocumentImageUrl] = useState<string | null>(null);
    const [uploadedDocumentImagePath, setUploadedDocumentImagePath] = useState<string | null>(null);
    
    const [items, setItems] = useState<QuickItem[]>([]);
    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<QuickItem | null>(null);
    
    const [isDirectAmount, setIsDirectAmount] = useState(false);
    const [directAmount, setDirectAmount] = useState(0);
    
    const [description, setDescription] = useState("");
    const [customerId, setCustomerId] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerAddress, setCustomerAddress] = useState('');
    const [jobType, setJobType] = useState<'Order' | 'Quote' | 'Rental'>('Order');
    const [jobDate, setJobDate] = useState(new Date().toISOString().split('T')[0]);
    const [jobDeadline, setJobDeadline] = useState(new Date(new Date().setDate(new Date().getDate() + 7)).toISOString().split('T')[0]);
    const [supplierId, setSupplierId] = useState('');
    const [supplierName, setSupplierName] = useState('');
    const [supplierAddress, setSupplierAddress] = useState('');
    const [jobAssociationId, setJobAssociationId] = useState("FOR_STOCK");
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
    const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);

    const [jobOrderNumber, setJobOrderNumber] = useState('');
    const [purchaseOrderNumber, setPurchaseOrderNumber] = useState('');


    const [isSaving, setIsSaving] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    
    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState('');
    const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
    
    const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
    const [newVendorName, setNewVendorName] = useState('');
    const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);
    
    const [jobOrderPopoverOpen, setJobOrderPopoverOpen] = useState(false);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);

    const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
    const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
    const [frameOrientation, setFrameOrientation] = useState<'landscape' | 'portrait'>('landscape');

    const streamRef = useRef<MediaStream | null>(null);
    
    const handleGenerateJobNumber = () => {
        const currentYear = new Date().getFullYear();
        const yearPrefix = `${currentYear}-JO-`;
        
        const currentYearNumbers = jobOrders
            .map(jo => jo.jobOrderNumber)
            .filter(num => num.startsWith(yearPrefix))
            .map(num => parseInt(num.substring(yearPrefix.length), 10))
            .filter(num => !isNaN(num));

        const maxNumber = currentYearNumbers.length > 0 ? Math.max(...currentYearNumbers) : 0;
        const nextNumber = maxNumber + 1;
        
        const nextJobOrderNumber = `${yearPrefix}${nextNumber.toString().padStart(3, '0')}`;
        setJobOrderNumber(nextJobOrderNumber);
    };

    const handleGeneratePurchaseNumber = () => {
        const currentYear = new Date().getFullYear();
        const yearPrefix = `PO-${currentYear}-`;
        
        const currentYearNumbers = requests
            .map(req => req.purchaseOrderNumber)
            .filter(num => num && num.startsWith(yearPrefix))
            .map(num => parseInt(num.substring(yearPrefix.length), 10))
            .filter(num => !isNaN(num));

        const maxNumber = currentYearNumbers.length > 0 ? Math.max(...currentYearNumbers) : 0;
        const nextNumber = maxNumber + 1;
        const nextPoNumber = `${yearPrefix}${nextNumber.toString().padStart(4, '0')}`;
        setPurchaseOrderNumber(nextPoNumber);
    };

    useEffect(() => {
        handleGenerateJobNumber();
        handleGeneratePurchaseNumber();
    }, [jobOrders.length, requests.length]);

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, []);

    useEffect(() => {
        const isCaptureStep = step === 2 || step === 3;
    
        const getCameraPermission = async () => {
          if (!isCaptureStep) {
              stopCamera();
              return;
          }
          try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('Camera not supported');
            }

            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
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

        getCameraPermission();

        return () => {
           stopCamera();
        };
    }, [step, toast, stopCamera, facingMode]);
    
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
                if (step === 2) setCapturedItemImage(dataUrl);
                else if (step === 3) setCapturedDocumentImage(dataUrl);
            }
        }
    };
    
    const handleRetake = () => {
        if (step === 2) {
            setCapturedItemImage(null);
            setUploadedItemImageUrl(null);
            setUploadedItemImagePath(null);
        } else if (step === 3) {
            setCapturedDocumentImage(null);
            setUploadedDocumentImageUrl(null);
            setUploadedDocumentImagePath(null);
        }
    };
    
    const handleUploadCapturedImage = async (stepToUpload: number) => {
        const dataUrl = stepToUpload === 2 ? capturedItemImage : capturedDocumentImage;
        const prefix = stepToUpload === 2 ? 'item_image' : 'document_image';

        if (!dataUrl || !loggedInUser?.businessId) {
            toast({ variant: 'destructive', title: 'Error', description: 'No image to upload.' });
            return;
        }

        setIsUploading(true);
        try {
            let finalPath = '';
            
            if (entryType === 'job') {
                const customerFolderName = (customerName || 'Anonymous').replace(/[^a-zA-Z0-9]/g, '_');
                finalPath = `${customerFolderName}/${jobOrderNumber}`;
            } else if (entryType === 'requisition' || entryType === 'stock') {
                const vendorFolderName = (supplierName || 'Anonymous').replace(/[^a-zA-Z0-9]/g, '_');
                finalPath = `${vendorFolderName}/${purchaseOrderNumber}`;
            }

            await createFolder(loggedInUser.businessId, finalPath);
            
            const fileName = `${prefix}-${Date.now()}.jpg`;
            const file = dataURLtoFile(dataUrl, fileName);
            const relativePath = `${finalPath}/${fileName}`;

            await uploadFile(loggedInUser.businessId, finalPath, file, setUploadProgress);
            const publicUrl = await getPublicUrl(loggedInUser.businessId, relativePath);

            if (stepToUpload === 2) {
                setUploadedItemImageUrl(publicUrl);
                setUploadedItemImagePath(relativePath);
            } else {
                setUploadedDocumentImageUrl(publicUrl);
                setUploadedDocumentImagePath(relativePath);
            }
            toast({ title: 'Upload Successful' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: error.message });
        } finally {
            setIsUploading(false);
            setUploadProgress(0);
        }
    };

    const handleOpenItemDialog = (item: QuickItem | null) => {
        setEditingItem(item ? { ...item } : { id: `item_${Date.now()}`, ...EMPTY_ITEM });
        setIsItemDialogOpen(true);
    };
    
    const handleSaveItem = () => {
        if (!editingItem) return;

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
      if (!loggedInUser?.businessId) return;
  
      setIsSaving(true);
  
      const finalItems = isDirectAmount
        ? [{ id: `item_${Date.now()}`, name: description || 'Direct Amount Entry', description: description || 'Direct Amount Entry', quantity: 1, price: directAmount }]
        : items;
  
      const totalCost = isDirectAmount ? directAmount : finalItems.reduce((acc, item) => acc + item.quantity * item.price, 0);
  
      try {
        if (entryType === 'stock') {
          for (const item of finalItems) {
            let catId = item.categoryId;
            if (!catId) {
                catId = inventoryCategories.find(c => c.name.toLowerCase().includes('uncategorized'))?.id || inventoryCategories[0]?.id || '';
            }

            const newItemId = doc(collection(db, 'inventory')).id;
            const itemData: Omit<InventoryItem, 'id'> = {
              name: item.name || 'Unnamed Item', quantity: item.quantity, price: item.price, inventoryCategoryId: catId,
              imageUrl: uploadedItemImageUrl, invoicePath: uploadedDocumentImagePath, businessId: loggedInUser!.businessId,
            };
            await addInventoryItem(itemData, newItemId);
  
            await addRequest({
              requestedById: loggedInUser!.id, date: new Date().toISOString(), status: 'Pending',
              items: [{ id: `item_${Date.now()}`, name: item.name || 'Unnamed Item', quantity: item.quantity, price: item.price, inventoryItemId: newItemId }],
              totalCost: item.price * item.quantity, description: `Quick Entry: ${item.name || 'Stock Item'}`, requestDocuments: getSelectedDocuments(),
              vendorName: supplierName, vendorId: supplierId, purchaseOrderNumber: purchaseOrderNumber,
            });
          }
          toast({ title: `${finalItems.length} Item(s) Saved to Inventory!` });
        } else if (entryType === 'job') {
          await addJobOrder({
            jobOrderNumber, customerId, customerName: customerName || 'Walk-in Customer', customerAddress: customerAddress || null, date: jobDate, deadline: jobDeadline,
            description: description || `Quick job entry for ${customerName || 'customer'}`,
            type: jobType, status: 'Not Started', paymentStatus: 'Unpaid', payments: [],
            items: finalItems.map(item => ({ ...item, serialNumber: 'N/A', remark: item.description, imageUrl: uploadedItemImageUrl })),
            requestDocuments: getSelectedDocuments(), finalCost: totalCost,
          });
          toast({ title: "Job Order Created!" });
        } else if (entryType === 'requisition') {
          await addRequest({
            purchaseOrderNumber: purchaseOrderNumber, requestedById: loggedInUser!.id, vendorId: supplierId, vendorName: supplierName || 'Unknown Vendor', vendorAddress: supplierAddress || null,
            assignedToIds: assigneeIds, jobOrderId: jobAssociationId, date: new Date().toISOString(), status: 'Pending',
            items: finalItems.map(item => ({ ...item, inventoryItemId: null, imageUrl: uploadedItemImageUrl })),
            totalCost: totalCost, description: description || `Quick Entry for ${finalItems.length} item(s)`,
            requestDocuments: getSelectedDocuments(), isStockRequisition: jobAssociationId === 'FOR_STOCK',
          });
          toast({ title: "Requisition Created!" });
        }
  
        router.push(entryType === 'stock' ? '/inventory' : entryType === 'job' ? '/job-orders' : '/requisitions');
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error Saving', description: error.message });
        setIsSaving(false);
      }
    };
    
    const getSelectedDocuments = (): DocumentReference[] => {
        const docs: DocumentReference[] = [];
        if (uploadedItemImagePath && selectedDocuments.includes(uploadedItemImagePath)) {
            docs.push({ path: uploadedItemImagePath, isPrivate: false });
        }
        if (uploadedDocumentImagePath && selectedDocuments.includes(uploadedDocumentImagePath)) {
            docs.push({ path: uploadedDocumentImagePath, isPrivate: false });
        }
        return docs;
    };

    const handlePreview = (url: string, name: string) => {
        setPreviewFile({ url, name, type: 'image/jpeg' });
        setIsPreviewDialogOpen(true);
    };

    const handleToggleDocumentSelection = (path: string) => {
        setSelectedDocuments(prev => 
            prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
        );
    };
    

    const nextStep = () => {
        setStep(prev => prev + 1);
    };

    const prevStep = () => {
        if (step > 0) setStep(prev => prev - 1);
    };

    const isNextDisabled = () => {
        return isUploading;
    };
    
    const getStepTitle = () => {
      switch(step) {
        case 0: return "Step 1: Select Entry Type";
        case 1: return "Step 2: Enter Details";
        case 2: return "Step 3: Capture Main Item/Material Image (Optional)";
        case 3: return `Step 4: Capture ${entryType === 'stock' ? 'Invoice' : entryType === 'job' ? 'Delivery Note' : 'Waybill'} (Optional)`;
        case 4: return "Step 5: Review and Confirm";
        default: return "";
      }
    };
    
    const getCapturedImage = () => {
        if (step === 2) return capturedItemImage;
        if (step === 3) return capturedDocumentImage;
        return null;
    };

    const getUploadedImageUrl = () => {
        if (step === 2) return uploadedItemImageUrl;
        if (step === 3) return uploadedDocumentImageUrl;
        return null;
    };

    const entryTypes = [
        { type: 'stock', label: 'New Stock Item', icon: Warehouse },
        { type: 'job', label: 'New Job Order', icon: Briefcase },
        { type: 'requisition', label: 'New Purchase', icon: ShoppingCart },
    ] as const;

    const handleExportTemplate = () => {
        const headers = ["Item Name", "Description", "Quantity", "Price"];
        const csv = Papa.unparse([headers]);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", "quick_add_items_template.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                try {
                    const newItems: QuickItem[] = results.data.map((row: any, index: number) => {
                        const name = row["Item Name"];
                        const description = row["Description"] || '';
                        const quantity = parseInt(row["Quantity"], 10);
                        const price = parseFloat(row["Price"]);

                        if (!name || isNaN(quantity) || isNaN(price)) {
                            throw new Error(`Row ${index + 2}: 'Item Name', 'Quantity', and 'Price' are required.`);
                        }

                        return { id: `item_${Date.now()}_${index}`, name, description, quantity, price };
                    });

                    setItems(prev => [...prev, ...newItems]);
                    toast({ title: "Import Successful", description: `${newItems.length} items have been added.` });
                    setIsItemDialogOpen(false);

                } catch (error: any) {
                    toast({ title: "Import Error", description: error.message, variant: "destructive" });
                }
            },
            error: (error: any) => {
                toast({ title: "Import Error", description: error.message, variant: "destructive" });
            }
        });

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleSaveNewCustomer = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const name = formData.get("name") as string;
        const email = formData.get("email") as string;
        const phone = formData.get("phone") as string;
        const address = formData.get("address") as string;

        if (!name) return;
        try {
            await addCustomer({ name, email, phone, address });
            setCustomerName(name);
            setCustomerAddress(address || '');
            setIsNewCustomerDialogOpen(false);
            setCustomerPopoverOpen(false);
            toast({ title: "Customer Created" });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    };

    const handleSaveNewVendor = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const name = formData.get("name") as string;
        const email = formData.get("email") as string;
        const phone = formData.get("phone") as string;
        const address = formData.get("address") as string;

        if (!name) return;
        try {
            await addSupplier({ name, email, phone, address });
            setSupplierName(name);
            setSupplierAddress(address || '');
            setIsNewVendorDialogOpen(false);
            setVendorPopoverOpen(false);
            toast({ title: "Supplier Created" });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    };


    return (
        <div className="space-y-8">
            <PageHeader title="Quick Book-In" description="Quickly record incoming items, new jobs, or stock purchases." />

            <div className="flex items-center justify-center space-x-2 mb-8">
                {[0,1,2,3,4].map(s => (
                    <React.Fragment key={s}>
                        <div className="flex items-center gap-2">
                            <span className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= s ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{s+1}</span>
                        </div>
                        {s < 4 && <div className={`flex-1 h-px ${step > s ? 'bg-primary' : 'bg-border'}`}></div>}
                    </React.Fragment>
                ))}
            </div>

            <Card>
                 <CardHeader>
                    <CardTitle className="text-xl">{getStepTitle()}</CardTitle>
                </CardHeader>
                <CardContent className="p-4 md:p-6 grid gap-6 md:grid-cols-2">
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
                        {(step === 2 || step === 3) && (
                            <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                               {hasCameraPermission === false && (
                                    <Alert variant="destructive">
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>
                                            Please allow camera access to use this feature.
                                        </AlertDescription>
                                    </Alert>
                                )}
                               <video ref={videoRef} className={`w-full h-full object-cover ${getUploadedImageUrl() || getCapturedImage() || hasCameraPermission === false ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                               <div className={cn("absolute border-2 border-dashed border-white/50 pointer-events-none", frameOrientation === 'landscape' ? 'w-[90%] h-[60%]' : 'h-[90%] w-[60%]' )} />
                               <canvas ref={canvasRef} className="hidden" />
                               {getUploadedImageUrl() ? <Image src={getUploadedImageUrl()!} alt="Uploaded" fill className="object-contain" /> : getCapturedImage() && <img src={getCapturedImage()!} alt="Captured" className="w-full h-full object-cover" />}
                               <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4">
                                   {!getCapturedImage() ? <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0" disabled={hasCameraPermission === false}><Camera className="h-8 w-8" /></Button> : <Button onClick={handleRetake} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" /> Retake</Button>}
                               </div>
                                <div className="absolute top-2 right-2 flex items-center gap-2">
                                    <Button variant="outline" size="sm" onClick={() => setFrameOrientation(p => p === 'landscape' ? 'portrait' : 'landscape')}>
                                        {frameOrientation === 'landscape' ? 'Portrait' : 'Landscape'}
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                                    >
                                        <RefreshCcw className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                        {(step === 2 || step === 3) && getCapturedImage() && !getUploadedImageUrl() && (
                            <div className="space-y-2">
                                <Button onClick={() => handleUploadCapturedImage(step)} className="w-full" disabled={isUploading}>
                                    {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
                                    Confirm & Upload
                                </Button>
                                {isUploading && <Progress value={uploadProgress} className="w-full" />}
                            </div>
                        )}
                    </div>

                    <div className="space-y-4">
                         {step === 1 ? (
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
                                                <div className="flex items-center gap-2">
                                                    <Input value={jobOrderNumber} onChange={e => setJobOrderNumber(e.target.value)} />
                                                    <Button type="button" variant="outline" size="icon" onClick={handleGenerateJobNumber}><RefreshCw className="h-4 w-4" /></Button>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Customer</Label>
                                            <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{customerName || "Select or create customer..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v, s) => v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewCustomerName} /><CommandList><CommandEmpty><Button variant="ghost" onClick={() => setIsNewCustomerDialogOpen(true)}>Create "{newCustomerName}"</Button></CommandEmpty><CommandGroup>{customers.map(c => <CommandItem key={c.id} value={c.name} onSelect={() => {setCustomerId(c.id); setCustomerName(c.name); setCustomerAddress(c.address || ''); setCustomerPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", customerId === c.id ? "opacity-100":"opacity-0")}/>{c.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Cust. Address</Label>
                                            <Textarea value={customerAddress} onChange={e => setCustomerAddress(e.target.value)} placeholder="Customer address..."/>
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
                                            <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{supplierName || "Select or create supplier..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(v,s)=>v.toLowerCase().includes(s.toLowerCase()) ? 1:0}><CommandInput onValueChange={setNewVendorName}/><CommandList><CommandEmpty><Button variant="ghost" onClick={()=>setIsNewVendorDialogOpen(true)}>Create "{newVendorName}"</Button></CommandEmpty><CommandGroup>{suppliers.map(s => <CommandItem key={s.id} value={s.name} onSelect={()=>{setSupplierId(s.id); setSupplierName(s.name); setSupplierAddress(s.address || ''); setVendorPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", supplierId === s.id ? "opacity-100":"opacity-0")}/>{s.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Vendor Address</Label>
                                            <Textarea value={supplierAddress} onChange={e => setSupplierAddress(e.target.value)} placeholder="Vendor address..."/>
                                        </div>
                                        {entryType === 'requisition' && (
                                            <>
                                                <div className="space-y-2">
                                                    <Label>Purchase No.</Label>
                                                    <div className="flex items-center gap-2">
                                                        <Input value={purchaseOrderNumber} onChange={e => setPurchaseOrderNumber(e.target.value)} />
                                                        <Button type="button" variant="outline" size="icon" onClick={handleGeneratePurchaseNumber}><RefreshCw className="h-4 w-4" /></Button>
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Job Association</Label>
                                                    <Popover open={jobOrderPopoverOpen} onOpenChange={setJobOrderPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{jobAssociationId === 'FOR_STOCK' ? 'For Stock' : jobAssociationId === 'GENERAL_EXPENSE' ? 'General Expense' : jobOrders.find(j => j.id === jobAssociationId)?.jobOrderNumber || "Select..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput placeholder="Search jobs..."/><CommandList><CommandEmpty>No jobs found.</CommandEmpty><CommandGroup><CommandItem onSelect={() => {setJobAssociationId('FOR_STOCK'); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === 'FOR_STOCK' ? "opacity-100":"opacity-0")}/>For Stock</CommandItem><CommandItem onSelect={() => {setJobAssociationId('GENERAL_EXPENSE'); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === 'GENERAL_EXPENSE' ? "opacity-100":"opacity-0")}/>General Expense</CommandItem>{jobOrders.map(j => <CommandItem key={j.id} value={j.jobOrderNumber} onSelect={() => {setJobAssociationId(j.id); setJobOrderPopoverOpen(false);}}><Check className={cn("mr-2 h-4 w-4", jobAssociationId === j.id ? "opacity-100":"opacity-0")}/>#{j.jobOrderNumber}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Assign To</Label>
                                                    <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{assigneeIds.length > 0 ? `${assigneeIds.length} user(s) selected` : "Select users for approval..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput/><CommandList><CommandEmpty>No users found.</CommandEmpty><CommandGroup>{users.map(u => <CommandItem key={u.id} onSelect={() => setAssigneeIds(p => p.includes(u.id) ? p.filter(id => id !== u.id) : [...p, u.id])}><Check className={cn("mr-2 h-4 w-4", assigneeIds.includes(u.id) ? "opacity-100":"opacity-0")}/>{u.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                                                </div>
                                            </>
                                        )}
                                        <div className="space-y-2">
                                            <Label>Description</Label>
                                            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Enter a brief purchase description..."/>
                                        </div>
                                    </>
                                )}
                               <div className="flex justify-between items-center pt-2">
                                    <h3 className="font-semibold">Items List</h3>
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center space-x-2">
                                            <Switch id="direct-amount-mode-quick" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                            <Label htmlFor="direct-amount-mode-quick" className="text-sm">Direct Amount</Label>
                                        </div>
                                        {!isDirectAmount && (
                                            <Button size="sm" variant="outline" onClick={() => handleOpenItemDialog(null)}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                {isDirectAmount ? (
                                    <div className="space-y-2 pt-2">
                                        <Label htmlFor="direct-amount-quick-input">Total Amount</Label>
                                        <Input
                                            id="direct-amount-quick-input"
                                            type="number"
                                            step="0.01"
                                            placeholder="Enter total amount"
                                            value={directAmount || ''}
                                            onChange={(e) => setDirectAmount(parseFloat(e.target.value) || 0)}
                                        />
                                    </div>
                                ) : (
                                    <div className="rounded-md border p-2 min-h-[150px] max-h-[250px] overflow-y-auto">
                                        {items.length > 0 ? (
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead>Item</TableHead>
                                                        <TableHead className="text-right">Qty</TableHead>
                                                        <TableHead className="text-right">Total</TableHead>
                                                        <TableHead className="w-20"></TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {items.map(item => (
                                                        <TableRow key={item.id}>
                                                            <TableCell className="font-medium truncate max-w-xs">{item.name}</TableCell>
                                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                                            <TableCell className="text-right">{currency}{(item.price * item.quantity).toFixed(2)}</TableCell>
                                                            <TableCell className="text-right">
                                                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4" /></Button>
                                                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        ) : (
                                            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                                                Click "Add Item" to start.
                                            </div>
                                        )}
                                    </div>
                                )}
                             </div>
                         ) : step === 4 ? (
                            <div className="space-y-6">
                                <div>
                                    <h3 className="font-semibold text-lg">Summary</h3>
                                    <p className="text-sm text-muted-foreground">Review the details before saving.</p>
                                </div>
                                <Separator/>
                                <div className="text-sm space-y-2">
                                    <div><span className="font-semibold">Entry Type:</span> <Badge>{entryType}</Badge></div>
                                    {entryType === 'job' && <div><span className="font-semibold">Customer:</span> {customerName}</div>}
                                    {(entryType === 'requisition' || entryType === 'stock') && <div><span className="font-semibold">Supplier:</span> {supplierName}</div>}
                                    <div><span className="font-semibold">Description:</span> {description}</div>
                                </div>
                                <Separator/>
                                <div>
                                    <h4 className="font-medium mb-2">Items</h4>
                                    <div className="border rounded-md max-h-48 overflow-y-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Item</TableHead>
                                                    <TableHead className="text-right">Details</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {items.map(item => (
                                                    <TableRow key={item.id}>
                                                        <TableCell>{item.name}</TableCell>
                                                        <TableCell className="text-right">{item.quantity} x {currency}{item.price.toFixed(2)}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                    <p className="text-right font-bold mt-2">Total: {currency}{items.reduce((acc, item) => acc + item.quantity * item.price, 0).toFixed(2)}</p>
                                </div>
                                <Separator/>
                                <div>
                                    <h4 className="font-medium mb-2">Attached Documents</h4>
                                    <div className="space-y-2">
                                        {uploadedItemImagePath && (
                                            <div className="flex items-center gap-2 justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Checkbox id="select-item-img" checked={selectedDocuments.includes(uploadedItemImagePath)} onCheckedChange={() => handleToggleDocumentSelection(uploadedItemImagePath)} />
                                                    <Label htmlFor="select-item-img" className="flex items-center gap-2 p-2 border rounded-md flex-1">
                                                        <Image src={uploadedItemImageUrl!} alt="Item Preview" width={40} height={40} className="object-cover rounded-sm"/>
                                                        <span className="text-xs truncate">Item Image</span>
                                                    </Label>
                                                </div>
                                                <Button variant="outline" size="sm" onClick={() => handlePreview(uploadedItemImageUrl!, 'Item Image')}><Eye className="mr-2 h-4 w-4"/>Preview</Button>
                                            </div>
                                        )}
                                        {uploadedDocumentImagePath && (
                                             <div className="flex items-center gap-2 justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Checkbox id="select-doc-img" checked={selectedDocuments.includes(uploadedDocumentImagePath)} onCheckedChange={() => handleToggleDocumentSelection(uploadedDocumentImagePath)} />
                                                    <Label htmlFor="select-doc-img" className="flex items-center gap-2 p-2 border rounded-md flex-1">
                                                        <Image src={uploadedDocumentImageUrl!} alt="Document Preview" width={40} height={40} className="object-cover rounded-sm"/>
                                                        <span className="text-xs truncate">Document Image</span>
                                                    </Label>
                                                </div>
                                                <Button variant="outline" size="sm" onClick={() => handlePreview(uploadedDocumentImageUrl!, 'Document Image')}><Eye className="mr-2 h-4 w-4"/>Preview</Button>
                                            </div>
                                        )}
                                        {!uploadedItemImageUrl && !uploadedDocumentImageUrl && (
                                            <p className="text-sm text-muted-foreground">No documents were uploaded.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                         ) : (
                            <div className="flex items-center justify-center h-full bg-muted/50 rounded-md text-muted-foreground text-center p-8">
                                {step === 0 ? "Select an entry type to begin." : "Complete previous steps to continue."}
                            </div>
                         )}
                    </div>
                </CardContent>
                <CardFooter className="p-4 md:p-6 border-t flex flex-row justify-between items-center">
                    <Button variant="outline" onClick={prevStep} disabled={step === 0 || isSaving || isUploading}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Previous
                    </Button>
                    <div>
                        {step < 4 && <Button onClick={nextStep} disabled={isNextDisabled()}>Next <ArrowRight className="ml-2 h-4 w-4" /></Button>}
                        {step === 4 && <Button size="lg" onClick={handleSave} disabled={isSaving || isUploading}>{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} {isSaving ? 'Saving...' : 'Save Entry'}</Button>}
                    </div>
                </CardFooter>
            </Card>

            {/* Add/Edit Item Dialog */}
            <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <div className="flex justify-between items-center">
                            <DialogTitle>{editingItem?.id.startsWith('item_') ? 'Add New Item' : 'Edit Item'}</DialogTitle>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleExportTemplate}><Download className="mr-2 h-4 w-4" /> Template</Button>
                                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Import className="mr-2 h-4 w-4" /> Import</Button>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                            </div>
                        </div>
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

            {/* Create New Customer Dialog */}
            <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
              <DialogContent>
                <form onSubmit={handleSaveNewCustomer}>
                  <DialogHeader>
                    <DialogTitle>Create New Customer</DialogTitle>
                    <DialogDescription>Add a new customer to your client base.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-name">Name</Label>
                        <Input id="new-customer-name" name="name" defaultValue={newCustomerName} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-email">Email</Label>
                        <Input id="new-customer-email" name="email" type="email" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-phone">Phone</Label>
                        <Input id="new-customer-phone" name="phone" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-address">Address</Label>
                        <Textarea id="new-customer-address" name="address" placeholder="Customer physical address..." />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" type="button" onClick={() => setIsNewCustomerDialogOpen(false)}>Cancel</Button>
                    <Button type="submit">Save Customer</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            {/* Create New Vendor Dialog */}
            <Dialog open={isNewVendorDialogOpen} onOpenChange={setIsNewVendorDialogOpen}>
              <DialogContent>
                <form onSubmit={handleSaveNewVendor}>
                  <DialogHeader>
                    <DialogTitle>Create New Supplier</DialogTitle>
                    <DialogDescription>Add a new supplier to your client base.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-name">Name</Label>
                        <Input id="new-vendor-name" name="name" defaultValue={newVendorName} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-email">Email</Label>
                        <Input id="new-vendor-email" name="email" type="email" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-phone">Phone</Label>
                        <Input id="new-vendor-phone" name="phone" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-address">Address</Label>
                        <Textarea id="new-vendor-address" name="address" placeholder="Vendor physical address..." />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" type="button" onClick={() => setIsNewVendorDialogOpen(false)}>Cancel</Button>
                    <Button type="submit">Save Supplier</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            {/* Preview Dialog */}
            <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{previewFile?.name}</DialogTitle>
                    </DialogHeader>
                    <div className="my-4">
                        {previewFile && <PreviewContent fileUrl={previewFile.url} fileType={previewFile.type} />}
                    </div>
                </DialogContent>
            </Dialog>

        </div>
    );
}
