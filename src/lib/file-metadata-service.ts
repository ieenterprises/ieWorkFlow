import { db } from "@/lib/firebase";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, Timestamp } from "firebase/firestore";
import { FileMetadataRecord, DocumentReference } from "@/lib/types";

export const DEFAULT_FILE_TAGS = [
  "Job Order",
  "Quote",
  "Invoice",
  "Proforma",
  "Waybill",
  "Receipt",
  "Contract",
  "Daily Log",
  "Inspection",
  "Drawing",
  "Certificate",
  "Stock Intake",
  "Urgent",
  "Customer",
  "Supplier"
];

export const DEFAULT_TAG_TYPES = [
  "Document",
  "Department",
  "Status",
  "Client / Vendor",
  "Project",
  "Custom",
];

/**
 * Parse a tag string that may be in format "Type: Name" or simply "Name".
 */
export function parseTag(tag: string): { type?: string; name: string } {
  if (!tag) return { name: "" };
  const trimmed = tag.trim().replace(/^#/, "");
  if (trimmed.includes(":")) {
    const idx = trimmed.indexOf(":");
    const typePart = trimmed.slice(0, idx).trim();
    const namePart = trimmed.slice(idx + 1).trim();
    if (typePart && namePart) {
      return { type: typePart, name: namePart };
    }
  }
  return { name: trimmed };
}

/**
 * Format a tag name and optional type into a standardized tag string.
 */
export function formatTag(name: string, type?: string): string {
  const cleanName = name.trim().replace(/^#/, "");
  if (!cleanName) return "";
  const cleanType = type?.trim();
  if (cleanType && cleanType !== "General" && cleanType !== "None" && cleanType !== "Custom") {
    return `${cleanType}: ${cleanName}`;
  }
  return cleanName;
}

// Helper to create a deterministic document ID for Firestore
export function getMetadataDocId(businessId: string, filePath: string): string {
  const cleanPath = filePath.replace(/^\/+|\/+$/g, "");
  return `${businessId}___${encodeURIComponent(cleanPath).replace(/%/g, "_")}`;
}

/**
 * Save or update metadata (including tags) for a file or folder in Firestore.
 */
export async function saveFileMetadata(
  businessId: string,
  filePath: string,
  data: {
    name: string;
    type: 'file' | 'folder';
    tags?: string[];
    description?: string;
    linkedEntityType?: 'job_order' | 'request' | 'inventory' | 'daily_log' | 'none';
    linkedEntityId?: string | null;
    linkedEntityName?: string | null;
    user?: { id?: string; name?: string } | null;
  }
): Promise<FileMetadataRecord> {
  const cleanPath = filePath.replace(/^\/+|\/+$/g, "");
  const docId = getMetadataDocId(businessId, cleanPath);
  const docRef = doc(db, "file_metadata", docId);
  const existingDoc = await getDoc(docRef);

  const now = new Date().toISOString();
  const existing = existingDoc.exists() ? (existingDoc.data() as FileMetadataRecord) : null;

  // Clean and deduplicate tags
  const cleanTags = Array.from(new Set((data.tags || existing?.tags || []).map(t => t.trim()).filter(Boolean)));

  const record: FileMetadataRecord = {
    id: docId,
    businessId,
    path: cleanPath,
    name: data.name || cleanPath.split("/").pop() || "Untitled",
    type: data.type,
    tags: cleanTags,
    description: data.description ?? existing?.description ?? "",
    linkedEntityType: data.linkedEntityType ?? existing?.linkedEntityType ?? 'none',
    linkedEntityId: data.linkedEntityId ?? existing?.linkedEntityId ?? null,
    linkedEntityName: data.linkedEntityName ?? existing?.linkedEntityName ?? null,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    updatedById: data.user?.id || existing?.updatedById || null,
    updatedByName: data.user?.name || existing?.updatedByName || null,
  };

  await setDoc(docRef, record, { merge: true });
  return record;
}

/**
 * Retrieve metadata for a single file or folder by path.
 */
export async function getFileMetadata(
  businessId: string,
  filePath: string
): Promise<FileMetadataRecord | null> {
  const cleanPath = filePath.replace(/^\/+|\/+$/g, "");
  const docId = getMetadataDocId(businessId, cleanPath);
  const docRef = doc(db, "file_metadata", docId);
  const snap = await getDoc(docRef);
  if (snap.exists()) {
    return snap.data() as FileMetadataRecord;
  }
  return null;
}

/**
 * Update tags for a specific file or folder.
 */
export async function updateFileTags(
  businessId: string,
  filePath: string,
  name: string,
  type: 'file' | 'folder',
  tags: string[],
  user?: { id?: string; name?: string } | null
): Promise<void> {
  await saveFileMetadata(businessId, filePath, {
    name,
    type,
    tags,
    user,
  });
}

/**
 * Retrieve a map of `filePath -> tags` for all files in a business (or folder).
 */
export async function getFileMetadataMap(
  businessId: string
): Promise<Record<string, FileMetadataRecord>> {
  try {
    const q = query(collection(db, "file_metadata"), where("businessId", "==", businessId));
    const snap = await getDocs(q);
    const map: Record<string, FileMetadataRecord> = {};
    snap.docs.forEach(d => {
      const rec = d.data() as FileMetadataRecord;
      if (rec && rec.path) {
        map[rec.path] = rec;
        // Also map just the filename in case caller queries by basename
        const baseName = rec.path.split("/").pop();
        if (baseName && !map[baseName]) {
          map[baseName] = rec;
        }
      }
    });
    return map;
  } catch (err) {
    console.error("Error loading file metadata map:", err);
    return {};
  }
}

/**
 * Retrieve all unique tags currently used across the organization.
 */
export async function getAllOrganizationTags(businessId: string): Promise<string[]> {
  try {
    const q = query(collection(db, "file_metadata"), where("businessId", "==", businessId));
    const snap = await getDocs(q);
    const tagSet = new Set<string>(DEFAULT_FILE_TAGS);
    snap.docs.forEach(d => {
      const rec = d.data() as FileMetadataRecord;
      (rec.tags || []).forEach(t => {
        if (t && t.trim()) tagSet.add(t.trim());
      });
    });
    return Array.from(tagSet).sort();
  } catch (err) {
    console.error("Error fetching organization tags:", err);
    return DEFAULT_FILE_TAGS;
  }
}

/**
 * Route / Link a document to a Job Order, Request, or Inventory Item.
 */
export async function routeDocumentToEntity(params: {
  businessId: string;
  fileUrl: string;
  filePath: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  tags?: string[];
  entityType: 'job_order' | 'request' | 'inventory';
  entityId: string;
  entityName?: string;
  user?: { id?: string; name?: string } | null;
}): Promise<void> {
  const { businessId, fileUrl, filePath, fileName, fileType, fileSize, tags = [], entityType, entityId, entityName, user } = params;

  // Infer or preserve extension if user named the file without extension
  let resolvedName = fileName;
  let resolvedPath = filePath;
  if (!resolvedName.includes('.') && fileType) {
    const ext = fileType.includes('pdf')
      ? 'pdf'
      : fileType.includes('png')
      ? 'png'
      : fileType.includes('jpeg') || fileType.includes('jpg')
      ? 'jpg'
      : fileType.includes('webp')
      ? 'webp'
      : '';
    if (ext) {
      resolvedName = `${fileName}.${ext}`;
      if (!resolvedPath.includes('.')) resolvedPath = `${filePath}.${ext}`;
    }
  }

  const docRefPayload: DocumentReference = {
    path: resolvedPath,
    url: fileUrl,
    name: resolvedName,
    source: 'file-manager',
    tags,
    type: fileType || (resolvedName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
    contentType: fileType,
    size: fileSize,
  };

  // 1. Update target collection
  if (entityType === 'job_order') {
    const targetRef = doc(db, 'job_orders', entityId);
    const snap = await getDoc(targetRef);
    if (snap.exists()) {
      const current = snap.data();
      const existingReq = (current.requestDocuments || []) as DocumentReference[];
      const filteredReq = existingReq.filter(d => (d.path || d.url) !== filePath && (d.path || d.url) !== fileUrl);
      const updatedReq = [...filteredReq, docRefPayload];

      const existingCust = (current.customerRequestDocuments || []) as DocumentReference[];
      const filteredCust = existingCust.filter(d => (d.path || d.url) !== filePath && (d.path || d.url) !== fileUrl);
      const updatedCust = [...filteredCust, docRefPayload];

      await updateDoc(targetRef, {
        requestDocuments: updatedReq,
        customerRequestDocuments: updatedCust,
        isFiled: true,
      });
    }
  } else if (entityType === 'request') {
    const targetRef = doc(db, 'requests', entityId);
    const snap = await getDoc(targetRef);
    if (snap.exists()) {
      const current = snap.data();
      const existing = (current.requestDocuments || current.documents || []) as DocumentReference[];
      const filtered = existing.filter(d => (d.path || d.url) !== filePath && (d.path || d.url) !== fileUrl);
      const updated = [...filtered, docRefPayload];
      await updateDoc(targetRef, {
        requestDocuments: updated,
        documents: updated,
        isFiled: true,
      });
    }
  } else if (entityType === 'inventory') {
    const targetRef = doc(db, 'inventory_items', entityId);
    const snap = await getDoc(targetRef);
    if (snap.exists()) {
      const current = snap.data();
      const existing = (current.documents || []) as DocumentReference[];
      const filtered = existing.filter(d => (d.path || d.url) !== filePath && (d.path || d.url) !== fileUrl);
      const updated = [...filtered, docRefPayload];
      const updates: Record<string, any> = { documents: updated };
      // If no image, and this is an image, set as preview
      if (!current.imageUrl && (fileName.match(/\.(jpg|jpeg|png|webp|gif)$/i))) {
        updates.imageUrl = fileUrl;
      }
      await updateDoc(targetRef, updates);
    }
  }

  // 2. Also register file metadata in file_metadata
  await saveFileMetadata(businessId, filePath, {
    name: fileName,
    type: 'file',
    tags,
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    linkedEntityName: entityName || null,
    user,
  });
}
