
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Camera, RefreshCcw } from 'lucide-react';
import { cn } from "@/lib/utils";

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

interface CameraCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (file: File) => void;
}

export function CameraCaptureDialog({ open, onOpenChange, onCapture }: CameraCaptureDialogProps) {
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [frameOrientation, setFrameOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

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
        if (open) {
            setCapturedImage(null); // Reset on open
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
            }
        } else {
            stopCamera();
        }
    };
    startCamera();

    return () => stopCamera();
  }, [open, facingMode, stopCamera]);
  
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

  const handleConfirm = () => {
    if (capturedImage) {
      const file = dataURLtoFile(capturedImage, `capture-${Date.now()}.jpg`);
      onCapture(file);
      onOpenChange(false);
    }
  };

  const handleRetake = () => {
      setCapturedImage(null);
      // Re-request permission and start camera
       if (open) {
            const startCamera = async () => {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
                    streamRef.current = stream;
                    setHasCameraPermission(true);
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                    }
                } catch (error) { setHasCameraPermission(false); }
            };
            startCamera();
        }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
          <DialogDescription>Capture an image using your device's camera.</DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
            <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                {hasCameraPermission === false && (
                    <Alert variant="destructive">
                        <AlertTitle>Camera Access Required</AlertTitle>
                        <AlertDescription>Please allow camera access in your browser settings.</AlertDescription>
                    </Alert>
                )}
                <video ref={videoRef} className={`w-full h-full object-cover ${capturedImage || hasCameraPermission === false ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                <div className={cn("absolute border-2 border-dashed border-white/50 pointer-events-none", frameOrientation === 'landscape' ? 'w-[90%] h-[60%]' : 'h-[90%] w-[60%]' )} />
                <canvas ref={canvasRef} className="hidden" />
                {capturedImage && <img src={capturedImage} alt="Captured" className="w-full h-full object-contain" />}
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
        </div>
        <DialogFooter>
          {capturedImage ? (
              <div className="w-full flex justify-between">
                  <Button onClick={handleRetake} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" /> Retake</Button>
                  <Button onClick={handleConfirm}>Use Image</Button>
              </div>
          ) : (
            <div className="w-full flex justify-center">
              <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0" disabled={hasCameraPermission === false}><Camera className="h-8 w-8" /></Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
