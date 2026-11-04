"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { MoreVertical, Folder, File as FileIconLucide, FileText, FolderPlus, UploadCloud, Home, ChevronRight, Download, Trash2, Edit, Copy, Move, ClipboardPaste, X, ExternalLink, Loader2, Search, Camera, RefreshCcw, CheckSquare, ListChecks, Settings2, PlusCircle, Tag, Plus, Check, Eye, Crop } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, } from '@/components/ui/dropdown-menu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { FileItem, DocumentReference, FileManagerTab, FileMetadataRecord } from '@/lib/types';
import { formatBytes } from '@/lib/utils';
import { listItems, createFolder, uploadFile, deleteItem, getPublicUrl, renameItem, moveItem, copyItem, listAllFolderPaths } from '@/lib/firebase-storage';
import { DEFAULT_FILE_TAGS, DEFAULT_TAG_TYPES, parseTag, formatTag, getFileMetadataMap, getAllOrganizationTags, updateFileTags, saveFileMetadata } from '@/lib/file-metadata-service';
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
import { hasActionPermission } from '@/lib/permissions';

import { CameraCaptureDialog } from '@/components/camera-capture-dialog';
import { ContractsSection } from './contracts-section';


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
    const { loggedInUser, loadingUser, users, addReminder, fileManagerTabs, setFileManagerTabs, departments } = useSettings();
    const isPrivileged = loggedInUser?.department === 'Owner' || loggedInUser?.department === 'Administrator' || loggedInUser?.department === 'Manager' || loggedInUser?.department === 'Workshop Manager' || loggedInUser?.department === 'Accountant';
    const isStaff = loggedInUser?.department === 'Staff';

    const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
    const canUploadFiles = useMemo(() => hasActionPermission(loggedInUser, 'UPLOAD_FILES', userRole), [loggedInUser, userRole]);
    const canDeleteFiles = useMemo(() => hasActionPermission(loggedInUser, 'DELETE_FILES', userRole) || Boolean(loggedInUser?.permissions?.includes('BULK_DELETE_RECORDS')), [loggedInUser, userRole]);
    const canDownloadFiles = useMemo(() => hasActionPermission(loggedInUser, 'DOWNLOAD_FILES', userRole), [loggedInUser, userRole]);

    // System defined tabs
    const systemTabs: FileManagerTab[] = [
        { id: 'files', name: 'Files', path: '' }
    ];

    // Merge system tabs with user tabs
    const allTabs = useMemo(() => {
        // Ensure Shelve exists if no tabs are found (initial state)
        if (fileManagerTabs.length === 0) {
            return [...systemTabs, { id: 'shelve', name: 'Shelve', path: 'shelve' }];
        }
        return [...systemTabs, ...fileManagerTabs];
    }, [fileManagerTabs]);

    const [activeTabId, setActiveTabId] = useState<string>(isStaff ? (allTabs[1]?.id || 'shelve') : 'files');
    const [path, setPath] = useState<string>('');
    const [items, setItems] = useState<FileItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [createFolderName, setCreateFolderName] = useState('');
    const [createFolderTags, setCreateFolderTags] = useState<string[]>([]);
    const [createFolderTagInput, setCreateFolderTagInput] = useState('');
    const [createFolderTagType, setCreateFolderTagType] = useState('Document');
    const [createFolderCustomTagType, setCreateFolderCustomTagType] = useState('');

    // Pre-upload renaming, tagging, and preview state
    const [stagedFiles, setStagedFiles] = useState<{ id: string; file: File; customName: string; tags: string[]; previewUrl?: string }[]>([]);
    const [uploadFiles, setUploadFiles] = useState<File[]>([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const [currentFileIndex, setCurrentFileIndex] = useState(0);
    const [stagedPreviewFile, setStagedPreviewFile] = useState<{ file: File; name: string; url: string; type: string; size: number } | null>(null);
    const [cropTargetFile, setCropTargetFile] = useState<{ id: string; file: File; customName: string; index: number; previewUrl?: string } | null>(null);

    // Staged files tag input state
    const [stagedTagTypes, setStagedTagTypes] = useState<Record<string, string>>({});
    const [stagedCustomTagTypes, setStagedCustomTagTypes] = useState<Record<string, string>>({});
    const [stagedTagInputs, setStagedTagInputs] = useState<Record<string, string>>({});

    // Tags & Filtering state
    const [metadataMap, setMetadataMap] = useState<Record<string, FileMetadataRecord>>({});
    const [orgTags, setOrgTags] = useState<string[]>(DEFAULT_FILE_TAGS);
    const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);

    // Manage tags dialog state
    const [itemToManageTags, setItemToManageTags] = useState<FileItem | null>(null);
    const [editingTags, setEditingTags] = useState<string[]>([]);
    const [editingTagInput, setEditingTagInput] = useState('');
    const [editingTagType, setEditingTagType] = useState('Document');
    const [editingCustomTagType, setEditingCustomTagType] = useState('');
    const [isSavingTags, setIsSavingTags] = useState(false);

    const [selectedItems, setSelectedItems] = useState(new Set<string>());
    const [searchTerm, setSearchTerm] = useState('');

    const [dialogOpen, setDialogOpen] = useState<{ create?: boolean; upload?: boolean; preview?: boolean; manageTabs?: boolean; addTab?: boolean; }>({});
    const [previewFile, setPreviewFile] = useState<{ item: FileItem; url: string } | null>(null);
    const [newTabName, setNewTabName] = useState('');

    const [shelveCompletions, setShelveCompletions] = useState<Record<string, any>>({});

    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    const businessId = loggedInUser?.businessId;
    
    // Top-level tab switcher (File Manager Tab vs Contract Tab)
    const [mainSection, setMainSection] = useState<'file-manager' | 'contracts'>('file-manager');

    // Camera state
    const [isCameraCaptureOpen, setIsCameraCaptureOpen] = useState(false);

    // Rename Dialog State
    const [itemToRename, setItemToRename] = useState<FileItem | null>(null);
    const [renameName, setRenameName] = useState('');
    const [isRenaming, setIsRenaming] = useState(false);

    // Move Dialog State
    const [itemToMove, setItemToMove] = useState<FileItem | null>(null);
    const [moveTargetFolder, setMoveTargetFolder] = useState('');
    const [isMoving, setIsMoving] = useState(false);

    // Copy Dialog State
    const [itemToCopy, setItemToCopy] = useState<FileItem | null>(null);
    const [copyTargetFolder, setCopyTargetFolder] = useState('');
    const [copyNewName, setCopyNewName] = useState('');
    const [isCopying, setIsCopying] = useState(false);

    // Folder listing for Move/Copy
    const [availableFolders, setAvailableFolders] = useState<string[]>([]);
    const [isLoadingFolders, setIsLoadingFolders] = useState(false);

    // Auto-navigate to folder or tab if passed via query param
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search);
            const queryTab = urlParams.get('tab');
            if (queryTab === 'contracts') {
                setMainSection('contracts');
            }
            const queryPath = urlParams.get('path');
            if (queryPath) {
                setMainSection('file-manager');
                setActiveTabId('files');
                setPath(queryPath);
            }
        }
    }, []);

    const currentTab = useMemo(() => allTabs.find(t => t.id === activeTabId) || allTabs[0], [allTabs, activeTabId]);

    const effectivePath = useMemo(() => {
        const tabPath = currentTab.path;
        if (tabPath) {
            return `${tabPath}${path ? '/' + path : ''}`;
        }
        return path;
    }, [currentTab, path]);

    const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

    const fetchItems = useCallback(async () => {
        if (!businessId) return;
        setIsLoading(true);
        setError(null);
        try {
            const [fetchedItems, metaMap, allTags] = await Promise.all([
                listItems(businessId, effectivePath),
                getFileMetadataMap(businessId),
                getAllOrganizationTags(businessId),
            ]);

            setMetadataMap(metaMap);
            setOrgTags(allTags);

            let processedItems = fetchedItems.map(item => {
                const itemFullPath = [effectivePath, item.name].filter(Boolean).join('/');
                const meta = metaMap[itemFullPath] || metaMap[item.name];
                return {
                    ...item,
                    tags: meta?.tags || [],
                    description: meta?.description,
                    linkedEntityType: meta?.linkedEntityType,
                    linkedEntityId: meta?.linkedEntityId,
                    linkedEntityName: meta?.linkedEntityName,
                };
            });

            // If in the root 'Files' tab, hide folders that belong to other tabs
            if (currentTab.id === 'files' && path === '') {
                const otherTabPaths = allTabs.filter(t => t.id !== 'files').map(t => t.path.toLowerCase());
                processedItems = processedItems.filter(item => !otherTabPaths.includes(item.name.toLowerCase()));
            }
            setItems(processedItems);
        } catch (err: any) {
              console.error("Application error:", err);
            setError(err.message);
            toast({ variant: 'destructive', title: 'Error fetching files', description: err.message });
        } finally {
            setIsLoading(false);
        }
    }, [effectivePath, currentTab, path, businessId, toast, allTabs]);


    useEffect(() => {
        if (!loadingUser && businessId) {
            fetchItems();
        }
    }, [fetchItems, loadingUser, businessId]);

    useEffect(() => {
        if (!businessId) return;
        const q = query(collection(db, 'shelve_completions'), where('businessId', '==', businessId));
        const unsub = onSnapshot(q, (snapshot) => {
            const comps: Record<string, any> = {};
            snapshot.docs.forEach(doc => {
                comps[doc.data().fileId] = doc.data();
            });
            setShelveCompletions(comps);
        });
        return () => unsub();
    }, [businessId]);

    const handleTabChange = (val: string) => {
        setActiveTabId(val);
        setPath('');
        setSelectedItems(new Set());
    };

    const handleCreateFolder = async () => {
        if (!createFolderName.trim() || !businessId) return;
        const folderNameClean = createFolderName.trim();
        try {
            const folderFullPath = `${effectivePath ? effectivePath + '/' : ''}${folderNameClean}`;
            await createFolder(businessId, folderFullPath);
            if (createFolderTags.length > 0) {
                await saveFileMetadata(businessId, folderFullPath, {
                    name: folderNameClean,
                    type: 'folder',
                    tags: createFolderTags,
                    user: loggedInUser ? { id: loggedInUser.id, name: loggedInUser.name } : null,
                });
            }
            toast({ title: 'Folder created', description: `Successfully created "${folderNameClean}".` });
            setCreateFolderName('');
            setCreateFolderTags([]);
            setCreateFolderTagInput('');
            setDialogOpen({ ...dialogOpen, create: false });
            fetchItems();
        } catch (err: any) {
              console.error("Application error:", err);
            toast({ variant: 'destructive', title: 'Error creating folder', description: err.message });
        }
    };

    const handleAddFilesToUpload = (newFiles: File[]) => {
        const newStaged = newFiles.map(f => ({
            id: `${f.name}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            file: f,
            customName: f.name,
            tags: [] as string[],
            previewUrl: URL.createObjectURL(f),
        }));
        setStagedFiles(prev => [...prev, ...newStaged]);
        setUploadFiles(prev => [...prev, ...newFiles]);
    };

    const handlePreviewStagedFile = (staged: { file: File; customName: string; previewUrl?: string }) => {
        const url = staged.previewUrl || URL.createObjectURL(staged.file);
        setStagedPreviewFile({
            file: staged.file,
            name: staged.customName || staged.file.name,
            url,
            type: staged.file.type || 'application/octet-stream',
            size: staged.file.size,
        });
    };

    const handleUploadFiles = async () => {
        if (!canUploadFiles) {
            toast({ variant: 'destructive', title: 'Permission Denied', description: 'Your role does not have permission to upload files.' });
            return;
        }

        // Use stagedFiles if available, fallback to uploadFiles
        const filesToProcess = stagedFiles.length > 0 
            ? stagedFiles 
            : uploadFiles.map(f => ({ id: f.name, file: f, customName: f.name, tags: [] as string[] }));

        if (filesToProcess.length === 0 || !businessId) return;
        setIsUploading(true);
        setCurrentFileIndex(0);

        for (let i = 0; i < filesToProcess.length; i++) {
            const staged = filesToProcess[i];
            setCurrentFileIndex(i);
            setUploadProgress(0);
            try {
                const finalName = staged.customName.trim() || staged.file.name;
                const fileToUpload = finalName !== staged.file.name
                    ? new File([staged.file], finalName, { type: staged.file.type })
                    : staged.file;

                await uploadFile(
                    businessId,
                    effectivePath,
                    fileToUpload,
                    (progress) => setUploadProgress(progress)
                );

                const uploadedFilePath = [effectivePath, fileToUpload.name].filter(Boolean).join('/');
                await saveFileMetadata(businessId, uploadedFilePath, {
                    name: fileToUpload.name,
                    type: 'file',
                    tags: staged.tags,
                    user: loggedInUser ? { id: loggedInUser.id, name: loggedInUser.name } : null,
                });

                // Any custom tab (not 'files') gets the notification logic
                if (currentTab.id !== 'files' && loggedInUser) {
                    const managers = users.filter(u => ['Owner', 'Administrator', 'Manager', 'Workshop Manager', 'Accountant'].includes(u.department));
                    for (const m of managers) {
                        await addReminder({
                            assignedTo: m.id,
                            message: `New Filing (${currentTab.name}): ${fileToUpload.name} (uploaded by ${loggedInUser.name})`,
                            dueDate: new Date().toISOString(),
                            status: 'Pending',
                            createdBy: loggedInUser.id,
                            createdAt: new Date().toISOString(),
                        });
                    }
                }

                toast({ title: `File ${i + 1}/${filesToProcess.length} uploaded` });
            } catch (err: any) {
                  console.error("Application error:", err);
                toast({ variant: 'destructive', title: `Error uploading ${staged.file.name}`, description: err.message });
            }
        }

        setIsUploading(false);
        setStagedFiles([]);
        setUploadFiles([]);
        setDialogOpen({ ...dialogOpen, upload: false });
        fetchItems();
    };

    const handleDelete = async (item: FileItem) => {
        if (!canDeleteFiles) {
            toast({ variant: 'destructive', title: 'Permission Denied', description: 'Your role does not have permission to delete files.' });
            return;
        }
        if (!businessId) return;
        try {
            await deleteItem(businessId, item, effectivePath);
            toast({ title: 'Item deleted' });
            fetchItems();
        } catch (err: any) {
              console.error("Application error:", err);
            toast({ variant: 'destructive', title: 'Error deleting item', description: err.message });
        }
    };

    const handleBulkDelete = async () => {
        if (!canDeleteFiles) {
            toast({ variant: 'destructive', title: 'Permission Denied', description: 'Your role does not have permission to delete files.' });
            return;
        }
        if (!businessId || selectedItems.size === 0) return;
        const itemsToDelete = items.filter(item => selectedItems.has(item.name));
        try {
            await Promise.all(itemsToDelete.map(item => deleteItem(businessId, item, effectivePath)));
            toast({ title: `${itemsToDelete.length} item(s) deleted`, variant: "destructive" });
            setSelectedItems(new Set());
            fetchItems();
        } catch (err: any) {
              console.error("Application error:", err);
            toast({ variant: 'destructive', title: 'Error deleting items', description: err.message });
        }
    };

    // Rename handlers
    const handleOpenRename = (item: FileItem) => {
        setItemToRename(item);
        setRenameName(item.name);
    };

    const handleConfirmRename = async () => {
        if (!itemToRename || !renameName.trim() || !businessId) return;
        if (renameName.trim() === itemToRename.name) {
            setItemToRename(null);
            return;
        }
        setIsRenaming(true);
        try {
            const oldPath = [effectivePath, itemToRename.name].filter(Boolean).join('/');
            const newPath = [effectivePath, renameName.trim()].filter(Boolean).join('/');
            await renameItem(businessId, itemToRename, renameName.trim(), effectivePath);

            // Transfer metadata if present
            const oldMeta = metadataMap[oldPath] || metadataMap[itemToRename.name];
            if (oldMeta) {
                await saveFileMetadata(businessId, newPath, {
                    name: renameName.trim(),
                    type: itemToRename.type,
                    tags: oldMeta.tags || [],
                    description: oldMeta.description,
                    linkedEntityType: oldMeta.linkedEntityType,
                    linkedEntityId: oldMeta.linkedEntityId,
                    linkedEntityName: oldMeta.linkedEntityName,
                    user: loggedInUser ? { id: loggedInUser.id, name: loggedInUser.name } : null,
                });
            }

            toast({ title: 'Item Renamed', description: `Successfully renamed to "${renameName.trim()}".` });
            setItemToRename(null);
            fetchItems();
        } catch (err: any) {
            console.error("Rename error:", err);
            toast({ variant: 'destructive', title: 'Rename Failed', description: err.message });
        } finally {
            setIsRenaming(false);
        }
    };

    // Manage Tags handlers
    const handleOpenManageTags = (item: FileItem) => {
        setItemToManageTags(item);
        setEditingTags([...(item.tags || [])]);
        setEditingTagInput('');
    };

    const handleSaveTags = async () => {
        if (!itemToManageTags || !businessId) return;
        setIsSavingTags(true);
        try {
            const itemFullPath = [effectivePath, itemToManageTags.name].filter(Boolean).join('/');
            await updateFileTags(
                businessId,
                itemFullPath,
                itemToManageTags.name,
                itemToManageTags.type,
                editingTags,
                loggedInUser ? { id: loggedInUser.id, name: loggedInUser.name } : null
            );
            toast({ title: 'Tags updated', description: `Tags saved for "${itemToManageTags.name}".` });
            setItemToManageTags(null);
            fetchItems();
        } catch (err: any) {
            console.error("Error saving tags:", err);
            toast({ variant: 'destructive', title: 'Error saving tags', description: err.message });
        } finally {
            setIsSavingTags(false);
        }
    };

    // Load folders for Move / Copy
    const loadFolders = async () => {
        if (!businessId) return;
        setIsLoadingFolders(true);
        try {
            const paths = await listAllFolderPaths(businessId);
            setAvailableFolders(paths);
        } catch (e) {
            console.error("Error loading folders:", e);
        } finally {
            setIsLoadingFolders(false);
        }
    };

    // Move handlers
    const handleOpenMove = async (item: FileItem) => {
        setItemToMove(item);
        setMoveTargetFolder(effectivePath || '');
        loadFolders();
    };

    const handleConfirmMove = async () => {
        if (!itemToMove || !businessId) return;
        if (moveTargetFolder === effectivePath) {
            toast({ title: 'Same Folder', description: 'Selected destination is the same as current location.' });
            setItemToMove(null);
            return;
        }
        setIsMoving(true);
        try {
            const fromPath = [effectivePath, itemToMove.name].filter(Boolean).join('/');
            const toPath = [moveTargetFolder, itemToMove.name].filter(Boolean).join('/');
            await moveItem(businessId, fromPath, toPath, itemToMove.type === 'folder');
            toast({ title: 'Item Moved', description: `Moved "${itemToMove.name}" to ${moveTargetFolder || 'Root'}.` });
            setItemToMove(null);
            fetchItems();
        } catch (err: any) {
            console.error("Move error:", err);
            toast({ variant: 'destructive', title: 'Move Failed', description: err.message });
        } finally {
            setIsMoving(false);
        }
    };

    // Copy handlers
    const handleOpenCopy = async (item: FileItem) => {
        setItemToCopy(item);
        setCopyTargetFolder(effectivePath || '');
        setCopyNewName(item.name);
        loadFolders();
    };

    const handleConfirmCopy = async () => {
        if (!itemToCopy || !businessId) return;
        setIsCopying(true);
        try {
            const fromPath = [effectivePath, itemToCopy.name].filter(Boolean).join('/');
            let destName = copyNewName.trim() || itemToCopy.name;
            if (copyTargetFolder === effectivePath && destName === itemToCopy.name) {
                const parts = destName.split('.');
                if (parts.length > 1) {
                    const ext = parts.pop();
                    destName = `${parts.join('.')}_copy.${ext}`;
                } else {
                    destName = `${destName}_copy`;
                }
            }
            const toPath = [copyTargetFolder, destName].filter(Boolean).join('/');
            await copyItem(businessId, fromPath, toPath, itemToCopy.type === 'folder');
            toast({ title: 'Item Copied', description: `Copied "${itemToCopy.name}" to ${copyTargetFolder || 'Root'}.` });
            setItemToCopy(null);
            fetchItems();
        } catch (err: any) {
            console.error("Copy error:", err);
            toast({ variant: 'destructive', title: 'Copy Failed', description: err.message });
        } finally {
            setIsCopying(false);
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
              console.error("Application error:", err);
            toast({ variant: 'destructive', title: 'Error showing preview', description: err.message });
        }
    };

    const handleDownload = async (item: FileItem) => {
        if (!canDownloadFiles) {
            toast({ variant: 'destructive', title: 'Permission Denied', description: 'Your role does not have permission to download files.' });
            return;
        }
        if (!businessId) return;
        try {
            const itemPath = `${effectivePath ? effectivePath + '/' : ''}${item.name}`;
            const url = await getPublicUrl(businessId, itemPath);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (err: any) {
              console.error("Application error:", err);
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
              console.error("Application error:", e);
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

    const handleCameraCapturedFile = (file: File) => {
        setIsCameraCaptureOpen(false);
        handleAddFilesToUpload([file]);
        setDialogOpen(prev => ({ ...prev, upload: true }));
        toast({ title: "Document Scanned", description: `"${file.name}" staged. You can rename and add tags before uploading.` });
    };

    const handleAddTab = () => {
        if (!newTabName.trim()) return;
        const id = newTabName.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const newTab: FileManagerTab = {
            id,
            name: newTabName.trim(),
            path: id
        };
        setFileManagerTabs(prev => [...prev, newTab]);
        setNewTabName('');
        setDialogOpen({ ...dialogOpen, addTab: false });
        toast({ title: 'Tab Added', description: `New filing area "${newTab.name}" is now available.` });
    };

    const handleDeleteTab = (tabId: string) => {
        if (tabId === 'files') return;
        setFileManagerTabs(prev => prev.filter(t => t.id !== tabId));
        if (activeTabId === tabId) {
            setActiveTabId('files');
        }
        toast({ title: 'Tab Removed', variant: 'destructive' });
    };

    const pathSegments = useMemo(() => {
        const segments = path.split('/').filter(Boolean);
        return segments.map((segment, index) => ({ name: segment, path: segments.slice(0, index + 1).join('/') }));
    }, [path]);

    const filteredAndSortedItems = useMemo(() => {
        let filtered = items;
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(item => 
                item.name.toLowerCase().includes(term) ||
                (item.tags || []).some(t => t.toLowerCase().includes(term))
            );
        }
        if (selectedTagFilter) {
            filtered = filtered.filter(item => (item.tags || []).includes(selectedTagFilter));
        }

        return [...filtered].sort((a, b) => {
            if (a.type === 'folder' && b.type !== 'folder') return -1;
            if (a.type !== 'folder' && b.type === 'folder') return 1;
            return a.name.localeCompare(b.name);
        });
    }, [items, searchTerm, selectedTagFilter]);

    const isAllSelected = filteredAndSortedItems.length > 0 && selectedItems.size === filteredAndSortedItems.length;
    const showLoading = isLoading || loadingUser;

    const visibleTabs = useMemo(() => {
        if (isStaff) {
            return allTabs.filter(t => t.id !== 'files');
        }
        return allTabs;
    }, [allTabs, isStaff]);

    return (
        <div className="space-y-6">
            <PageHeader 
                title={mainSection === 'file-manager' ? "File Manager" : "Contract Management"} 
                description={
                    mainSection === 'file-manager'
                        ? "Your organization's cloud storage powered by Firebase."
                        : "Track client contracts, agreements, validity periods, live countdowns, and document archives."
                }
            >
                {mainSection === 'file-manager' ? (
                    <div className="flex items-center gap-2">
                        {canBulkDelete && selectedItems.size > 0 && (
                            <Button onClick={handleBulkDelete} variant="destructive" size="sm">
                                <Trash2 className="mr-2 h-4 w-4" /> Delete ({selectedItems.size})
                            </Button>
                        )}
                        {isPrivileged && (
                            <Button variant="outline" size="sm" onClick={() => setDialogOpen({ ...dialogOpen, manageTabs: true })}>
                                <Settings2 className="mr-2 h-4 w-4" /> Manage Tabs
                            </Button>
                        )}
                        <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, create: true })} disabled={showLoading} size="sm"><FolderPlus className="mr-2 h-4 w-4" /> New Folder</Button>
                        <Button variant="outline" size="sm" onClick={() => setIsCameraCaptureOpen(true)} disabled={showLoading || !canUploadFiles} title="Scan Document with Camera (A4 Portrait / Landscape with perspective warp)">
                            <Camera className="mr-2 h-4 w-4" /> Snap / Scan
                        </Button>
                        <Button onClick={() => setDialogOpen({ ...dialogOpen, upload: true })} disabled={showLoading || !canUploadFiles} size="sm" title={!canUploadFiles ? "Permission required: Upload Files & Attachments" : "Upload"}><UploadCloud className="mr-2 h-4 w-4" /> Upload</Button>
                    </div>
                ) : null}
            </PageHeader>

            {/* Top-Level Tabs Switcher: File Manager Tab vs Contract Tab */}
            <Tabs value={mainSection} onValueChange={(val: any) => setMainSection(val)} className="w-full">
                <TabsList className="grid w-full max-w-md grid-cols-2 mb-6">
                    <TabsTrigger value="file-manager" className="flex items-center gap-2 text-sm font-semibold">
                        <Folder className="h-4 w-4" />
                        <span>File Manager</span>
                    </TabsTrigger>
                    <TabsTrigger value="contracts" className="flex items-center gap-2 text-sm font-semibold">
                        <FileText className="h-4 w-4" />
                        <span>Contracts</span>
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="file-manager" className="mt-0 space-y-6">
                    <Tabs value={activeTabId} onValueChange={handleTabChange} className="w-full">
                        <TabsList className="mb-4 overflow-x-auto h-auto flex flex-wrap justify-start">
                    {visibleTabs.map(tab => (
                        <TabsTrigger key={tab.id} value={tab.id} className="min-w-[100px]">
                            {tab.id === 'files' ? <Folder className="h-4 w-4 mr-2"/> : <ListChecks className="h-4 w-4 mr-2"/>}
                            {tab.name}
                        </TabsTrigger>
                    ))}
                </TabsList>

                <Card className="w-full shadow-lg flex-1 flex flex-col">
                    <CardContent className="flex-1 flex flex-col pt-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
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
                                    placeholder="Search in folder or #tag..."
                                    className="pl-9"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Quick Tag Filter Bar */}
                        {orgTags.length > 0 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-0.5 text-xs no-scrollbar mb-2 border-b border-border/40">
                                <span className="text-muted-foreground text-[11px] font-medium flex items-center gap-1 shrink-0">
                                    <Tag className="h-3 w-3 text-primary" /> Filter:
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedTagFilter(null)}
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors shrink-0 border ${
                                        selectedTagFilter === null
                                            ? 'bg-primary text-primary-foreground border-primary font-semibold'
                                            : 'bg-muted/60 text-muted-foreground hover:bg-muted border-transparent'
                                    }`}
                                >
                                    All
                                </button>
                                {orgTags.map((tag) => (
                                    <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setSelectedTagFilter(selectedTagFilter === tag ? null : tag)}
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors shrink-0 border ${
                                            selectedTagFilter === tag
                                                ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                                                : 'bg-muted/60 text-slate-700 dark:text-slate-300 hover:bg-muted border-transparent'
                                        }`}
                                    >
                                        #{tag}
                                    </button>
                                ))}
                            </div>
                        )}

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
                                        {currentTab.id !== 'files' && <TableHead>Status</TableHead>}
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
                                                {currentTab.id !== 'files' && <TableCell><Skeleton className="h-5 w-24" /></TableCell>}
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
                                                    <TableCell className="font-medium cursor-pointer hover:text-primary" onClick={() => handleItemClick(item)}>
                                                        <div className="flex items-center gap-2">
                                                            <FileIcon item={item} />
                                                            <span className="font-medium truncate max-w-xs">{item.name}</span>
                                                        </div>
                                                        {item.tags && item.tags.length > 0 && (
                                                            <div className="flex flex-wrap gap-1 mt-1 pl-6">
                                                                {item.tags.map((tag) => {
                                                                    const parsed = parseTag(tag);
                                                                    return (
                                                                        <Badge
                                                                            key={tag}
                                                                            variant="outline"
                                                                            className="text-[10px] py-0 px-1.5 h-4 bg-muted/60 text-slate-700 dark:text-slate-300 border-border/80 gap-1 font-normal"
                                                                        >
                                                                            {parsed.type ? (
                                                                                <>
                                                                                    <span className="font-semibold text-primary">{parsed.type}:</span>
                                                                                    <span>{parsed.name}</span>
                                                                                </>
                                                                            ) : (
                                                                                <span>#{parsed.name}</span>
                                                                            )}
                                                                        </Badge>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>{item.type === 'file' ? formatBytes(item.metadata.size) : '-'}</TableCell>
                                                    <TableCell>{new Date(item.metadata.updated || item.metadata.timeCreated).toLocaleDateString()}</TableCell>
                                                    
                                                    {currentTab.id !== 'files' && (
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
                                                                <DropdownMenuItem onSelect={() => handleOpenManageTags(item)}>
                                                                    <Tag className="mr-2 h-4 w-4" /> Manage Tags
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onSelect={() => handleOpenRename(item)}>
                                                                    <Edit className="mr-2 h-4 w-4" /> Rename
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onSelect={() => handleOpenCopy(item)}>
                                                                    <Copy className="mr-2 h-4 w-4" /> Copy to...
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onSelect={() => handleOpenMove(item)}>
                                                                    <Move className="mr-2 h-4 w-4" /> Move to...
                                                                </DropdownMenuItem>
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
        </TabsContent>

        <TabsContent value="contracts" className="mt-0">
            <ContractsSection businessId={businessId || ''} />
        </TabsContent>
    </Tabs>

            {/* Dialogs */}
            {/* Create Folder Dialog with Tags */}
            <Dialog open={dialogOpen.create} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, create: open })}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FolderPlus className="h-5 w-5 text-primary" />
                            Create New Folder
                        </DialogTitle>
                        <DialogDescription>
                            Create a new folder in {effectivePath ? `"${effectivePath}"` : 'the root directory'}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="folder-name-input" className="text-xs font-medium">Folder Name</Label>
                            <Input
                                id="folder-name-input"
                                value={createFolderName}
                                onChange={(e) => setCreateFolderName(e.target.value)}
                                placeholder="e.g. Invoices_2026 or Inspection_Reports"
                                onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                            />
                        </div>

                        {/* Folder Tags */}
                        <div className="space-y-2">
                            <Label className="text-xs font-medium flex items-center gap-1.5">
                                <Tag className="h-3.5 w-3.5 text-primary" />
                                Folder Tags (Optional)
                            </Label>
                            {createFolderTags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 p-2 rounded border bg-muted/30">
                                    {createFolderTags.map((tag) => {
                                        const parsed = parseTag(tag);
                                        return (
                                            <Badge key={tag} variant="secondary" className="gap-1 text-xs py-0.5 font-normal">
                                                {parsed.type ? (
                                                    <>
                                                        <span className="font-semibold text-primary">{parsed.type}:</span>
                                                        <span>{parsed.name}</span>
                                                    </>
                                                ) : (
                                                    <span>#{parsed.name}</span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setCreateFolderTags(prev => prev.filter(t => t !== tag))}
                                                    className="hover:text-destructive"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Quick Org Tag Suggestions */}
                            <div className="flex flex-wrap gap-1 pt-0.5">
                                {orgTags.slice(0, 8).map((preset) => {
                                    const isAdded = createFolderTags.includes(preset);
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => {
                                                if (isAdded) {
                                                    setCreateFolderTags(prev => prev.filter(t => t !== preset));
                                                } else {
                                                    setCreateFolderTags(prev => [...prev, preset]);
                                                }
                                            }}
                                            className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                                                isAdded
                                                    ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                                    : 'bg-muted/50 text-slate-700 dark:text-slate-300 hover:bg-muted border-transparent'
                                            }`}
                                        >
                                            {isAdded ? `✓ #${preset}` : `+ #${preset}`}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Tag Type + Custom Tag Input */}
                            <div className="space-y-1.5 pt-1">
                                <Label className="text-[11px] font-medium text-muted-foreground">Add Custom Tag with Type</Label>
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="col-span-1">
                                        <Select value={createFolderTagType} onValueChange={setCreateFolderTagType}>
                                            <SelectTrigger className="h-8 text-xs">
                                                <SelectValue placeholder="Tag Type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {DEFAULT_TAG_TYPES.map((type) => (
                                                    <SelectItem key={type} value={type} className="text-xs">
                                                        {type}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className={createFolderTagType === 'Custom' ? 'col-span-2 space-y-1.5' : 'col-span-2'}>
                                        {createFolderTagType === 'Custom' && (
                                            <Input
                                                value={createFolderCustomTagType}
                                                onChange={(e) => setCreateFolderCustomTagType(e.target.value)}
                                                placeholder="Custom type (e.g. Equipment)..."
                                                className="h-8 text-xs mb-1"
                                            />
                                        )}
                                        <div className="flex items-center gap-1.5">
                                            <Input
                                                value={createFolderTagInput}
                                                onChange={(e) => setCreateFolderTagInput(e.target.value)}
                                                placeholder="Tag name (any name you want)..."
                                                className="h-8 text-xs flex-1"
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        const effectiveType = createFolderTagType === 'Custom' ? createFolderCustomTagType.trim() : createFolderTagType;
                                                        const formatted = formatTag(createFolderTagInput, effectiveType);
                                                        if (formatted && !createFolderTags.includes(formatted)) {
                                                            setCreateFolderTags(prev => [...prev, formatted]);
                                                            setCreateFolderTagInput('');
                                                        }
                                                    }
                                                }}
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-2.5 text-xs"
                                                onClick={() => {
                                                    const effectiveType = createFolderTagType === 'Custom' ? createFolderCustomTagType.trim() : createFolderTagType;
                                                    const formatted = formatTag(createFolderTagInput, effectiveType);
                                                    if (formatted && !createFolderTags.includes(formatted)) {
                                                        setCreateFolderTags(prev => [...prev, formatted]);
                                                        setCreateFolderTagInput('');
                                                    }
                                                }}
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, create: false })}>Cancel</Button>
                        <Button onClick={handleCreateFolder} disabled={!createFolderName.trim()}>Create Folder</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Upload Dialog with Pre-upload Renaming & Tagging */}
            <Dialog open={dialogOpen.upload} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, upload: open })}>
                <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <UploadCloud className="h-5 w-5 text-primary" />
                            Upload Files & Documents
                        </DialogTitle>
                        <DialogDescription>
                            Select files from your device or scan with camera. You can rename files and assign tags before uploading.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-1">
                        <div className="space-y-2">
                            <Label htmlFor="file-upload">Choose Files</Label>
                            <Input 
                                id="file-upload" 
                                type="file" 
                                multiple 
                                onChange={(e) => {
                                    const files = Array.from(e.target.files || []);
                                    handleAddFilesToUpload(files);
                                }} 
                            />
                        </div>

                        {/* Quick Camera Scan Option */}
                        <div className="rounded-lg border border-dashed p-3 text-center bg-muted/30">
                            <p className="text-xs text-muted-foreground mb-2">Need to capture a physical document, waybill, or receipt?</p>
                            <Button 
                                type="button" 
                                variant="outline" 
                                size="sm" 
                                onClick={() => setIsCameraCaptureOpen(true)}
                                className="gap-2"
                            >
                                <Camera className="h-4 w-4 text-primary" />
                                <span>Scan with Camera (A4 Portrait / Landscape)</span>
                            </Button>
                        </div>

                        {/* Staged files preview list with Pre-upload Renaming and Tagging */}
                        {stagedFiles.length > 0 && (
                            <div className="space-y-3 border rounded-lg p-3 bg-muted/20">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-semibold text-foreground">
                                        Files Staged for Upload ({stagedFiles.length})
                                    </Label>
                                    <span className="text-[11px] text-muted-foreground">
                                        Rename or add tags to any file below
                                    </span>
                                </div>

                                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                                    {stagedFiles.map((staged, idx) => {
                                        const currentTagType = stagedTagTypes[staged.id] || 'Document';
                                        const currentCustomType = stagedCustomTagTypes[staged.id] || '';
                                        const currentInput = stagedTagInputs[staged.id] || '';

                                        const handleAddStagedTag = () => {
                                            const effectiveType = currentTagType === 'Custom' ? currentCustomType.trim() : currentTagType;
                                            const formatted = formatTag(currentInput, effectiveType);
                                            if (formatted && !staged.tags.includes(formatted)) {
                                                setStagedFiles(prev => prev.map((f, i) =>
                                                    i === idx ? { ...f, tags: [...f.tags, formatted] } : f
                                                ));
                                                setStagedTagInputs(prev => ({ ...prev, [staged.id]: '' }));
                                            }
                                        };

                                        return (
                                            <div key={staged.id} className="p-3 rounded-lg border bg-card space-y-2.5 shadow-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    {/* Thumbnail or Icon with Preview Click */}
                                                    <div 
                                                        className="relative cursor-pointer group shrink-0" 
                                                        onClick={() => handlePreviewStagedFile(staged)}
                                                        title="Click to preview file"
                                                    >
                                                        {staged.file.type.startsWith('image/') && staged.previewUrl ? (
                                                            <div className="relative h-10 w-10 rounded border overflow-hidden bg-muted">
                                                                <img
                                                                    src={staged.previewUrl}
                                                                    alt={staged.customName}
                                                                    className="h-full w-full object-cover group-hover:opacity-80 transition"
                                                                />
                                                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                                                    <Eye className="h-3.5 w-3.5 text-white" />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="h-10 w-10 rounded bg-muted/60 border flex items-center justify-center text-primary group-hover:bg-primary/10 transition">
                                                                <FileText className="h-5 w-5" />
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* File Name Input */}
                                                    <div className="flex-1 min-w-0">
                                                        <Input
                                                            value={staged.customName}
                                                            onChange={(e) => {
                                                                const newName = e.target.value;
                                                                setStagedFiles(prev => prev.map((f, i) => i === idx ? { ...f, customName: newName } : f));
                                                            }}
                                                            placeholder="File name"
                                                            className="h-8 text-xs font-medium"
                                                        />
                                                    </div>

                                                    <span className="text-[10px] text-muted-foreground shrink-0 hidden sm:inline">
                                                        {(staged.file.size / 1024).toFixed(0)} KB
                                                    </span>

                                                    {/* Preview Button */}
                                                    <Button 
                                                        type="button" 
                                                        variant="outline" 
                                                        size="sm" 
                                                        className="h-8 px-2 text-xs gap-1 shrink-0" 
                                                        onClick={() => handlePreviewStagedFile(staged)}
                                                    >
                                                        <Eye className="h-3.5 w-3.5 text-primary" />
                                                        <span className="hidden sm:inline">Preview</span>
                                                    </Button>

                                                    {/* Crop Button for Images */}
                                                    {staged.file.type.startsWith('image/') && (
                                                        <Button 
                                                            type="button" 
                                                            variant="outline" 
                                                            size="sm" 
                                                            className="h-8 px-2 text-xs gap-1 shrink-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 border-blue-200" 
                                                            onClick={() => setCropTargetFile({ ...staged, index: idx })}
                                                            title="Crop & deskew with Adobe Scan studio"
                                                        >
                                                            <Crop className="h-3.5 w-3.5" />
                                                            <span className="hidden sm:inline">Crop</span>
                                                        </Button>
                                                    )}

                                                    {/* Remove Button */}
                                                    <Button 
                                                        type="button" 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-7 w-7 text-destructive hover:bg-destructive/10 shrink-0" 
                                                        onClick={() => {
                                                            setStagedFiles(prev => prev.filter((_, i) => i !== idx));
                                                            setUploadFiles(prev => prev.filter((_, i) => i !== idx));
                                                        }}
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                </div>

                                                {/* Tags Section */}
                                                <div className="space-y-1.5 pl-1 sm:pl-12 pt-1 border-t border-border/50">
                                                    {/* Assigned Tags Badges */}
                                                    <div className="flex flex-wrap items-center gap-1">
                                                        <span className="text-[10px] text-muted-foreground mr-1 flex items-center gap-0.5">
                                                            <Tag className="h-2.5 w-2.5" /> Tags:
                                                        </span>
                                                        {staged.tags.length === 0 ? (
                                                            <span className="text-[10px] text-muted-foreground italic">None added</span>
                                                        ) : (
                                                            staged.tags.map((t) => {
                                                                const parsed = parseTag(t);
                                                                return (
                                                                    <Badge key={t} variant="secondary" className="text-[10px] py-0 px-1.5 h-4 gap-1 font-normal">
                                                                        {parsed.type ? (
                                                                            <>
                                                                                <span className="font-semibold text-primary">{parsed.type}:</span>
                                                                                <span>{parsed.name}</span>
                                                                            </>
                                                                        ) : (
                                                                            <span>#{parsed.name}</span>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setStagedFiles(prev => prev.map((f, i) => 
                                                                                    i === idx ? { ...f, tags: f.tags.filter(tag => tag !== t) } : f
                                                                                ));
                                                                            }}
                                                                            className="hover:text-destructive"
                                                                        >
                                                                            <X className="h-2.5 w-2.5" />
                                                                        </button>
                                                                    </Badge>
                                                                );
                                                            })
                                                        )}
                                                    </div>

                                                    {/* Preset Tag Suggestions */}
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {orgTags.slice(0, 6).map((preset) => {
                                                            const isSelected = staged.tags.includes(preset);
                                                            return (
                                                                <button
                                                                    key={preset}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setStagedFiles(prev => prev.map((f, i) => {
                                                                            if (i !== idx) return f;
                                                                            const newTags = isSelected 
                                                                                ? f.tags.filter(tag => tag !== preset) 
                                                                                : [...f.tags, preset];
                                                                            return { ...f, tags: newTags };
                                                                        }));
                                                                    }}
                                                                    className={`text-[9.5px] px-1.5 py-0.5 rounded border transition-colors ${
                                                                        isSelected
                                                                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                                                            : 'bg-muted/40 hover:bg-muted text-muted-foreground border-transparent'
                                                                    }`}
                                                                >
                                                                    {isSelected ? `✓ ${preset}` : `+ ${preset}`}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>

                                                    {/* Tag Type Selector + Custom Name Input */}
                                                    <div className="pt-1">
                                                        <div className="flex flex-col sm:flex-row gap-1.5 items-stretch sm:items-center">
                                                            <div className="w-full sm:w-32 shrink-0">
                                                                <Select 
                                                                    value={currentTagType} 
                                                                    onValueChange={(val) => setStagedTagTypes(prev => ({ ...prev, [staged.id]: val }))}
                                                                >
                                                                    <SelectTrigger className="h-7 text-[11px]">
                                                                        <SelectValue placeholder="Tag Type" />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        {DEFAULT_TAG_TYPES.map((type) => (
                                                                            <SelectItem key={type} value={type} className="text-xs">
                                                                                {type}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                            {currentTagType === 'Custom' && (
                                                                <Input
                                                                    value={currentCustomType}
                                                                    onChange={(e) => setStagedCustomTagTypes(prev => ({ ...prev, [staged.id]: e.target.value }))}
                                                                    placeholder="Custom type..."
                                                                    className="h-7 text-xs w-full sm:w-28 shrink-0"
                                                                />
                                                            )}
                                                            <div className="flex items-center gap-1 flex-1">
                                                                <Input
                                                                    value={currentInput}
                                                                    onChange={(e) => setStagedTagInputs(prev => ({ ...prev, [staged.id]: e.target.value }))}
                                                                    placeholder="Tag name (any name you want)..."
                                                                    className="h-7 text-xs flex-1"
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') {
                                                                            e.preventDefault();
                                                                            handleAddStagedTag();
                                                                        }
                                                                    }}
                                                                />
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-7 px-2 text-xs"
                                                                    onClick={handleAddStagedTag}
                                                                >
                                                                    <Plus className="h-3 w-3" />
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {isUploading && stagedFiles.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-xs text-muted-foreground">
                                    Uploading file {currentFileIndex + 1} of {stagedFiles.length}: "{stagedFiles[currentFileIndex]?.customName}"
                                </p>
                                <Progress value={uploadProgress} />
                            </div>
                        )}
                    </div>
                    <DialogFooter className="mt-2">
                        <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, upload: false })} disabled={isUploading}>
                            Cancel
                        </Button>
                        <Button onClick={handleUploadFiles} disabled={stagedFiles.length === 0 || isUploading}>
                            {isUploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Uploading...</>) : `Upload (${stagedFiles.length})`}
                        </Button>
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

            {/* Pre-Upload Staged File Preview Dialog */}
            <Dialog open={Boolean(stagedPreviewFile)} onOpenChange={(open) => { if (!open) setStagedPreviewFile(null); }}>
                <DialogContent className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col p-4 sm:p-6">
                    {stagedPreviewFile && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2 text-base truncate">
                                    <Eye className="h-4 w-4 text-primary shrink-0" />
                                    <span>Pre-Upload Preview: {stagedPreviewFile.name}</span>
                                </DialogTitle>
                                <DialogDescription className="text-xs">
                                    {stagedPreviewFile.type} &middot; {formatBytes(stagedPreviewFile.size)} &middot; Ready to upload
                                </DialogDescription>
                            </DialogHeader>
                            <div className="flex-1 overflow-auto my-3 p-2 bg-muted/20 rounded-md border flex items-center justify-center min-h-[300px]">
                                {stagedPreviewFile.type.startsWith('image/') ? (
                                    <img 
                                        src={stagedPreviewFile.url} 
                                        alt={stagedPreviewFile.name} 
                                        className="max-h-[65vh] max-w-full object-contain rounded"
                                    />
                                ) : stagedPreviewFile.type === 'application/pdf' ? (
                                    <iframe 
                                        src={stagedPreviewFile.url} 
                                        title={stagedPreviewFile.name} 
                                        className="w-full h-[65vh] rounded border-0"
                                    />
                                ) : (
                                    <div className="text-center py-10 space-y-3">
                                        <FileText className="h-16 w-16 mx-auto text-muted-foreground/60" />
                                        <p className="text-sm font-medium">{stagedPreviewFile.name}</p>
                                        <p className="text-xs text-muted-foreground">Standard preview not supported directly in-browser for this file type.</p>
                                        <Button asChild variant="outline" size="sm">
                                            <a href={stagedPreviewFile.url} target="_blank" rel="noreferrer">
                                                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                                                Open in Tab
                                            </a>
                                        </Button>
                                    </div>
                                )}
                            </div>
                            <DialogFooter className="flex items-center justify-between sm:justify-between">
                                {stagedPreviewFile.type.startsWith('image/') ? (
                                    <Button
                                        size="sm"
                                        className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
                                        onClick={() => {
                                            const idx = stagedFiles.findIndex(f => f.customName === stagedPreviewFile.name || f.file.name === stagedPreviewFile.name);
                                            if (idx !== -1) {
                                                const matched = stagedFiles[idx];
                                                setStagedPreviewFile(null);
                                                setCropTargetFile({ ...matched, index: idx });
                                            }
                                        }}
                                    >
                                        <Crop className="h-3.5 w-3.5" />
                                        <span>Crop / Deskew</span>
                                    </Button>
                                ) : <div />}
                                <Button variant="outline" size="sm" onClick={() => setStagedPreviewFile(null)}>
                                    Close Preview
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Manage Tabs Dialog */}
            <Dialog open={dialogOpen.manageTabs} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, manageTabs: open })}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Manage Filing Tabs</DialogTitle>
                        <DialogDescription>Add or remove manual filing areas.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <Button className="w-full" onClick={() => setDialogOpen({ ...dialogOpen, addTab: true, manageTabs: false })}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add New Filing Tab
                        </Button>
                        <div className="space-y-2">
                            {allTabs.map(tab => (
                                <div key={tab.id} className="flex items-center justify-between p-2 rounded-md bg-secondary/50">
                                    <div className="flex items-center gap-2">
                                        {tab.id === 'files' ? <Folder className="h-4 w-4" /> : <ListChecks className="h-4 w-4" />}
                                        <span className="font-medium">{tab.name}</span>
                                        {tab.id === 'files' && <Badge variant="outline" className="text-[10px]">System</Badge>}
                                    </div>
                                    {tab.id !== 'files' && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Delete Tab?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Are you sure you want to remove the "{tab.name}" tab? This will hide the tab but will NOT delete any files stored in the cloud.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleDeleteTab(tab.id)} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={dialogOpen.addTab} onOpenChange={(open) => setDialogOpen({ ...dialogOpen, addTab: open })}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Add New Filing Tab</DialogTitle></DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label>Tab Name</Label>
                            <Input 
                                placeholder="e.g., Workshop B, Incoming Logs" 
                                value={newTabName} 
                                onChange={(e) => setNewTabName(e.target.value)} 
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen({ ...dialogOpen, addTab: false, manageTabs: true })}>Cancel</Button>
                        <Button onClick={handleAddTab} disabled={!newTabName.trim()}>Add Tab</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <CameraCaptureDialog
                open={isCameraCaptureOpen || Boolean(cropTargetFile)}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsCameraCaptureOpen(false);
                        setCropTargetFile(null);
                    }
                }}
                title={cropTargetFile ? "Crop & Deskew Document" : "Capture & Scan Document"}
                description={cropTargetFile ? "Drag the 4 corner pins with live zoom loupe to crop & deskew." : "Position the document within the A4 guide, snap, crop/warp perspective, and apply document enhancements."}
                initialImage={cropTargetFile ? (cropTargetFile.previewUrl || URL.createObjectURL(cropTargetFile.file)) : null}
                initialFileName={cropTargetFile?.customName}
                onCapture={(file) => {
                    if (cropTargetFile) {
                        const targetIdx = cropTargetFile.index;
                        const newPreview = URL.createObjectURL(file);
                        setStagedFiles(prev => prev.map((f, i) => i === targetIdx ? { ...f, file, previewUrl: newPreview } : f));
                        setUploadFiles(prev => prev.map((f, i) => i === targetIdx ? file : f));
                        setCropTargetFile(null);
                    } else {
                        handleCameraCapturedFile(file);
                    }
                }}
            />

            {/* Rename Dialog */}
            <Dialog open={Boolean(itemToRename)} onOpenChange={(open) => { if (!open) setItemToRename(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Edit className="h-4 w-4 text-primary" />
                            Rename {itemToRename?.type === 'folder' ? 'Folder' : 'File'}
                        </DialogTitle>
                        <DialogDescription>
                            Enter a new name for "{itemToRename?.name}".
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-3">
                        <Label htmlFor="rename-input" className="text-xs">New Name</Label>
                        <Input
                            id="rename-input"
                            value={renameName}
                            onChange={(e) => setRenameName(e.target.value)}
                            className="mt-1.5 text-xs h-9"
                            onKeyDown={(e) => e.key === 'Enter' && handleConfirmRename()}
                            autoFocus
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setItemToRename(null)} disabled={isRenaming}>
                            Cancel
                        </Button>
                        <Button size="sm" onClick={handleConfirmRename} disabled={!renameName.trim() || isRenaming}>
                            {isRenaming ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                            {isRenaming ? 'Renaming...' : 'Rename'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Manage Tags Dialog for Existing Files / Folders */}
            <Dialog open={Boolean(itemToManageTags)} onOpenChange={(open) => { if (!open) setItemToManageTags(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Tag className="h-4 w-4 text-primary" />
                            Manage Tags for {itemToManageTags?.type === 'folder' ? 'Folder' : 'File'}
                        </DialogTitle>
                        <DialogDescription className="truncate">
                            Assign or update tags for "{itemToManageTags?.name}".
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-3">
                        {/* Current Tags */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Assigned Tags</Label>
                            {editingTags.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic">No tags assigned yet.</p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5 p-2 rounded border bg-muted/30">
                                    {editingTags.map((tag) => {
                                        const parsed = parseTag(tag);
                                        return (
                                            <Badge key={tag} variant="secondary" className="gap-1 text-xs py-0.5 font-normal">
                                                {parsed.type ? (
                                                    <>
                                                        <span className="font-semibold text-primary">{parsed.type}:</span>
                                                        <span>{parsed.name}</span>
                                                    </>
                                                ) : (
                                                    <span>#{parsed.name}</span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingTags(prev => prev.filter(t => t !== tag))}
                                                    className="hover:text-destructive"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Popular / Org Tags */}
                        <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">Quick Suggestions</Label>
                            <div className="flex flex-wrap gap-1.5">
                                {orgTags.map((preset) => {
                                    const isAdded = editingTags.includes(preset);
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => {
                                                if (isAdded) {
                                                    setEditingTags(prev => prev.filter(t => t !== preset));
                                                } else {
                                                    setEditingTags(prev => [...prev, preset]);
                                                }
                                            }}
                                            className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${
                                                isAdded
                                                    ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                                                    : 'bg-muted/50 text-slate-700 dark:text-slate-300 hover:bg-muted border-transparent'
                                            }`}
                                        >
                                            {isAdded ? `✓ #${preset}` : `+ #${preset}`}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Add Custom Tag with Type */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium">Add Tag with Type</Label>
                            <div className="space-y-2">
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="col-span-1">
                                        <Select value={editingTagType} onValueChange={setEditingTagType}>
                                            <SelectTrigger className="h-8 text-xs">
                                                <SelectValue placeholder="Tag Type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {DEFAULT_TAG_TYPES.map((type) => (
                                                    <SelectItem key={type} value={type} className="text-xs">
                                                        {type}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className={editingTagType === 'Custom' ? 'col-span-2 space-y-1.5' : 'col-span-2'}>
                                        {editingTagType === 'Custom' && (
                                            <Input
                                                value={editingCustomTagType}
                                                onChange={(e) => setEditingCustomTagType(e.target.value)}
                                                placeholder="Custom type (e.g. Equipment)..."
                                                className="h-8 text-xs mb-1"
                                            />
                                        )}
                                        <div className="flex items-center gap-1.5">
                                            <Input
                                                value={editingTagInput}
                                                onChange={(e) => setEditingTagInput(e.target.value)}
                                                placeholder="Tag name (any name you want)..."
                                                className="h-8 text-xs flex-1"
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        const effectiveType = editingTagType === 'Custom' ? editingCustomTagType.trim() : editingTagType;
                                                        const formatted = formatTag(editingTagInput, effectiveType);
                                                        if (formatted && !editingTags.includes(formatted)) {
                                                            setEditingTags(prev => [...prev, formatted]);
                                                            setEditingTagInput('');
                                                        }
                                                    }
                                                }}
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="h-8 px-3 text-xs"
                                                onClick={() => {
                                                    const effectiveType = editingTagType === 'Custom' ? editingCustomTagType.trim() : editingTagType;
                                                    const formatted = formatTag(editingTagInput, effectiveType);
                                                    if (formatted && !editingTags.includes(formatted)) {
                                                        setEditingTags(prev => [...prev, formatted]);
                                                        setEditingTagInput('');
                                                    }
                                                }}
                                            >
                                                Add
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setItemToManageTags(null)}
                            disabled={isSavingTags}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            onClick={handleSaveTags}
                            disabled={isSavingTags}
                        >
                            {isSavingTags ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : 'Save Tags'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Move Dialog */}
            <Dialog open={Boolean(itemToMove)} onOpenChange={(open) => { if (!open) setItemToMove(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Move className="h-4 w-4 text-primary" />
                            Move {itemToMove?.type === 'folder' ? 'Folder' : 'File'}
                        </DialogTitle>
                        <DialogDescription>
                            Select the destination folder for "{itemToMove?.name}".
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-3 space-y-3">
                        <div className="text-xs">
                            <span className="text-muted-foreground">Current Location: </span>
                            <span className="font-mono font-medium">{effectivePath || 'Root (/)'}</span>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs">Destination Folder</Label>
                            <Select value={moveTargetFolder} onValueChange={setMoveTargetFolder}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="Select target folder..." />
                                </SelectTrigger>
                                <SelectContent className="max-h-60">
                                    <SelectItem value=" ">📁 Root / Home (/)</SelectItem>
                                    {allTabs.filter(t => t.id !== 'files').map(tab => (
                                        <SelectItem key={tab.id} value={tab.path}>
                                            📂 {tab.name} ({tab.path})
                                        </SelectItem>
                                    ))}
                                    {availableFolders.map(folder => (
                                        <SelectItem key={folder} value={folder}>
                                            📁 /{folder}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {isLoadingFolders && (
                                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                                    <Loader2 className="h-3 w-3 animate-spin" /> Loading folder tree...
                                </p>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setItemToMove(null)} disabled={isMoving}>
                            Cancel
                        </Button>
                        <Button size="sm" onClick={handleConfirmMove} disabled={isMoving}>
                            {isMoving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                            {isMoving ? 'Moving...' : 'Move Here'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Copy Dialog */}
            <Dialog open={Boolean(itemToCopy)} onOpenChange={(open) => { if (!open) setItemToCopy(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Copy className="h-4 w-4 text-primary" />
                            Copy {itemToCopy?.type === 'folder' ? 'Folder' : 'File'}
                        </DialogTitle>
                        <DialogDescription>
                            Select destination folder and name for the copy of "{itemToCopy?.name}".
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-3 space-y-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs">Destination Folder</Label>
                            <Select value={copyTargetFolder} onValueChange={setCopyTargetFolder}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="Select target folder..." />
                                </SelectTrigger>
                                <SelectContent className="max-h-60">
                                    <SelectItem value=" ">📁 Root / Home (/)</SelectItem>
                                    {allTabs.filter(t => t.id !== 'files').map(tab => (
                                        <SelectItem key={tab.id} value={tab.path}>
                                            📂 {tab.name} ({tab.path})
                                        </SelectItem>
                                    ))}
                                    {availableFolders.map(folder => (
                                        <SelectItem key={folder} value={folder}>
                                            📁 /{folder}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="copy-name" className="text-xs">Copy Name</Label>
                            <Input
                                id="copy-name"
                                value={copyNewName}
                                onChange={(e) => setCopyNewName(e.target.value)}
                                className="text-xs h-9"
                                placeholder="Enter name for the copy..."
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setItemToCopy(null)} disabled={isCopying}>
                            Cancel
                        </Button>
                        <Button size="sm" onClick={handleConfirmCopy} disabled={!copyNewName.trim() || isCopying}>
                            {isCopying ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                            {isCopying ? 'Copying...' : 'Copy Here'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
