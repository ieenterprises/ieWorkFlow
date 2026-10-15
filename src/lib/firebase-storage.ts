

import { getStorage, ref, listAll, uploadBytesResumable, getDownloadURL, deleteObject, getMetadata, updateMetadata, UploadTask } from "firebase/storage";
import { app } from "./firebase";
import { FileItem } from "./types";

const storage = getStorage(app);

// Helper to list all items recursively in a "folder"
async function listAllRecursive(folderRef: any): Promise<any[]> {
    const res = await listAll(folderRef);
    let items = res.items;

    for (const folder of res.prefixes) {
        const subItems = await listAllRecursive(folder);
        items.push(...subItems);
    }
    return items;
}

// 1. List items in a specific path (can be scoped to folders only)
export async function listItems(businessId: string, path: string, type: 'all' | 'folders' | 'files' = 'all'): Promise<FileItem[]> {
    const fullPath = [businessId, path].filter(Boolean).join('/');
    const listRef = ref(storage, fullPath);

    try {
        const res = await listAll(listRef);
        let files: FileItem[] = [];
        if (type === 'all' || type === 'files') {
            const itemsPromises = res.items.map(async (itemRef) => {
                const metadata = await getMetadata(itemRef);
                return {
                    name: itemRef.name,
                    type: 'file',
                    metadata: {
                        size: metadata.size,
                        contentType: metadata.contentType,
                        updated: metadata.updated,
                        timeCreated: metadata.timeCreated,
                    }
                } as FileItem;
            });
            files = await Promise.all(itemsPromises);
        }

        let folders: FileItem[] = [];
        if (type === 'all' || type === 'folders') {
            const folderPromises = res.prefixes.map(async (folderRef) => {
                return {
                    name: folderRef.name,
                    type: 'folder',
                    metadata: {
                        size: 0,
                        contentType: 'inode/directory',
                        updated: new Date().toISOString(),
                        timeCreated: new Date().toISOString(),
                    }
                } as FileItem;
            });
            folders = await Promise.all(folderPromises);
        }
        
        return [...folders, ...files].filter(item => !item.name.endsWith('.emptyFolderPlaceholder'));

    } catch (error) {
        console.error("Error listing files:", error);
        return [];
    }
}


// 2. Create a new folder (now handles nested paths)
export async function createFolder(businessId: string, path: string) {
    if (!path.endsWith('/')) {
        path += '/';
    }
    const fullPath = `${businessId}/${path}.emptyFolderPlaceholder`;
    const folderRef = ref(storage, fullPath);
    await uploadBytesResumable(folderRef, new Blob(['']));
}

// 3. Upload a file
export function uploadFile(
    businessId: string,
    path: string,
    file: File,
    onProgress: (progress: number) => void
): Promise<void> {
    return new Promise((resolve, reject) => {
        // Corrected path construction
        const fullPath = `${businessId}/${path}/${file.name}`;
        const storageRef = ref(storage, fullPath);
        const uploadTask: UploadTask = uploadBytesResumable(storageRef, file);

        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                onProgress(progress);
            },
            (error) => {
                console.error("Upload failed:", error);
                reject(new Error("Could not upload file."));
            },
            () => {
                resolve();
            }
        );
    });
}

// 4. Delete an item (file or folder)
export async function deleteItem(businessId: string, item: FileItem, currentPath: string) {
    const itemPath = [businessId, currentPath, item.name].filter(Boolean).join('/');
    const itemRef = ref(storage, itemPath);

    if (item.type === 'folder') {
        const allItemsInFolder = await listAllRecursive(itemRef);
        const deletePromises = allItemsInFolder.map(fileRef => deleteObject(fileRef));
        // Also delete the placeholder if it exists (for empty folders)
        const placeholderRef = ref(storage, `${itemPath}/.emptyFolderPlaceholder`);
        deletePromises.push(deleteObject(placeholderRef).catch(() => {})); // Ignore error if it doesn't exist
        
        await Promise.all(deletePromises);
    } else {
        await deleteObject(itemRef);
    }
}

// New function to delete a folder and all its contents by path
export async function deleteFolderRecursive(businessId: string, folderPath: string) {
    const fullPath = `${businessId}/${folderPath}`;
    const folderRef = ref(storage, fullPath);

    try {
        const allItemsInFolder = await listAllRecursive(folderRef);
        const deletePromises = allItemsInFolder.map(fileRef => deleteObject(fileRef));
        
        // Also try to delete the placeholder for the folder itself
        const placeholderRef = ref(storage, `${fullPath}/.emptyFolderPlaceholder`);
        deletePromises.push(deleteObject(placeholderRef).catch(() => {}));

        await Promise.all(deletePromises);
    } catch (error) {
        console.error(`Error deleting folder ${folderPath}:`, error);
        // We don't re-throw here to allow the primary operation (e.g., DB delete) to succeed
    }
}


// Helper to copy a single file
async function copyFile(fromRef: any, toRef: any) {
    const [downloadUrl, meta] = await Promise.all([
        getDownloadURL(fromRef),
        getMetadata(fromRef).catch(() => null)
    ]);
    // Fetch the file as a blob
    const response = await fetch(downloadUrl);
    const blob = await response.blob();
    // Upload the blob to the new location preserving contentType
    const customMetadata = meta?.contentType ? { contentType: meta.contentType } : undefined;
    await uploadBytesResumable(toRef, blob, customMetadata);
}

// 5. Rename an item
export async function renameItem(businessId: string, item: FileItem, newName: string, currentPath: string) {
    const fromPath = [currentPath, item.name].filter(Boolean).join('/');
    const toPath = [currentPath, newName].filter(Boolean).join('/');
    await moveItem(businessId, fromPath, toPath, item.type === 'folder');
}


// 6. Get public URL for a file
export async function getPublicUrl(businessId: string, path: string): Promise<string> {
    if (!path) return "";
    if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:") || path.startsWith("blob:")) {
        return path;
    }
    const cleanPath = path.startsWith(`${businessId}/`) ? path.slice(businessId.length + 1) : path;
    const fullPath = `${businessId}/${cleanPath}`;
    const fileRef = ref(storage, fullPath);
    return getDownloadURL(fileRef);
}


// 7. Move an item
export async function moveItem(businessId: string, fromPath: string, toPath: string, isFolder: boolean) {
    const cleanFrom = fromPath.startsWith(`${businessId}/`) ? fromPath : [businessId, fromPath].filter(Boolean).join('/');
    const cleanTo = toPath.startsWith(`${businessId}/`) ? toPath : [businessId, toPath].filter(Boolean).join('/');
    const fromRef = ref(storage, cleanFrom);
    
    if (!isFolder) {
        const toRef = ref(storage, cleanTo);
        await copyFile(fromRef, toRef);
        await deleteObject(fromRef);
    } else {
        const allFiles = await listAllRecursive(fromRef);
        // Also handle the placeholder for potentially empty folders
        const placeholderRef = ref(storage, `${cleanFrom}/.emptyFolderPlaceholder`);
        try {
            await getMetadata(placeholderRef);
            allFiles.push(placeholderRef);
        } catch(e) { /* placeholder doesn't exist, that's fine */ }


        for (const fileRef of allFiles) {
            const relativePath = fileRef.fullPath.substring(fromRef.fullPath.length);
            const newPath = `${cleanTo}${relativePath}`;
            const newFileRef = ref(storage, newPath);
            await copyFile(fileRef, newFileRef);
            await deleteObject(fileRef);
        }
    }
}

// 8. Copy an item
export async function copyItem(businessId: string, fromPath: string, toPath: string, isFolder: boolean) {
    const cleanFrom = fromPath.startsWith(`${businessId}/`) ? fromPath : [businessId, fromPath].filter(Boolean).join('/');
    const cleanTo = toPath.startsWith(`${businessId}/`) ? toPath : [businessId, toPath].filter(Boolean).join('/');
    const fromRef = ref(storage, cleanFrom);

    if (!isFolder) {
        const toRef = ref(storage, cleanTo);
        await copyFile(fromRef, toRef);
    } else {
        const allFiles = await listAllRecursive(fromRef);
         // Also handle the placeholder for potentially empty folders
        const placeholderRef = ref(storage, `${cleanFrom}/.emptyFolderPlaceholder`);
        try {
            await getMetadata(placeholderRef);
            allFiles.push(placeholderRef);
        } catch(e) { /* placeholder doesn't exist */ }

        for (const fileRef of allFiles) {
            const relativePath = fileRef.fullPath.substring(fromRef.fullPath.length);
            const newPath = `${cleanTo}${relativePath}`;
            const newFileRef = ref(storage, newPath);
            await copyFile(fileRef, newFileRef);
        }
    }
}

// 9. Copy file from URL into a target folder
export async function copyUrlFileToFolder(
    businessId: string,
    url: string,
    targetFolderPath: string,
    fileName: string
): Promise<{ path: string; url: string }> {
    const cleanFolder = targetFolderPath.replace(/^\/+|\/+$/g, '');
    const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fullPath = `${businessId}/${cleanFolder}/${cleanFileName}`;
    const targetRef = ref(storage, fullPath);

    const response = await fetch(url);
    const blob = await response.blob();
    await uploadBytesResumable(targetRef, blob);
    const downloadUrl = await getDownloadURL(targetRef);

    return {
        path: `${cleanFolder}/${cleanFileName}`,
        url: downloadUrl
    };
}

// 10. List all folder paths recursively for folder selection
export async function listAllFolderPaths(businessId: string, currentPath: string = ''): Promise<string[]> {
    const fullPath = [businessId, currentPath].filter(Boolean).join('/');
    const folderRef = ref(storage, fullPath);
    try {
        const res = await listAll(folderRef);
        const folderPaths: string[] = [];
        for (const prefix of res.prefixes) {
            const folderName = prefix.name;
            const subPath = currentPath ? `${currentPath}/${folderName}` : folderName;
            folderPaths.push(subPath);
            const nested = await listAllFolderPaths(businessId, subPath);
            folderPaths.push(...nested);
        }
        return folderPaths;
    } catch (e) {
        console.error("Error listing folder paths:", e);
        return [];
    }
}

