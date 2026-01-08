
"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSettings } from '@/hooks/use-settings';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Search, Send, Paperclip, MoreVertical, X, CheckSquare, Trash2, Loader2, Users, MessageCircleReply, Forward, Smile, Folder, Upload, MessageSquare, ArrowLeft, Mic, Video, Square, Circle, Camera } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { AttachmentPreviewer } from '@/components/attachment-previewer';
import { FileManagerPickerDialog } from '@/components/file-manager-picker';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, addDoc, doc, writeBatch, getDocs, Unsubscribe, updateDoc, deleteDoc } from 'firebase/firestore';
import type { User, ChatMessage, Group, Attachment } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNowStrict } from 'date-fns';
import { getPublicUrl, uploadFile } from '@/lib/firebase-storage';
import { cn } from '@/lib/utils';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { CameraCaptureDialog } from '@/components/camera-capture-dialog';
import { RecordingDialog } from '@/components/recording-dialog';
import { ChatClient } from '@/components/chat-client';

export default function ChatPage() {
    return <ChatClient />;
}

