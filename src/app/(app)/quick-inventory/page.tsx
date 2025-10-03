
"use client";

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Camera, RefreshCcw, Save, Loader2, Image as ImageIcon } from 'lucide-react';
import { doc, setDoc, collection, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { InventoryItem, Request } from '@/lib/types';

export default function QuickInventoryPage() {
    const { inventoryCategories, loggedInUser } = useSettings();
    const router = useRouter();
    const { toast } = useToast();

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    
    const [name, setName] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [unitPrice, setUnitPrice] = useState(0);
    const [totalPrice, setTotalPrice] = useState(0);

    const [isSaving, setIsSaving] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);

    useEffect(() => {
        const getCameraPermission = async () => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                setHasCameraPermission(false);
                toast({
                    variant: 'destructive',
                    title: 'Camera Not Supported',
                    description: 'Your browser does not support camera access.',
                });
                return;
            }

            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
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
            // Cleanup: stop video stream when component unmounts
            if (videoRef.current && videoRef.current.srcObject) {
                const stream = videoRef.current.srcObject as MediaStream;
                stream.getTracks().forEach(track => track.stop());
            }
        };
    }, [toast]);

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
                setCapturedImage(dataUrl);
            }
        }
    };
    
    const handleRetake = () => {
        setCapturedImage(null);
    };

    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newQuantity = parseInt(e.target.value, 10) || 0;
        setQuantity(newQuantity);
        setTotalPrice(newQuantity * unitPrice);
    };

    const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newUnitPrice = parseFloat(e.target.value) || 0;
        setUnitPrice(newUnitPrice);
        setTotalPrice(quantity * newUnitPrice);
    };

    const handleTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newTotalPrice = parseFloat(e.target.value) || 0;
        setTotalPrice(newTotalPrice);
        if (quantity > 0) {
            setUnitPrice(parseFloat((newTotalPrice / quantity).toFixed(2)));
        }
    };

    const handleSave = async () => {
        if (!capturedImage || !name || !categoryId || !loggedInUser?.businessId) {
            toast({ variant: 'destructive', title: 'Missing Information', description: 'Please capture an image and fill out all fields.' });
            return;
        }

        setIsSaving(true);
        
        try {
            // Convert data URL to Blob
            const response = await fetch(capturedImage);
            const blob = await response.blob();
            const newItemId = doc(collection(db, 'inventory')).id;
            const fileName = `quick-inventory-${newItemId}.jpg`;
            const imageFile = new File([blob], fileName, { type: 'image/jpeg' });

            // Upload image
            const filePath = `inventory_images/${newItemId}/${imageFile.name}`;
            await uploadFile(loggedInUser.businessId, `inventory_images/${newItemId}`, imageFile, setUploadProgress);
            const imageUrl = await getPublicUrl(loggedInUser.businessId, filePath);

            // Save inventory item
            const itemData: Omit<InventoryItem, 'id'> = {
                name,
                quantity,
                price: unitPrice,
                inventoryCategoryId: categoryId,
                imageUrl,
                businessId: loggedInUser.businessId,
            };

            await setDoc(doc(db, 'inventory', newItemId), itemData);
            toast({ title: "Item Saved!", description: `${name} has been added to your inventory.` });

             // Auto-generate a requisition
            const requisitionData: Omit<Request, 'id' | 'businessId'> = {
                requestedById: loggedInUser.id,
                date: new Date().toISOString(),
                status: 'Pending',
                items: [{
                    id: `item_${Date.now()}`,
                    name: itemData.name,
                    quantity: itemData.quantity,
                    price: itemData.price,
                    inventoryItemId: newItemId
                }],
                totalCost: itemData.quantity * itemData.price,
                description: `Auto-generated from Quick Add for new stock item: ${itemData.name}`
            };
            await addDoc(collection(db, 'requests'), {...requisitionData, businessId: loggedInUser.businessId });
            toast({ title: "Requisition Created", description: "An automatic purchase requisition has been recorded." });

            router.push('/inventory');

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error Saving Item', description: error.message });
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-8">
            <PageHeader title="Quick Inventory Add" description="Use your camera to quickly add new items to your stock." />

            <Card>
                <CardContent className="p-4 md:p-6 grid gap-6 md:grid-cols-2">
                    <div className="space-y-4">
                        <CardTitle>1. Capture Image</CardTitle>
                        <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                            {hasCameraPermission === false && (
                                <Alert variant="destructive">
                                    <AlertTitle>Camera Access Required</AlertTitle>
                                    <AlertDescription>Please allow camera access to use this feature.</AlertDescription>
                                </Alert>
                            )}
                            {hasCameraPermission && (
                                <>
                                    <video ref={videoRef} className={`w-full h-full object-cover ${capturedImage ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                                    <canvas ref={canvasRef} className="hidden" />
                                    {capturedImage && (
                                        <img src={capturedImage} alt="Captured item" className="w-full h-full object-cover" />
                                    )}
                                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4">
                                        {!capturedImage ? (
                                            <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0">
                                                <Camera className="h-8 w-8" />
                                            </Button>
                                        ) : (
                                            <Button onClick={handleRetake} variant="secondary">
                                                <RefreshCcw className="mr-2 h-4 w-4" /> Retake
                                            </Button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                         {isSaving && <Progress value={uploadProgress} className="mt-2" />}
                    </div>

                    <div className="space-y-4">
                        <CardTitle>2. Enter Details</CardTitle>
                        <div className="space-y-4" style={{ opacity: capturedImage ? 1 : 0.5, pointerEvents: capturedImage ? 'auto' : 'none' }}>
                            <div className="space-y-2">
                                <Label htmlFor="name">Item Name</Label>
                                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Stainless Steel Pipe" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="category">Category</Label>
                                <Select value={categoryId} onValueChange={setCategoryId}>
                                    <SelectTrigger id="category">
                                        <SelectValue placeholder="Select a category..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {inventoryCategories.map(cat => (
                                            <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                             <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="quantity">Quantity</Label>
                                    <Input id="quantity" type="number" value={quantity} onChange={handleQuantityChange} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="unit-price">Unit Price</Label>
                                    <Input id="unit-price" type="number" step="0.01" value={unitPrice} onChange={handleUnitPriceChange} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="total-price">Total Price</Label>
                                    <Input id="total-price" type="number" step="0.01" value={totalPrice} onChange={handleTotalPriceChange} />
                                </div>
                            </div>
                        </div>
                    </div>
                </CardContent>
                <CardHeader className="p-4 md:p-6 border-t">
                     <Button size="lg" onClick={handleSave} disabled={!capturedImage || isSaving}>
                        {isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving Item...</> : <><Save className="mr-2 h-4 w-4" /> Save to Inventory</>}
                    </Button>
                </CardHeader>
            </Card>
        </div>
    );
}
