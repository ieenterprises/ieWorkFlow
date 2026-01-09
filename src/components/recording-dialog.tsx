
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Mic, Video, Square, Circle, Send, RefreshCcw } from "lucide-react";
import { cn } from "@/lib/utils";

interface RecordingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: (file: File) => void;
}

export function RecordingDialog({ open, onOpenChange, onSend }: RecordingDialogProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const [hasPermission, setHasPermission] = useState<boolean | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [recordType, setRecordType] = useState<'audio' | 'video'>('audio');
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

    const cleanupStream = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, []);
    
    const cleanupRecording = useCallback(() => {
        if (mediaRecorderRef.current) {
            mediaRecorderRef.current = null;
        }
        recordedChunksRef.current = [];
        if (timerRef.current) {
            clearInterval(timerRef.current);
        }
        setIsRecording(false);
        setRecordingTime(0);
        setRecordedBlob(null);
    }, []);

    const getMediaPermission = useCallback(async (type: 'audio' | 'video') => {
        cleanupStream();
        cleanupRecording();
        try {
            const constraints = type === 'video' 
                ? { video: { facingMode }, audio: true } 
                : { audio: true, video: false };
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            streamRef.current = stream;
            setHasPermission(true);
            if (videoRef.current && type === 'video') {
                videoRef.current.srcObject = stream;
            }
        } catch (error) {
            console.error("Error accessing media devices:", error);
            setHasPermission(false);
        }
    }, [cleanupStream, cleanupRecording, facingMode]);

    useEffect(() => {
        if (open) {
            getMediaPermission(recordType);
        } else {
            cleanupStream();
            cleanupRecording();
        }
    }, [open, recordType, getMediaPermission, cleanupStream, cleanupRecording]);

    const handleStartRecording = () => {
        if (!streamRef.current) return;
        
        const stream = streamRef.current;
        const options = { mimeType: recordType === 'video' ? 'video/webm;codecs=vp8,opus' : 'audio/webm;codecs=opus' };
        
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
             console.error(`${options.mimeType} is not supported`);
             // Fallback or alert user
             return;
        }
        
        mediaRecorderRef.current = new MediaRecorder(stream, options);

        mediaRecorderRef.current.ondataavailable = (event) => {
            if (event.data.size > 0) {
                recordedChunksRef.current.push(event.data);
            }
        };
        mediaRecorderRef.current.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, { type: options.mimeType });
            setRecordedBlob(blob);
            recordedChunksRef.current = [];
        };

        mediaRecorderRef.current.start();
        setIsRecording(true);
        setRecordedBlob(null);
        timerRef.current = setInterval(() => {
            setRecordingTime(prev => prev + 1);
        }, 1000);
    };

    const handleStopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.stop();
        }
        setIsRecording(false);
        if (timerRef.current) {
            clearInterval(timerRef.current);
        }
    };

    const handleSendRecording = () => {
        if (recordedBlob) {
            const fileName = `${recordType}_message_${Date.now()}.${recordType === 'video' ? 'webm' : 'webm'}`;
            const file = new File([recordedBlob], fileName, { type: recordedBlob.type });
            onSend(file);
            onOpenChange(false);
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Record {recordType.charAt(0).toUpperCase() + recordType.slice(1)} Message</DialogTitle>
                    <DialogDescription>Record a short message to send in the chat.</DialogDescription>
                </DialogHeader>
                
                <div className="my-4 space-y-4">
                    {hasPermission === false && (
                        <Alert variant="destructive">
                            <AlertTitle>Permission Required</AlertTitle>
                            <AlertDescription>Camera and microphone access is required to record messages. Please grant permission in your browser settings.</AlertDescription>
                        </Alert>
                    )}

                    <div className="relative aspect-video w-full overflow-hidden rounded-md border bg-black flex items-center justify-center">
                        {recordType === 'video' && !recordedBlob && (
                             <video
                                ref={videoRef}
                                className={cn("h-full w-full object-cover")}
                                autoPlay
                                muted
                                playsInline
                            />
                        )}
                         {recordType === 'audio' && !recordedBlob && (
                             <div className="flex flex-col items-center gap-2 text-muted-foreground">
                                <Mic className="h-16 w-16" />
                                <p>Audio Recording</p>
                            </div>
                        )}
                        {recordedBlob && recordType === 'video' && (
                             <video
                                src={URL.createObjectURL(recordedBlob)}
                                className="h-full w-full object-cover"
                                autoPlay
                                controls
                                playsInline
                            />
                         )}
                         {recordedBlob && recordType === 'audio' && (
                             <div className="w-full px-4">
                                <audio src={URL.createObjectURL(recordedBlob)} controls className="w-full" />
                            </div>
                         )}

                        {isRecording && (
                            <div className="absolute top-2 left-2 flex items-center gap-2 bg-black/50 text-white px-2 py-1 rounded-md text-xs">
                                <Circle className="h-3 w-3 fill-red-500 text-red-500" />
                                {new Date(recordingTime * 1000).toISOString().substr(14, 5)}
                            </div>
                        )}
                         {recordType === 'video' && !isRecording && (
                             <Button
                                variant="outline"
                                size="icon"
                                className="absolute top-2 right-2"
                                onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                            >
                                <RefreshCcw className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </div>

                <DialogFooter className="sm:justify-between">
                     <div className="flex items-center gap-2">
                         <Button type="button" variant={recordType === 'audio' ? 'default' : 'outline'} onClick={() => setRecordType('audio')} disabled={isRecording}>
                            <Mic className="mr-2 h-4 w-4"/> Audio
                         </Button>
                         <Button type="button" variant={recordType === 'video' ? 'default' : 'outline'} onClick={() => setRecordType('video')} disabled={isRecording}>
                            <Video className="mr-2 h-4 w-4"/> Video
                         </Button>
                     </div>
                     <div className="flex items-center gap-2">
                        {isRecording ? (
                            <Button type="button" variant="destructive" onClick={handleStopRecording}>
                                <Square className="mr-2 h-4 w-4"/> Stop
                            </Button>
                        ) : (
                            <Button type="button" onClick={handleStartRecording} disabled={!hasPermission}>
                                <Circle className="mr-2 h-4 w-4 fill-destructive text-destructive" /> Record
                            </Button>
                        )}
                        <Button onClick={handleSendRecording} disabled={!recordedBlob || isRecording}>
                            <Send className="mr-2 h-4 w-4" /> Send
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
