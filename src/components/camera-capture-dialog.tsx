"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Camera,
  RefreshCcw,
  RotateCw,
  RotateCcw,
  Check,
  FileText,
  FileSpreadsheet,
  Scan,
  Maximize2,
  Crop,
  Sparkles,
  Wand2,
  Palette,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

// Helper to convert Base64 Data URL to a File object
const dataURLtoFile = (dataurl: string, filename: string): File => {
  const arr = dataurl.split(",");
  const mimeMatch = arr[0].match(/:(.*?);/);
  if (!mimeMatch) throw new Error("Invalid data URL");
  const mime = mimeMatch[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
};

export interface CameraCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  defaultOrientation?: "portrait" | "landscape";
  onCapture: (file: File) => void;
  initialImage?: string | null;
  initialFileName?: string | null;
}

type CropPreset = "a4-portrait" | "a4-landscape" | "full" | "free";
type FilterMode = "original" | "magic-color" | "bw";
type DragHandle = "p0" | "p1" | "p2" | "p3" | "top" | "right" | "bottom" | "left" | "body";

// Normalized coordinate point (0.0 to 1.0)
interface Point {
  x: number;
  y: number;
}

// Quadrilateral 4-corner boundary (TL, TR, BR, BL)
interface QuadCorners {
  p0: Point; // Top-Left
  p1: Point; // Top-Right
  p2: Point; // Bottom-Right
  p3: Point; // Bottom-Left
}

// Linear interpolation between two numbers
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Linear interpolation between two 2D points
const lerpPoint = (pA: Point, pB: Point, t: number): Point => ({
  x: lerp(pA.x, pB.x, t),
  y: lerp(pA.y, pB.y, t),
});

// Compute 2D Affine Transform Matrix mapping source triangle (u, v) to target triangle (x, y)
function getAffineTransform(
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number,
  u0: number, v0: number,
  u1: number, v1: number,
  u2: number, v2: number
): [number, number, number, number, number, number] | null {
  const delta = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
  if (Math.abs(delta) < 1e-6) return null;
  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / delta;
  const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / delta;
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / delta;
  const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / delta;
  const e = x0 - a * u0 - c * v0;
  const f = y0 - b * u0 - d * v0;
  return [a, b, c, d, e, f];
}

export function CameraCaptureDialog({
  open,
  onOpenChange,
  title = "A4 Document Scanner",
  description = "Scan documents with professional Adobe Scan & CamScanner tools.",
  defaultOrientation = "portrait",
  onCapture,
  initialImage = null,
  initialFileName = null,
}: CameraCaptureDialogProps) {
  // Phase: 'live' (camera viewfinder) | 'adjust' (review, crop, rotate & enhance studio)
  const [phase, setPhase] = useState<"live" | "adjust">("live");

  // Camera permissions and feed state
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [liveOrientation, setLiveOrientation] = useState<"portrait" | "landscape">(defaultOrientation);

  // Captured image and workbench state
  const [rawCapturedImage, setRawCapturedImage] = useState<string | null>(null);
  const [imageNaturalSize, setImageNaturalSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [cropPreset, setCropPreset] = useState<CropPreset>(defaultOrientation === "portrait" ? "a4-portrait" : "a4-landscape");
  const [filterMode, setFilterMode] = useState<FilterMode>("magic-color");

  // 4 Document Corners in normalized coordinates (0..1)
  const [quad, setQuad] = useState<QuadCorners>({
    p0: { x: 0.06, y: 0.06 }, // TL
    p1: { x: 0.94, y: 0.06 }, // TR
    p2: { x: 0.94, y: 0.94 }, // BR
    p3: { x: 0.06, y: 0.94 }, // BL
  });

  // Display overlay measurements for the interactive crop frame
  const [displayGeometry, setDisplayGeometry] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>({ left: 0, top: 0, width: 0, height: 0 });

  // Magnifying Loupe state (CamScanner / Microsoft Lens signature zoom bubble)
  const [loupe, setLoupe] = useState<{
    active: boolean;
    pixelX: number; // position relative to workbench container
    pixelY: number;
    normX: number; // point in normalized image coordinates
    normY: number;
  } | null>(null);

  const { toast } = useToast();
  const [isVideoReady, setIsVideoReady] = useState(false);

  // DOM Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workbenchContainerRef = useRef<HTMLDivElement>(null);
  const displayImgRef = useRef<HTMLImageElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Drag interaction tracking ref
  const dragRef = useRef<{
    active: boolean;
    handle: DragHandle;
    startX: number;
    startY: number;
    startQuad: QuadCorners;
    imgWidth: number;
    imgHeight: number;
  } | null>(null);

  // Stop camera tracks
  const stopCamera = useCallback(() => {
    setIsVideoReady(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Start live camera
  const startCamera = useCallback(async () => {
    stopCamera();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera not supported on this device/browser");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      streamRef.current = stream;
      setHasCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (error) {
      console.error("Camera access error:", error);
      setHasCameraPermission(false);
    }
  }, [facingMode, stopCamera]);

  // Compute A4 Crop boundary on an image of dimensions (imgW, imgH)
  const computeA4Quad = useCallback((preset: CropPreset, imgW: number, imgH: number): QuadCorners => {
    if (preset === "full" || imgW <= 0 || imgH <= 0) {
      return {
        p0: { x: 0, y: 0 },
        p1: { x: 1, y: 0 },
        p2: { x: 1, y: 1 },
        p3: { x: 0, y: 1 },
      };
    }

    // A4 Aspect Ratio: Width / Height
    // Portrait: 210 / 297 = 0.7071
    // Landscape: 297 / 210 = 1.4142
    const targetAspect = preset === "a4-portrait" ? 210 / 297 : 297 / 210;

    const maxBoxW = imgW * 0.94;
    const maxBoxH = imgH * 0.94;

    let boxW = maxBoxW;
    let boxH = boxW / targetAspect;

    if (boxH > maxBoxH) {
      boxH = maxBoxH;
      boxW = boxH * targetAspect;
    }

    const normW = Math.max(0.1, Math.min(1, boxW / imgW));
    const normH = Math.max(0.1, Math.min(1, boxH / imgH));
    const normX = Math.max(0, (1 - normW) / 2);
    const normY = Math.max(0, (1 - normH) / 2);

    return {
      p0: { x: normX, y: normY },
      p1: { x: normX + normW, y: normY },
      p2: { x: normX + normW, y: normY + normH },
      p3: { x: normX, y: normY + normH },
    };
  }, []);

  // Handle open / close lifecycle
  useEffect(() => {
    if (open) {
      if (initialImage) {
        setRawCapturedImage(initialImage);
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          setImageNaturalSize({ width: w, height: h });
          // Default existing documents to full page crop so the entire document is selected initially
          const preset: CropPreset = "full";
          setCropPreset(preset);
          setQuad(computeA4Quad(preset, w, h));
          setPhase("adjust");
          stopCamera();
        };
        img.src = initialImage;
      } else {
        setPhase("live");
        setRawCapturedImage(null);
        setLiveOrientation(defaultOrientation);
        setCropPreset(defaultOrientation === "portrait" ? "a4-portrait" : "a4-landscape");
        setFilterMode("magic-color");
        setLoupe(null);
        startCamera();
      }
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, defaultOrientation, initialImage, startCamera, stopCamera, computeA4Quad]);

  // Sync rendered image geometry in workbench container
  const updateDisplayGeometry = useCallback(() => {
    if (!displayImgRef.current || !workbenchContainerRef.current) return;
    const imgRect = displayImgRef.current.getBoundingClientRect();
    const contRect = workbenchContainerRef.current.getBoundingClientRect();

    setDisplayGeometry({
      left: imgRect.left - contRect.left,
      top: imgRect.top - contRect.top,
      width: imgRect.width,
      height: imgRect.height,
    });
  }, []);

  // Update geometry on window resize or image load
  useEffect(() => {
    if (phase === "adjust") {
      window.addEventListener("resize", updateDisplayGeometry);
      const timer1 = setTimeout(updateDisplayGeometry, 50);
      const timer2 = setTimeout(updateDisplayGeometry, 200);
      return () => {
        window.removeEventListener("resize", updateDisplayGeometry);
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    }
  }, [phase, updateDisplayGeometry]);

  // Update Magnifying Loupe Canvas
  useEffect(() => {
    if (!loupe || !loupe.active || !rawCapturedImage || !loupeCanvasRef.current) return;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = displayImgRef.current;
    if (!img) return;

    const natW = img.naturalWidth || 1920;
    const natH = img.naturalHeight || 1080;

    const sourceX = loupe.normX * natW;
    const sourceY = loupe.normY * natH;

    const zoom = 2.4;
    const boxSize = 96 / zoom;

    ctx.clearRect(0, 0, 96, 96);
    ctx.drawImage(
      img,
      sourceX - boxSize / 2,
      sourceY - boxSize / 2,
      boxSize,
      boxSize,
      0,
      0,
      96,
      96
    );
  }, [loupe, rawCapturedImage]);

  // Shutter Snap: Captures full sensor resolution, then transitions to workbench
  const handleSnapShutter = () => {
    if (!videoRef.current || !hiddenCanvasRef.current) return;
    const video = videoRef.current;
    const canvas = hiddenCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    if (!vw || !vh) {
      toast({
        variant: "destructive",
        title: "Camera Starting Up",
        description: "Please wait a moment for the camera video stream to load before taking a photo.",
      });
      return;
    }

    canvas.width = vw;
    canvas.height = vh;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, vw, vh);
    ctx.drawImage(video, 0, 0, vw, vh);

    const fullDataUrl = canvas.toDataURL("image/jpeg", 0.95);
    setRawCapturedImage(fullDataUrl);
    setImageNaturalSize({ width: vw, height: vh });

    const initialPreset: CropPreset = liveOrientation === "portrait" ? "a4-portrait" : "a4-landscape";
    setCropPreset(initialPreset);
    setQuad(computeA4Quad(initialPreset, vw, vh));

    setPhase("adjust");
    stopCamera();
  };

  // Direct image file selection from local device into scanner studio
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 1200;
        const h = img.naturalHeight || 1600;
        setRawCapturedImage(result);
        setImageNaturalSize({ width: w, height: h });
        const preset: CropPreset = w <= h ? "a4-portrait" : "a4-landscape";
        setCropPreset(preset);
        setQuad(computeA4Quad(preset, w, h));
        setPhase("adjust");
        stopCamera();
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = "";
  };

  // Rotate Image (90° clockwise or counterclockwise)
  const handleRotateImage = (deltaAngle: 90 | -90) => {
    if (!rawCapturedImage || !hiddenCanvasRef.current) return;

    const img = new Image();
    img.onload = () => {
      const canvas = hiddenCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const newWidth = img.height;
      const newHeight = img.width;

      canvas.width = newWidth;
      canvas.height = newHeight;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, newWidth, newHeight);

      ctx.save();
      ctx.translate(newWidth / 2, newHeight / 2);
      ctx.rotate((deltaAngle * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();

      const rotatedDataUrl = canvas.toDataURL("image/jpeg", 0.95);
      setRawCapturedImage(rotatedDataUrl);
      setImageNaturalSize({ width: newWidth, height: newHeight });

      setQuad(computeA4Quad(cropPreset, newWidth, newHeight));
    };
    img.src = rawCapturedImage;
  };

  // Change crop preset
  const handleSelectCropPreset = (preset: CropPreset) => {
    setCropPreset(preset);
    if (imageNaturalSize.width > 0 && imageNaturalSize.height > 0) {
      setQuad(computeA4Quad(preset, imageNaturalSize.width, imageNaturalSize.height));
    }
  };

  // =========================================================================
  // INTERACTIVE 4-CORNER & EDGE DRAGGING (CamScanner & Adobe Scan standard)
  // =========================================================================
  const handlePointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    e.preventDefault();
    e.stopPropagation();

    if (displayGeometry.width <= 0 || displayGeometry.height <= 0) return;

    dragRef.current = {
      active: true,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startQuad: {
        p0: { ...quad.p0 },
        p1: { ...quad.p1 },
        p2: { ...quad.p2 },
        p3: { ...quad.p3 },
      },
      imgWidth: displayGeometry.width,
      imgHeight: displayGeometry.height,
    };

    if (workbenchContainerRef.current) {
      const contRect = workbenchContainerRef.current.getBoundingClientRect();
      let targetPoint = quad.p0;
      if (handle === "p1") targetPoint = quad.p1;
      else if (handle === "p2") targetPoint = quad.p2;
      else if (handle === "p3") targetPoint = quad.p3;

      setLoupe({
        active: handle !== "body",
        pixelX: e.clientX - contRect.left,
        pixelY: e.clientY - contRect.top,
        normX: targetPoint.x,
        normY: targetPoint.y,
      });
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragRef.current || !dragRef.current.active) return;
    const { handle, startX, startY, startQuad, imgWidth, imgHeight } = dragRef.current;

    const dx = (e.clientX - startX) / imgWidth;
    const dy = (e.clientY - startY) / imgHeight;

    const clamp = (val: number) => Math.max(0, Math.min(1, val));

    let updatedQuad = { ...startQuad };

    if (handle === "body") {
      // Move all 4 corners simultaneously
      const minX = Math.min(startQuad.p0.x, startQuad.p3.x);
      const maxX = Math.max(startQuad.p1.x, startQuad.p2.x);
      const minY = Math.min(startQuad.p0.y, startQuad.p1.y);
      const maxY = Math.max(startQuad.p2.y, startQuad.p3.y);

      const clampedDx = Math.max(-minX, Math.min(1 - maxX, dx));
      const clampedDy = Math.max(-minY, Math.min(1 - maxY, dy));

      updatedQuad = {
        p0: { x: startQuad.p0.x + clampedDx, y: startQuad.p0.y + clampedDy },
        p1: { x: startQuad.p1.x + clampedDx, y: startQuad.p1.y + clampedDy },
        p2: { x: startQuad.p2.x + clampedDx, y: startQuad.p2.y + clampedDy },
        p3: { x: startQuad.p3.x + clampedDx, y: startQuad.p3.y + clampedDy },
      };
    } else if (handle === "p0") {
      updatedQuad.p0 = { x: clamp(startQuad.p0.x + dx), y: clamp(startQuad.p0.y + dy) };
    } else if (handle === "p1") {
      updatedQuad.p1 = { x: clamp(startQuad.p1.x + dx), y: clamp(startQuad.p1.y + dy) };
    } else if (handle === "p2") {
      updatedQuad.p2 = { x: clamp(startQuad.p2.x + dx), y: clamp(startQuad.p2.y + dy) };
    } else if (handle === "p3") {
      updatedQuad.p3 = { x: clamp(startQuad.p3.x + dx), y: clamp(startQuad.p3.y + dy) };
    } else if (handle === "top") {
      updatedQuad.p0 = { x: startQuad.p0.x, y: clamp(startQuad.p0.y + dy) };
      updatedQuad.p1 = { x: startQuad.p1.x, y: clamp(startQuad.p1.y + dy) };
    } else if (handle === "bottom") {
      updatedQuad.p2 = { x: startQuad.p2.x, y: clamp(startQuad.p2.y + dy) };
      updatedQuad.p3 = { x: startQuad.p3.x, y: clamp(startQuad.p3.y + dy) };
    } else if (handle === "left") {
      updatedQuad.p0 = { x: clamp(startQuad.p0.x + dx), y: startQuad.p0.y };
      updatedQuad.p3 = { x: clamp(startQuad.p3.x + dx), y: startQuad.p3.y };
    } else if (handle === "right") {
      updatedQuad.p1 = { x: clamp(startQuad.p1.x + dx), y: startQuad.p1.y };
      updatedQuad.p2 = { x: clamp(startQuad.p2.x + dx), y: startQuad.p2.y };
    }

    setQuad(updatedQuad);

    // Update Magnifier Bubble position and focus point
    if (workbenchContainerRef.current && handle !== "body") {
      const contRect = workbenchContainerRef.current.getBoundingClientRect();
      let normPoint = updatedQuad.p0;
      if (handle === "p1") normPoint = updatedQuad.p1;
      else if (handle === "p2") normPoint = updatedQuad.p2;
      else if (handle === "p3") normPoint = updatedQuad.p3;
      else if (handle === "top") normPoint = lerpPoint(updatedQuad.p0, updatedQuad.p1, 0.5);
      else if (handle === "bottom") normPoint = lerpPoint(updatedQuad.p3, updatedQuad.p2, 0.5);
      else if (handle === "left") normPoint = lerpPoint(updatedQuad.p0, updatedQuad.p3, 0.5);
      else if (handle === "right") normPoint = lerpPoint(updatedQuad.p1, updatedQuad.p2, 0.5);

      setLoupe({
        active: true,
        pixelX: e.clientX - contRect.left,
        pixelY: e.clientY - contRect.top,
        normX: normPoint.x,
        normY: normPoint.y,
      });
    }
  };

  const handlePointerUp = () => {
    if (dragRef.current) {
      dragRef.current = null;
    }
    setLoupe(null);
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
  };

  // =========================================================================
  // DOCUMENT FINALIZATION: PERSPECTIVE DESKEW & CAMSCANNER FILTER
  // =========================================================================
  const handleConfirmScan = () => {
    if (!rawCapturedImage || !hiddenCanvasRef.current) return;

    const img = new Image();
    img.onload = () => {
      const canvas = hiddenCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;

      // Real pixel coordinates of the 4 document corners
      const p0 = { x: quad.p0.x * imgW, y: quad.p0.y * imgH };
      const p1 = { x: quad.p1.x * imgW, y: quad.p1.y * imgH };
      const p2 = { x: quad.p2.x * imgW, y: quad.p2.y * imgH };
      const p3 = { x: quad.p3.x * imgW, y: quad.p3.y * imgH };

      // Determine output resolution and aspect ratio
      const topWidth = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const bottomWidth = Math.hypot(p2.x - p3.x, p2.y - p3.y);
      const avgWidth = Math.max(topWidth, bottomWidth);

      const leftHeight = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const rightHeight = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const avgHeight = Math.max(leftHeight, rightHeight);

      let targetWidth = Math.round(avgWidth);
      let targetHeight = Math.round(avgHeight);

      if (cropPreset === "a4-portrait") {
        targetHeight = Math.max(targetHeight, Math.round(targetWidth * (297 / 210)));
        targetWidth = Math.round(targetHeight * (210 / 297));
      } else if (cropPreset === "a4-landscape") {
        targetWidth = Math.max(targetWidth, Math.round(targetHeight * (297 / 210)));
        targetHeight = Math.round(targetWidth * (210 / 297));
      }

      // Bound resolution for speed and memory (max 2400px)
      const maxDim = Math.max(targetWidth, targetHeight);
      if (maxDim > 2400) {
        const scale = 2400 / maxDim;
        targetWidth = Math.round(targetWidth * scale);
        targetHeight = Math.round(targetHeight * scale);
      }

      targetWidth = Math.max(120, targetWidth);
      targetHeight = Math.max(120, targetHeight);

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      // Always initialize with clean white paper background to eliminate any black voids
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      // Fast Path: If corners form an axis-aligned rectangle, use hardware-accelerated direct crop
      const isRectangular =
        Math.abs(p0.y - p1.y) < 4 &&
        Math.abs(p3.y - p2.y) < 4 &&
        Math.abs(p0.x - p3.x) < 4 &&
        Math.abs(p1.x - p2.x) < 4;

      if (isRectangular) {
        const sx = Math.max(0, Math.min(imgW - 1, Math.round(Math.min(p0.x, p3.x))));
        const sy = Math.max(0, Math.min(imgH - 1, Math.round(Math.min(p0.y, p1.y))));
        const sw = Math.max(1, Math.min(imgW - sx, Math.round(Math.max(p1.x, p2.x) - sx)));
        const sh = Math.max(1, Math.min(imgH - sy, Math.round(Math.max(p3.y, p2.y) - sy)));

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
      } else {
        // High quality perspective deskewing via 12x12 triangular mesh affine transforms
        const MESH_STEPS = 12;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        for (let r = 0; r < MESH_STEPS; r++) {
          for (let c = 0; c < MESH_STEPS; c++) {
            const u0 = c / MESH_STEPS;
            const u1 = (c + 1) / MESH_STEPS;
            const v0 = r / MESH_STEPS;
            const v1 = (r + 1) / MESH_STEPS;

            // Target output coordinates for this grid quad
            const tx0 = u0 * targetWidth;
            const tx1 = u1 * targetWidth;
            const ty0 = v0 * targetHeight;
            const ty1 = v1 * targetHeight;

            // Bilinear interpolation on source image quadrilateral
            const srcTL = lerpPoint(lerpPoint(p0, p1, u0), lerpPoint(p3, p2, u0), v0);
            const srcTR = lerpPoint(lerpPoint(p0, p1, u1), lerpPoint(p3, p2, u1), v0);
            const srcBR = lerpPoint(lerpPoint(p0, p1, u1), lerpPoint(p3, p2, u1), v1);
            const srcBL = lerpPoint(lerpPoint(p0, p1, u0), lerpPoint(p3, p2, u0), v1);

            // Triangle 1: (TL, TR, BL)
            const mat1 = getAffineTransform(
              tx0, ty0,
              tx1, ty0,
              tx0, ty1,
              srcTL.x, srcTL.y,
              srcTR.x, srcTR.y,
              srcBL.x, srcBL.y
            );

            if (mat1) {
              ctx.save();
              ctx.beginPath();
              ctx.moveTo(tx0 - 0.5, ty0 - 0.5);
              ctx.lineTo(tx1 + 0.5, ty0 - 0.5);
              ctx.lineTo(tx0 - 0.5, ty1 + 0.5);
              ctx.closePath();
              ctx.clip();
              ctx.transform(mat1[0], mat1[1], mat1[2], mat1[3], mat1[4], mat1[5]);
              ctx.drawImage(img, 0, 0);
              ctx.restore();
            }

            // Triangle 2: (TR, BR, BL)
            const mat2 = getAffineTransform(
              tx1, ty0,
              tx1, ty1,
              tx0, ty1,
              srcTR.x, srcTR.y,
              srcBR.x, srcBR.y,
              srcBL.x, srcBL.y
            );

            if (mat2) {
              ctx.save();
              ctx.beginPath();
              ctx.moveTo(tx1 + 0.5, ty0 - 0.5);
              ctx.lineTo(tx1 + 0.5, ty1 + 0.5);
              ctx.lineTo(tx0 - 0.5, ty1 + 0.5);
              ctx.closePath();
              ctx.clip();
              ctx.transform(mat2[0], mat2[1], mat2[2], mat2[3], mat2[4], mat2[5]);
              ctx.drawImage(img, 0, 0);
              ctx.restore();
            }
          }
        }
      }

      // Apply Adobe Scan / CamScanner Filters
      if (filterMode === "magic-color") {
        const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const data = imgData.data;
        const contrast = 1.25;
        const intercept = 128 * (1 - contrast);

        for (let i = 0; i < data.length; i += 4) {
          let r = data[i];
          let g = data[i + 1];
          let b = data[i + 2];

          r = r * contrast + intercept;
          g = g * contrast + intercept;
          b = b * contrast + intercept;

          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 135) {
            const boost = (lum - 135) / 120;
            r = r + (255 - r) * boost * 0.5;
            g = g + (255 - g) * boost * 0.5;
            b = b + (255 - b) * boost * 0.5;
          } else if (lum < 95) {
            r = r * 0.88;
            g = g * 0.88;
            b = b * 0.88;
          }

          data[i] = Math.max(0, Math.min(255, r));
          data[i + 1] = Math.max(0, Math.min(255, g));
          data[i + 2] = Math.max(0, Math.min(255, b));
        }
        ctx.putImageData(imgData, 0, 0);
      } else if (filterMode === "bw") {
        const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          let out: number;
          if (gray > 130) {
            out = Math.min(255, gray * 1.35 + 20);
          } else {
            out = Math.max(0, gray * 0.75 - 15);
          }
          data[i] = out;
          data[i + 1] = out;
          data[i + 2] = out;
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const finalDataUrl = canvas.toDataURL("image/jpeg", 0.95);
      const prefix = cropPreset === "a4-landscape" ? "landscape" : "portrait";
      let outName = initialFileName || `scan_a4_${prefix}_${Date.now()}.jpg`;
      if (!outName.toLowerCase().endsWith(".jpg") && !outName.toLowerCase().endsWith(".jpeg") && !outName.toLowerCase().endsWith(".png")) {
        outName = `${outName.replace(/\.[^/.]+$/, "")}.jpg`;
      }
      const file = dataURLtoFile(finalDataUrl, outName);

      onCapture(file);
      onOpenChange(false);
    };
    img.onerror = (e) => {
      console.error("Failed to render scanned image:", e);
      toast({
        variant: "destructive",
        title: "Processing Error",
        description: "Failed to render the document image. Please retake the photo.",
      });
    };
    img.src = rawCapturedImage;
  };

  // Retake photo: return to live camera
  const handleRetake = () => {
    setPhase("live");
    setRawCapturedImage(null);
    startCamera();
  };

  // Display coordinates for SVG boundary and handles
  const dW = displayGeometry.width;
  const dH = displayGeometry.height;

  const dp0 = { x: quad.p0.x * dW, y: quad.p0.y * dH };
  const dp1 = { x: quad.p1.x * dW, y: quad.p1.y * dH };
  const dp2 = { x: quad.p2.x * dW, y: quad.p2.y * dH };
  const dp3 = { x: quad.p3.x * dW, y: quad.p3.y * dH };

  const dTop = lerpPoint(dp0, dp1, 0.5);
  const dRight = lerpPoint(dp1, dp2, 0.5);
  const dBottom = lerpPoint(dp3, dp2, 0.5);
  const dLeft = lerpPoint(dp0, dp3, 0.5);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] sm:max-w-4xl max-h-[94vh] sm:max-h-[92vh] flex flex-col p-0 overflow-hidden shadow-2xl">
        {/* ================================================================= */}
        {/* HEADER AREA (Responsive for Phone, Tablet, and Desktop)          */}
        {/* ================================================================= */}
        <DialogHeader className="p-3 sm:p-3.5 pb-2 border-b bg-muted/25">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
            <div>
              <DialogTitle className="flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base font-bold text-foreground">
                <Scan className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                {phase === "live" ? title : initialImage ? "Adobe Scan & Crop Studio" : "Adobe Scan & CamScanner Studio"}
              </DialogTitle>
              <DialogDescription className="text-[11px] sm:text-xs">
                {phase === "live"
                  ? "Position document in A4 guide & snap. Full high-res frame is captured for precise cropping."
                  : "Drag the 4 corner pins with live zoom loupe to crop & deskew your document."}
              </DialogDescription>
            </div>

            {/* Live Camera Orientation Mode Switcher */}
            {phase === "live" && (
              <div className="inline-flex items-center rounded-lg bg-muted p-0.5 sm:p-1 border text-xs shadow-xs self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setLiveOrientation("portrait")}
                  className={cn(
                    "px-2 sm:px-3 py-1 rounded font-medium flex items-center gap-1 sm:gap-1.5 transition-all text-xs",
                    liveOrientation === "portrait"
                      ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileText className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">A4 Portrait (210×297)</span>
                  <span className="sm:hidden">A4 Portrait</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLiveOrientation("landscape")}
                  className={cn(
                    "px-2 sm:px-3 py-1 rounded font-medium flex items-center gap-1 sm:gap-1.5 transition-all text-xs",
                    liveOrientation === "landscape"
                      ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileSpreadsheet className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">A4 Landscape (297×210)</span>
                  <span className="sm:hidden">A4 Landscape</span>
                </button>
              </div>
            )}
          </div>
        </DialogHeader>

        {/* ================================================================= */}
        {/* WORKBENCH TOOLBARS (Horizontally scrollable on small screens)     */}
        {/* ================================================================= */}
        {phase === "adjust" && (
          <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b bg-muted/40 flex items-center justify-between gap-2 text-xs overflow-x-auto no-scrollbar">
            {/* Presets: A4 Portrait, A4 Landscape, Full, Free */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase mr-0.5">Preset:</span>
              <Button
                type="button"
                variant={cropPreset === "a4-portrait" ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => handleSelectCropPreset("a4-portrait")}
              >
                <FileText className="h-3 w-3" />
                <span className="hidden sm:inline">A4 Portrait</span>
                <span className="sm:hidden">Portrait</span>
              </Button>
              <Button
                type="button"
                variant={cropPreset === "a4-landscape" ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => handleSelectCropPreset("a4-landscape")}
              >
                <FileSpreadsheet className="h-3 w-3" />
                <span className="hidden sm:inline">A4 Landscape</span>
                <span className="sm:hidden">Landscape</span>
              </Button>
              <Button
                type="button"
                variant={cropPreset === "full" ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => handleSelectCropPreset("full")}
              >
                <Maximize2 className="h-3 w-3" />
                Full
              </Button>
              <Button
                type="button"
                variant={cropPreset === "free" ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => setCropPreset("free")}
              >
                <Crop className="h-3 w-3" />
                Free
              </Button>
            </div>

            {/* Rotations and Filters */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Rotate Tools */}
              <div className="flex items-center gap-1 border-r pr-1.5 sm:pr-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-1.5 sm:px-2 text-xs gap-0.5"
                  onClick={() => handleRotateImage(-90)}
                  title="Rotate Left 90°"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="text-[10px] sm:text-xs">-90°</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-1.5 sm:px-2 text-xs gap-0.5"
                  onClick={() => handleRotateImage(90)}
                  title="Rotate Right 90°"
                >
                  <RotateCw className="h-3 w-3" />
                  <span className="text-[10px] sm:text-xs">+90°</span>
                </Button>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant={filterMode === "magic-color" ? "default" : "outline"}
                  size="sm"
                  className={cn(
                    "h-7 text-xs px-2 gap-1",
                    filterMode === "magic-color" && "bg-emerald-600 hover:bg-emerald-700 text-white"
                  )}
                  onClick={() => setFilterMode("magic-color")}
                  title="CamScanner Magic Color: Enhance paper brightness & black text"
                >
                  <Wand2 className="h-3 w-3" />
                  <span className="hidden sm:inline">Magic Color</span>
                  <span className="sm:hidden">Magic</span>
                </Button>
                <Button
                  type="button"
                  variant={filterMode === "bw" ? "default" : "outline"}
                  size="sm"
                  className="h-7 text-xs px-2 gap-1"
                  onClick={() => setFilterMode("bw")}
                  title="Black & White Photocopy"
                >
                  <FileText className="h-3 w-3" />
                  B&W
                </Button>
                <Button
                  type="button"
                  variant={filterMode === "original" ? "default" : "outline"}
                  size="sm"
                  className="h-7 text-xs px-2 gap-1"
                  onClick={() => setFilterMode("original")}
                  title="Original Color Photo"
                >
                  <Palette className="h-3 w-3" />
                  Original
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MAIN DISPLAY AREA: CAMERA VIEWFINDER OR REVIEW & CROP WORKBENCH  */}
        {/* ================================================================= */}
        <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center bg-black/95 p-1 sm:p-2 overflow-hidden select-none">
          {/* Hidden Canvas for High-Resolution Processing */}
          <canvas ref={hiddenCanvasRef} className="hidden" />

          {/* Camera Permission Alert */}
          {hasCameraPermission === false && phase === "live" && (
            <Alert variant="destructive" className="max-w-md m-4">
              <AlertTitle>Camera Permission Blocked</AlertTitle>
              <AlertDescription className="text-xs space-y-2">
                <p>Please allow camera access in your browser settings to scan documents live.</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 text-xs gap-1"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Image from Device Instead
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* ------------------------------------------------------------- */}
          {/* PHASE 1: LIVE CAMERA VIEWFINDER                               */}
          {/* ------------------------------------------------------------- */}
          {phase === "live" && (
            <div className="relative w-full h-[62vh] sm:h-[70vh] max-h-[74vh] bg-neutral-950 rounded-lg overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                className="w-full h-full object-contain"
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => setIsVideoReady(true)}
                onPlaying={() => setIsVideoReady(true)}
              />

              {/* Live Framing Guideline Overlay */}
              {hasCameraPermission !== false && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div
                    className={cn(
                      "relative transition-all duration-300 ease-out flex flex-col justify-between p-2 sm:p-3 border-2 border-dashed border-white/70 rounded-xs shadow-[0_0_0_9999px_rgba(0,0,0,0.50)]",
                      liveOrientation === "portrait"
                        ? "h-[90%] aspect-[210/297] max-w-[85%]"
                        : "w-[88%] aspect-[297/210] max-h-[88%]"
                    )}
                  >
                    {/* Corner Brackets */}
                    <div className="absolute -top-1 -left-1 w-5 h-5 sm:w-6 sm:h-6 border-t-4 border-l-4 border-primary" />
                    <div className="absolute -top-1 -right-1 w-5 h-5 sm:w-6 sm:h-6 border-t-4 border-r-4 border-primary" />
                    <div className="absolute -bottom-1 -left-1 w-5 h-5 sm:w-6 sm:h-6 border-b-4 border-l-4 border-primary" />
                    <div className="absolute -bottom-1 -right-1 w-5 h-5 sm:w-6 sm:h-6 border-b-4 border-r-4 border-primary" />

                    {/* Badge */}
                    <div className="self-start bg-black/75 backdrop-blur-sm text-white px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-mono flex items-center gap-1 border border-white/20">
                      <Sparkles className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-primary" />
                      <span>
                        {liveOrientation === "portrait" ? "A4 Portrait (210×297)" : "A4 Landscape (297×210)"}
                      </span>
                    </div>

                    <div className="self-center text-white/50 text-[10px] sm:text-xs font-mono tracking-widest uppercase">
                      Align Document
                    </div>

                    <div className="self-center bg-black/60 backdrop-blur-sm text-white/80 px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[10px]">
                      Full High-Res Captured on Snap
                    </div>
                  </div>
                </div>
              )}

              {/* Floating Camera Flip Button */}
              <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 sm:h-8 sm:w-8 bg-black/60 hover:bg-black/80 text-white border-white/20"
                  onClick={() => setFacingMode((prev) => (prev === "user" ? "environment" : "user"))}
                  title="Switch camera"
                >
                  <RefreshCcw className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* PHASE 2: ADOBE SCAN & CAMSCANNER REVIEW & CROP WORKBENCH      */}
          {/* ------------------------------------------------------------- */}
          {phase === "adjust" && rawCapturedImage && (
            <div
              ref={workbenchContainerRef}
              className="relative w-full h-[62vh] sm:h-[70vh] max-h-[74vh] flex items-center justify-center bg-neutral-950 rounded-lg overflow-hidden select-none p-1 sm:p-2"
            >
              {/* Display Image - Guaranteed 100% contained within workbench height & width */}
              <img
                ref={displayImgRef}
                src={rawCapturedImage}
                alt="Captured Document"
                className="pointer-events-none transition-all duration-150 select-none block"
                onLoad={updateDisplayGeometry}
                style={{
                  maxHeight: "100%",
                  maxWidth: "100%",
                  width: "auto",
                  height: "auto",
                  objectFit: "contain",
                  filter:
                    filterMode === "magic-color"
                      ? "contrast(1.25) brightness(1.06) saturate(1.1)"
                      : filterMode === "bw"
                      ? "grayscale(1) contrast(1.4) brightness(1.05)"
                      : "none",
                }}
              />

              {/* Interactive 4-Corner Quadrilateral Overlay (SVG Mask & Boundary) */}
              {dW > 0 && dH > 0 && (
                <div
                  className="absolute pointer-events-none"
                  style={{
                    left: `${displayGeometry.left}px`,
                    top: `${displayGeometry.top}px`,
                    width: `${dW}px`,
                    height: `${dH}px`,
                  }}
                >
                  {/* SVG Mask: darkens the area outside the document */}
                  <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    <defs>
                      <mask id="doc-quad-mask">
                        <rect width="100%" height="100%" fill="white" />
                        <polygon
                          points={`${dp0.x},${dp0.y} ${dp1.x},${dp1.y} ${dp2.x},${dp2.y} ${dp3.x},${dp3.y}`}
                          fill="black"
                        />
                      </mask>
                    </defs>

                    {/* Darkened mask overlay */}
                    <rect
                      width="100%"
                      height="100%"
                      fill="rgba(0, 0, 0, 0.65)"
                      mask="url(#doc-quad-mask)"
                    />

                    {/* Outer Quadrilateral Boundary lines */}
                    <polygon
                      points={`${dp0.x},${dp0.y} ${dp1.x},${dp1.y} ${dp2.x},${dp2.y} ${dp3.x},${dp3.y}`}
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2.5"
                    />

                    {/* Subtle grid lines inside */}
                    <line
                      x1={lerp(dp0.x, dp3.x, 0.33)}
                      y1={lerp(dp0.y, dp3.y, 0.33)}
                      x2={lerp(dp1.x, dp2.x, 0.33)}
                      y2={lerp(dp1.y, dp2.y, 0.33)}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={lerp(dp0.x, dp3.x, 0.66)}
                      y1={lerp(dp0.y, dp3.y, 0.66)}
                      x2={lerp(dp1.x, dp2.x, 0.66)}
                      y2={lerp(dp1.y, dp2.y, 0.66)}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={lerp(dp0.x, dp1.x, 0.33)}
                      y1={lerp(dp0.y, dp1.y, 0.33)}
                      x2={lerp(dp3.x, dp2.x, 0.33)}
                      y2={lerp(dp3.y, dp2.y, 0.33)}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={lerp(dp0.x, dp1.x, 0.66)}
                      y1={lerp(dp0.y, dp1.y, 0.66)}
                      x2={lerp(dp3.x, dp2.x, 0.66)}
                      y2={lerp(dp3.y, dp2.y, 0.66)}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                  </svg>

                  {/* Body Drag Area (repositions entire document frame) */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "body")}
                    className="absolute pointer-events-auto cursor-move touch-none flex items-center justify-center"
                    style={{
                      left: `${Math.min(dp0.x, dp3.x) + 15}px`,
                      top: `${Math.min(dp0.y, dp1.y) + 15}px`,
                      width: `${Math.max(30, Math.max(dp1.x, dp2.x) - Math.min(dp0.x, dp3.x) - 30)}px`,
                      height: `${Math.max(30, Math.max(dp2.y, dp3.y) - Math.min(dp0.y, dp1.y) - 30)}px`,
                    }}
                    title="Click and drag to reposition document frame"
                  >
                    <div className="bg-black/60 backdrop-blur-xs text-white/90 text-[9px] sm:text-[10px] font-mono px-1.5 py-0.5 rounded opacity-0 hover:opacity-100 transition-opacity">
                      Drag to Reposition
                    </div>
                  </div>

                  {/* 4 Corner Handles (CamScanner & Microsoft Lens Style) */}
                  {/* Point 0: Top-Left */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "p0")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 bg-white border-2 border-primary rounded-full shadow-lg cursor-nwse-resize flex items-center justify-center hover:scale-125 transition-transform"
                    style={{ left: `${dp0.x}px`, top: `${dp0.y}px` }}
                    title="Top-Left Corner: Drag to align with paper corner"
                  >
                    <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full" />
                  </div>

                  {/* Point 1: Top-Right */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "p1")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 bg-white border-2 border-primary rounded-full shadow-lg cursor-nesw-resize flex items-center justify-center hover:scale-125 transition-transform"
                    style={{ left: `${dp1.x}px`, top: `${dp1.y}px` }}
                    title="Top-Right Corner: Drag to align with paper corner"
                  >
                    <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full" />
                  </div>

                  {/* Point 2: Bottom-Right */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "p2")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 bg-white border-2 border-primary rounded-full shadow-lg cursor-nwse-resize flex items-center justify-center hover:scale-125 transition-transform"
                    style={{ left: `${dp2.x}px`, top: `${dp2.y}px` }}
                    title="Bottom-Right Corner: Drag to align with paper corner"
                  >
                    <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full" />
                  </div>

                  {/* Point 3: Bottom-Left */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "p3")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 bg-white border-2 border-primary rounded-full shadow-lg cursor-nesw-resize flex items-center justify-center hover:scale-125 transition-transform"
                    style={{ left: `${dp3.x}px`, top: `${dp3.y}px` }}
                    title="Bottom-Left Corner: Drag to align with paper corner"
                  >
                    <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full" />
                  </div>

                  {/* 4 Edge Midpoint Handles */}
                  {/* Top Edge */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "top")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-7 sm:w-8 h-3 sm:h-3.5 bg-white border border-primary rounded-full shadow-xs cursor-ns-resize hover:scale-110 transition-transform"
                    style={{ left: `${dTop.x}px`, top: `${dTop.y}px` }}
                    title="Drag to adjust top edge"
                  />

                  {/* Right Edge */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "right")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-3 sm:w-3.5 h-7 sm:h-8 bg-white border border-primary rounded-full shadow-xs cursor-ew-resize hover:scale-110 transition-transform"
                    style={{ left: `${dRight.x}px`, top: `${dRight.y}px` }}
                    title="Drag to adjust right edge"
                  />

                  {/* Bottom Edge */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "bottom")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-7 sm:w-8 h-3 sm:h-3.5 bg-white border border-primary rounded-full shadow-xs cursor-ns-resize hover:scale-110 transition-transform"
                    style={{ left: `${dBottom.x}px`, top: `${dBottom.y}px` }}
                    title="Drag to adjust bottom edge"
                  />

                  {/* Left Edge */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, "left")}
                    className="absolute pointer-events-auto touch-none -translate-x-1/2 -translate-y-1/2 w-3 sm:w-3.5 h-7 sm:h-8 bg-white border border-primary rounded-full shadow-xs cursor-ew-resize hover:scale-110 transition-transform"
                    style={{ left: `${dLeft.x}px`, top: `${dLeft.y}px` }}
                    title="Drag to adjust left edge"
                  />
                </div>
              )}

              {/* Magnifying Loupe Bubble (CamScanner / Microsoft Lens signature zoom bubble) */}
              {loupe && loupe.active && (
                <div
                  className="absolute pointer-events-none z-50 rounded-full border-2 border-white shadow-2xl overflow-hidden bg-black"
                  style={{
                    width: 96,
                    height: 96,
                    left: `${Math.max(8, Math.min(dW - 104, loupe.pixelX - 48))}px`,
                    top: `${Math.max(8, loupe.pixelY - 110)}px`,
                  }}
                >
                  <canvas ref={loupeCanvasRef} width={96} height={96} className="w-full h-full" />
                  {/* Center precision crosshair */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-full h-0.5 bg-primary/80" />
                    <div className="h-full w-0.5 bg-primary/80 absolute" />
                    <div className="w-3 h-3 rounded-full border-2 border-primary absolute bg-transparent" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* FOOTER ACTIONS (Responsive single-row on all screen sizes)       */}
        {/* ================================================================= */}
        <DialogFooter className="p-2.5 sm:p-3.5 border-t bg-muted/25 flex flex-row items-center justify-between sm:justify-between">
          {phase === "adjust" ? (
            <>
              {initialImage ? (
                <Button onClick={() => onOpenChange(false)} variant="outline" size="sm" className="h-8 text-xs gap-1">
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </Button>
              ) : (
                <Button onClick={handleRetake} variant="outline" size="sm" className="h-8 text-xs gap-1">
                  <RefreshCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Retake Photo</span>
                  <span className="sm:hidden">Retake</span>
                </Button>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2">
                <Button
                  onClick={() => handleSelectCropPreset(cropPreset)}
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs px-2"
                >
                  Reset
                </Button>
                <Button
                  onClick={handleConfirmScan}
                  size="sm"
                  className="h-8 text-xs gap-1 sm:gap-1.5 bg-primary hover:bg-primary/90 font-semibold px-2.5 sm:px-3"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Use Document Scan</span>
                  <span className="sm:hidden">Use Scan</span>
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 text-xs gap-1.5"
                  title="Upload image or document from your device into the scanner studio"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Upload Image</span>
                  <span className="sm:hidden">Upload</span>
                </Button>
              </div>

              {/* Shutter Button */}
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  onClick={handleSnapShutter}
                  size="lg"
                  className="rounded-full h-12 w-12 sm:h-14 sm:w-14 p-0 shadow-xl hover:scale-105 active:scale-95 transition-transform bg-primary hover:bg-primary/90 text-primary-foreground"
                  disabled={hasCameraPermission === false}
                  title="Snap High-Resolution Document Photo"
                >
                  <Camera className="h-6 w-6 sm:h-7 sm:w-7" />
                </Button>
              </div>

              <div className="w-16 sm:w-28" /> {/* Balance spacer */}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
