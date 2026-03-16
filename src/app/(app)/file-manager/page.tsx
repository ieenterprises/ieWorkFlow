
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { MoreVertical, Folder, File as FileIconLucide, FolderPlus, UploadCloud, Home, ChevronRight, Download, Trash2, Edit, Copy, Move, ClipboardPaste, X, ExternalLink, Loader2, Search, Camera, RefreshCcw, CheckSquare, ListChecks } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, } from '@/components/ui/dropdown-menu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { FileItem, DocumentReference } from '@/lib/types';
import { formatBytes } from '@/lib/utils';
import { listItems, createFolder, uploadFile, deleteItem, getPublicUrl } from '@/lib/firebase-storage';
import FileIcon from '@/components/file-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useSettings } from '@/hooks/use-settings';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, setDoc, doc } from 'firebase/firestore';

const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) throw new Error('Invalid data URL');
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
    const isOfficeDoc = fileType.includes('officedocument') || fileType.includes('msword') || fileType.includes('mspowerpoint') || fileType.includes('msexcel') || fileType === 'application/pdf';

    if (fileType.startsWith('image/')) {
        return <img src={fileUrl} alt="File preview" className="max-w-full max-h-[80vh] mx-auto" />;
    }
    if (fileType.startsWith('video/')) {
        return <video controls src={fileUrl} className="w-full max-h-[80vh]" />;
    }
    if (fileType.startsWith('audio/')) {
        return <audio controls src={fileUrl} className="w-full" />;
    }
    if (isOfficeDoc) {
        const googleDocsUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
        return <iframe src={googleDocsUrl} className="w-full h-full border-0" title="Document Preview" />;
    }

    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <FileIconLucide className="h-16 w-16 text-muted-foreground mb-4" />
            <p className="text-lg font-semibold mb-4">Preview not available</p>
            <p className="text-muted-foreground mb-6">This file type cannot be previewed directly in the browser.</p>
            <Button asChild>
                <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Open in New Tab
                </a>
            </Button>
        </div>
    );
};

export default function FileManagerPage() {
    const { loggedInUser, loadingUser, users, addReminder } = useSettings();
    const isPrivileged = loggedInUser?.department === 'Owner' || loggedInUser?.department === 'Administrator' || loggedInUser?.department === 'Manager';
    const isStaff = loggedInUser?.department === 'Staff';

    const [activeTab, setActiveTab] = useState<'normal' | 'shelve'>(isStaff ? 'shelve' : 'normal');
    const [path, setPath] = useState<string>('');
    const [items, setItems] = useState<FileItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [createFolderName, setCreateFolderName] = useState('');
    const [uploadFiles, setUploadFiles] = useState<File[]>([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const [currentFileIndex, setCurrentFileIndex] = useState(0);

    const [selectedItems, setSelectedItems] = useState(new Set<string>());
    const [searchTerm, setSearchTerm] = useState('');

    const [dialogOpen, setDialogOpen] = useState<{ create?: boolean; upload?: boolean; preview?: boolean; }>({});
    const [previewFile, setPreviewFile] = useState<{ item: FileItem; url: string } | null>(null);

    const [shelveCompletions, setShelveCompletions] = useState<Record<string, any>>({});

    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    const businessId = loggedInUser?.businessId;
    
    // Camera states
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const effectivePath = useMemo(() => {
        if (activeTab === 'shelve') {
            return `shelve${path ? '/' + path : ''}`;
        }
        return path;
    }, [activeTab, path]);

    const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

    const fetchItems = useCallback(async () => {
        if (!businessId) return;
        setIsLoading(true);
        setError(null);
        try {
            let fetchedItems = await listItems(businessId, effectivePath);
            // In Normal tab root, hide the shelve folder to prevent overlap
            if (activeTab === 'normal' && path === '') {
                fetchedItems = fetchedItems.filter(item => item.name.toLowerCase() !== 'shelve');
            }
            setItems(fetchedItems);
        } catch (err: any) {
            setError(err.message);
            toast({ variant: 'destructive', title: 'Error fetching files', description: err.message });
        } finally {
            setIsLoading(false);
        }
    }, [effectivePath, activeTab, path, businessId, toast]);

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
        const startCamera = async () => {
            if (isCameraOpen) {
                stopCamera();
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
                    setHasCameraPermission(false);
                    toast({ title: "Camera Error", description: "Could not access camera.", variant: 'destructive'});
                }
            } else {
                stopCamera();
            }
        };
        startCamera();
    }, [isCameraOpen, facingMode, stopCamera, toast]);

    useEffect(() => {
        if (!loadingUser && businessId) {
            fetchItems();
        }
        return () => {
            stopCamera();
        };
    }, [fetchItems, loadingUser, businessId, stopCamera]);

    useEffect(() => {
        if (!businessId || activeTab !== 'shelve') return;
        const q = query(collection(db, 'shelve_completions'), where('businessId', '==', businessId));
        const unsub = onSnapshot(q, (snapshot) => {
            const comps: Record<string, any> = {};
            snapshot.docs.forEach(doc => {
                comps[doc.data().fileId] = doc.data();
            });
            setShelveCompletions(comps);
        });
        return () => unsub();
    }, [businessId, activeTab]);

    const handleTabChange = (val: string) => {
        setActiveTab(val as any);
        setPath('');
        setSelectedItems(new Set());
    };

    const handleCreateFolder = async () => {
        if (!createFolderName || !businessId) return;
        try {
            await createFolder(businessId, `${effectivePath ? effectivePath + '/' : ''}${createFolderName}`);
            toast({ title: 'Folder created', description: `Successfully created "${createFolderName}".` });
            setCreateFolderName('');
            setDialogOpen({ ...dialogOpen, create: false });
            fetchItems();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error creating folder', description: err.message });
        }
    };

    const handleUploadFiles = async () => {
        if (!uploadFiles || uploadFiles.length === 0 || !businessId) return;
        setIsUploading(true);
        setCurrentFileIndex(0);

        for (let i = 0; i < uploadFiles.length; i++) {
            const file = uploadFiles[i];
            setCurrentFileIndex(i);
            setUploadProgress(0);
            try {
                await uploadFile(
                    businessId,
                    effectivePath,
                    file,
                    (progress) => setUploadProgress(progress)
                );

                if (activeTab === 'shelve' && loggedInUser) {
                    const managers = users.filter(u => ['Owner', 'Administrator', 'Manager'].includes(u.department));
                    for (const m of managers) {
                        await addReminder({
                            assignedTo: m.id,
                            message: `New Shelve Document: ${file.name} (uploaded by ${loggedInUser.name})`,
                            dueDate: new Date().toISOString(),
                            status: 'Pending',
                            createdBy: loggedInUser.id,
                            createdAt: new Date().toISOString(),
                        });
                    }
                }

                toast({ title: `File ${i + 1}/${uploadFiles.length} uploaded` });
            } catch (err: any) {
                toast({ variant: 'destructive', title: `Error uploading ${file.name}`, description: err.message });
            }
        }

        setIsUploading(false);
        setUploadFiles([]);
        setDialogOpen({ ...dialogOpen, upload: false });
        fetchItems();
    };

    const handleDelete = async (item: FileItem) => {
        if (!businessId) return;
        try {
            await deleteItem(businessId, item, effectivePath);
            toast({ title: 'Item deleted' });
            fetchItems();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error deleting item', description: err.message });
        }
    };

    const handleBulkDelete = async () => {
        if (!businessId || selectedItems.size === 0) return;
        const itemsToDelete = items.filter(item => selectedItems.has(item.name));
        try {
            await Promise.all(itemsToDelete.map(item => deleteItem(businessId, item, effectivePath)));
            toast({ title: `${itemsToDelete.length} item(s) deleted`, variant: "destructive" });
            setSelectedItems(new Set());
            fetchItems();
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error deleting items', description: err.message });
        }
    };

    const handleItemClick = async (item: FileItem) => {
        if (item.type === 'folder') {
            setPath(`${path ? path + '/' : ''}${item.name}`);
        } else {
            await handlePreview(item);
        }
    };

    const handlePreview = async (item: FileItem) => {
        if (!businessId) return;
        try {
            const itemPath = `${effectivePath ? effectivePath + '/' : ''}${item.name}`;
            const url = await getPublicUrl(businessId, itemPath);
            setPreviewFile({ item, url });
            setDialogOpen({ ...dialogOpen, preview: true });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error showing preview', description: err.message });
        }
    };

    const handleDownload = async (item: FileItem) => {
        if (!businessId) return;
        try {
            const itemPath = `${effectivePath ? effectivePath + '/' : ''}${item.name}`;
            const url = await getPublicUrl(businessId, itemPath);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error getting file link', description: err.message });
        }
    };

    const handleMarkComplete = async (item: FileItem) => {
        if (!businessId || !loggedInUser) return;
        const fileId = `${effectivePath ? effectivePath + '/' : ''}${item.name}`;
        try {
            await setDoc(doc(db, 'shelve_completions', `${businessId}_${fileId.replace(/\//g, '_')}`), {
                businessId,
                fileId,
                completed: true,
                completedAt: new Date().toISOString(),
                completedBy: loggedInUser.name
            });
            toast({ title: "Marked as complete" });
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Error", description: e.message });
        }
    };
    
    const isNew = (timeCreated: string) => {
        if (!timeCreated) return false;
        const created = new Date(timeCreated).getTime();
        const now = new Date().getTime();
        const diff = now - created;
        return diff < 72 * 60 * 60 * 1000;
    };

    const handleSelectionChange = (itemName: string, isSelected: boolean) => {
        setSelectedItems(prev => {
            const newSelection = new Set(prev);
            if (isSelected) newSelection.add(itemName); else newSelection.delete(itemName);
            return newSelection;
        });
    };

    const handleSelectAll = (isChecked: boolean) => {
        if (isChecked) setSelectedItems(new Set(filteredAndSortedItems.map(item => item.name)));
        else setSelectedItems(new Set());
    };

    const handleOpenCapture = () => { setIsCameraOpen(true); setCapturedImage(null); };

    const handleSnap = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            const context = canvas.getContext('2d');
            if (context) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
                setCapturedImage(canvas.toDataURL('image/jpeg'));
                stopCamera();
            }
        }
    };

    const handleUseImage = () => {
        if (capturedImage) {
            const file = dataURLtoFile(capturedImage, `capture-${Date.now()}.jpg`);
            setUploadFiles(prev => [...prev, file]);
            setIsCameraOpen(false);
            setCapturedImage(null);
        }
    };

    const pathSegments = useMemo(() => {
        const segments = path.split('/').filter(Boolean);
        return segments.map((segment, index) => ({ name: segment, path: segments.slice(0, index + 1).join('/') }));
    }, [path]);

    const filteredAndSortedItems = useMemo(() => {
        const filtered = searchTerm
            ? items.filter(item => item.name.toLowerCase().includes(searchTerm.toLowerCase()))
            : items;

        return [...filtered].sort((a, b) => {
            if (a.type === 'folder' && b.type !== 'folder') return -1;
            if (a.type !== 'folder' && b.type === 'folder') return 1;
            return a.name.localeCompare(b.name);
        });
    }, [items, searchTerm]);

    const isAllSelected = filteredAndSortedItems.length > 0 && selectedItems.size === filteredAndSortedItems.length;
    const showLoading = isLoading || loadingUser;

    return (
        <div className="space-y-8">
            <PageHeader 
                title="File Manager" 
                description="Your organization's cloud storage powered by Firebase."
            >
                <div className="flex items-center gap-2">
                    {canBulkDelete && selectedItems.size > 0 && (
                        <Button onClick={handleBulkDelete} variant="destructive" size="sm">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete ({selectedItems.size})
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, create: true })} disabled={showLoading} size="sm"><FolderPlus className="mr-2 h-4 w-4" /> New Folder</Button>
                    <Button onClick={() => setDialogOpen({ ...dialogOpen, upload: true })} disabled={showLoading} size="sm"><UploadCloud className="mr-2 h-4 w-4" /> Upload</Button>
                </div>
            </PageHeader>

            <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
                {isPrivileged && !isStaff && (
                    <TabsList className="mb-4">
                        <TabsTrigger value="normal"><Folder className="h-4 w-4 mr-2"/> Files</TabsTrigger>
                        <TabsTrigger value="shelve"><ListChecks className="h-4 w-4 mr-2"/> Shelve</TabsTrigger>
                    </TabsList>
                )}

                <Card className="w-full shadow-lg flex-1 flex flex-col">
                    <CardContent className="flex-1 flex flex-col pt-6">
                        <div className="flex items-center justify-between gap-4 mb-4">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground overflow-x-auto whitespace-nowrap">
                                <button onClick={() => setPath('')} className="flex items-center gap-1 hover:text-primary" disabled={showLoading}><Home className="h-4 w-4" /></button>
                                {pathSegments.length > 0 && <ChevronRight className="h-4 w-4 flex-shrink-0" />}
                                {pathSegments.map((segment, index) => (
                                    <div key={segment.path} className="flex items-center gap-2">
                                        <button onClick={() => setPath(segment.path)} className="hover:text-primary" disabled={showLoading}>{segment.name}</button>
                                        {index < pathSegments.length - 1 && <ChevronRight className="h-4 w-4 flex-shrink-0" />}
                                    </div>
                                ))}
                            </div>
                            <div className="relative flex-1 sm:flex-auto max-w-sm">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search in folder..."
                                    className="pl-9"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="rounded-lg border flex-1 overflow-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        {canBulkDelete && (
                                            <TableHead className="w-12">
                                                <Checkbox
                                                    checked={isAllSelected}
                                                    onCheckedChange={(checked) => handleSelectAll(!!checked)}
                                                    aria-label="Select all"
                                                />
                                            </TableHead>
                                        )}
                                        <TableHead className="w-[40%]">Name</TableHead>
                                        <TableHead>Size</TableHead>
                                        <TableHead>Last Modified</TableHead>
                                        {activeTab === 'shelve' && <TableHead>Status</TableHead>}
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {showLoading ? (
                                        Array.from({ length: 5 }).map((_, i) => (
                                            <TableRow key={i}>
                                                {canBulkDelete && <TableCell><Skeleton className="h-5 w-5" /></TableCell>}
                                                <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                                                <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                                                <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                                                {activeTab === 'shelve' && <TableCell><Skeleton className="h-5 w-24" /></TableCell>}
                                                <TableCell><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                                            </TableRow>
                                        ))
                                    ) : filteredAndSortedItems.length > 0 ? (
                                        filteredAndSortedItems.map((item) => {
                                            const fileKey = `${effectivePath}/${item.name}`;
                                            const completion = shelveCompletions[fileKey];
                                            const isCompleted = completion?.completed;
                                            const newlyUploaded = item.type === 'file' && isNew(item.metadata.timeCreated);

                                            return (
                                                <TableRow key={item.name} data-state={selectedItems.has(item.name) && "selected"}>
                                                    {canBulkDelete && (
                                                        <TableCell>
                                                            <Checkbox
                                                                checked={selectedItems.has(item.name)}
                                                                onCheckedChange={(checked) => handleSelectionChange(item.name, !!checked)}
                                                                aria-label="Select row"
                                                            />
                                                        </TableCell>
                                                    )}
                                                    <TableCell className="font-medium flex items-center gap-2 cursor-pointer hover:text-primary" onClick={() => handleItemClick(item)}>
                                                        <FileIcon item={item} />
                                                        <span>{item.name}</span>
                                                    </TableCell>
                                                    <TableCell>{item.type === 'file' ? formatBytes(item.metadata.size) : '-'}</TableCell>
                                                    <TableCell>{new Date(item.metadata.updated || item.metadata.timeCreated).toLocaleDateString()}</TableCell>
                                                    
                                                    {activeTab === 'shelve' && (
                                                        <TableCell>
                                                            {item.type === 'file' && (
                                                                <div className="flex items-center gap-2">
                                                                    {isCompleted ? (
                                                                        <Badge variant="default">Completed</Badge>
                                                                    ) : (
                                                                        <>
                                                                            {newlyUploaded && <Badge variant="secondary" className="bg-blue-500 text-white animate-pulse">New</Badge>}
                                                                            {isPrivileged && (
                                                                                <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => handleMarkComplete(item)}>
                                                                                    <CheckSquare className="h-3.5 w-3.5 mr-1"/> Complete
                                                                                </Button>
                                                                            )}
                                                                        </>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </TableCell>
                                                    )}

                                                    <TableCell className="text-right">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                            <DropdownMenuContent>
                                                                {item.type === 'file' && <DropdownMenuItem onSelect={() => handlePreview(item)}><ExternalLink className="mr-2 h-4 w-4" /> Preview</DropdownMenuItem>}
                                                                {item.type === 'file' && <DropdownMenuItem onSelect={() => handleDownload(item)}><Download className="mr-2 h-4 w-4" /> Download</DropdownMenuItem>}
                                                                <DropdownMenuSeparator />
                                                                <AlertDialog>
                                                                    <AlertDialogTrigger asChild><DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive hover:!text-destructive focus:!text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem></AlertDialogTrigger>
                                                                    <AlertDialogContent>
                                                                        <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete "{item.name}".</AlertDialogDescription></AlertDialogHeader>
                                                                        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDelete(item)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                                                                    </AlertDialogContent>
                                                                </AlertDialog>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    ) : (
                                        <TableRow><TableCell colSpan={canBulkDelete ? 6 : 5} className="h-24 text-center text-muted-foreground">This folder is empty.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </Tabs>

            {/* Dialogs */}
            <Dialog open={dialogOpen.create} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, create: open })}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Create New Folder</DialogTitle></DialogHeader>
                    <div className="grid gap-4 py-4"><Input value={createFolderName} onChange={(e) => setCreateFolderName(e.target.value)} placeholder="Folder name" onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()} /></div>
                    <DialogFooter><Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, create: false })}>Cancel</Button><Button onClick={handleCreateFolder}>Create</Button></DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={dialogOpen.upload} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, upload: open })}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{isCameraOpen ? "Capture Document" : "Upload Files"}</DialogTitle>
                        {!isCameraOpen && <DialogDescription>Select one or more files to upload.</DialogDescription>}
                    </DialogHeader>
                    {isCameraOpen ? (
                        <div className="py-4 space-y-4">
                            <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                                {hasCameraPermission === false && (
                                    <Alert variant="destructive">
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>Please allow camera access.</AlertDescription>
                                    </Alert>
                                )}
                                <video ref={videoRef} className={`w-full h-full object-cover ${capturedImage || hasCameraPermission === false ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                                <div className="absolute inset-4 border-2 border-dashed border-white/50 pointer-events-none" />
                                <canvas ref={canvasRef} className="hidden" />
                                {capturedImage && <img src={capturedImage} alt="Captured" className="w-full h-full object-contain" />}
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="absolute top-2 right-2"
                                    onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                                >
                                    <RefreshCcw className="h-4 w-4" />
                                </Button>
                            </div>
                            <div className="flex justify-center gap-4">
                                {!capturedImage ? (
                                    <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0" disabled={hasCameraPermission === false}><Camera className="h-8 w-8" /></Button>
                                ) : (
                                    <>
                                        <Button onClick={() => setCapturedImage(null)} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" /> Retake</Button>
                                        <Button onClick={handleUseImage}>Use Image</Button>
                                    </>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="grid gap-4 py-4">
                            <Label htmlFor="file-upload">Files</Label>
                            <Input id="file-upload" type="file" multiple onChange={(e) => setUploadFiles(Array.from(e.target.files || []))} />
                            {isUploading && uploadFiles && (
                                <div className="space-y-2">
                                    <p className="text-sm text-muted-foreground">Uploading file {currentFileIndex + 1} of {uploadFiles.length}: "{uploadFiles[currentFileIndex].name}"</p>
                                    <Progress value={uploadProgress} />
                                </div>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                         {isCameraOpen ? (
                            <Button variant="outline" onClick={() => setIsCameraOpen(false)}>Back to Upload</Button>
                        ) : (
                            <>
                                <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, upload: false })}>Cancel</Button>
                                <Button variant="secondary" onClick={handleOpenCapture} disabled={isUploading}>
                                    <Camera className="mr-2 h-4 w-4" /> Quick Capture
                                </Button>
                                <Button onClick={handleUploadFiles} disabled={uploadFiles.length === 0 || isUploading}>
                                    {isUploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Uploading...</>) : 'Upload'}
                                </Button>
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={dialogOpen.preview} onOpenChange={(open) => { if (!open) { setPreviewFile(null); } setDialogOpen({ ...dialogOpen, preview: open }); }}>
                <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col">
                    {previewFile && (
                        <>
                            <DialogHeader>
                                <DialogTitle>{previewFile.item.name}</DialogTitle>
                                <DialogDescription>{previewFile.item.metadata.contentType} &middot; {formatBytes(previewFile.item.metadata.size)}</DialogDescription>
                            </DialogHeader>
                            <div className="mt-4 flex-1 overflow-auto"><PreviewContent fileUrl={previewFile.url} fileType={previewFile.item.metadata.contentType || ''} /></div>
                            <DialogFooter className="mt-4 flex-shrink-0"><Button onClick={() => handleDownload(previewFile.item)}><Download className="mr-2 h-4 w-4" />Download</Button><Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, preview: false })}>Close</Button></DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
