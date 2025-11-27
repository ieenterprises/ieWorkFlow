
"use client";

import { useState, useMemo, useRef } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, Certificate } from "@/lib/types";
import { FileSignature, ChevronsUpDown, Check, Loader2, FileDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PrintableCertificate } from "@/components/printable-certificate";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useRouter, usePathname } from "next/navigation";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";

const initialCertificateState: Partial<Certificate> = {
    customer: "",
    supplier: "",
    location: "",
    certificateNumber: "",
    poRef: "",
    inspectionDate: new Date().toISOString().split('T')[0],
    materialDescription: "",
    serialBatchNo: "",
    quantity: "",
    materialGrade: "",
    scopeOfWork: "",
    typeOfInspection: "SI-TD 7501",
    visualInspection: "OK",
    mpi: "N/A",
    lpi: "N/A",
    apiSpec72: "N/A",
    apiRp7g: "N/A",
    ds1Cat2: "N/A",
    apiRp5ct: "N/A",
    threadFeatureATitle: '6⅝" VAMTOP Box',
    threadFeatureBTitle: '4.75-8 Stub Acme Box',
    threadFeaturesA: {
        finishedProfile: "OK",
        threadProfile: "OK", taper: "OK", outerDiameter: "OK", counterBoreDepth: "OK",
        threadLength: "OK", boreBackLength: "OK", boreBackDiameter: "OK", seal: "OK",
        threadPerInch: "OK", lead: "OK",
    },
    threadFeaturesB: {
        finishedProfile: "OK", threadProfile: "OK", taper: "OK", shoulderTo1ThreadFlank: "OK", threadLength: "OK",
        seal: "OK", reliefGrooveWidth: "OK", outerDiameter: "OK", boreBackDiameter: "OK",
        threadPerInch: "OK", lead: "OK", internalDiameter: "OK"
    },
    postRepairTreatment: "Not Applicable",
    generalCondition: "Acceptable for service.",
    remarks: "I certify that the item(s) described above has (have) been fully examined and found in conformance with the prescribed specification.",
    inspectorName: "",
    inspectorQualification: "",
    jobOrderId: "",
    jobOrderItemId: "",
};

export default function CertificatePage() {
    const { jobOrders, businessProfile, loggedInUser } = useSettings();
    const [selectedJobId, setSelectedJobId] = useState<string>('');
    const [selectedItemId, setSelectedItemId] = useState<string>('');
    const [certificateData, setCertificateData] = useState<Partial<Certificate>>(initialCertificateState);

    const [jobOrderPopover, setJobOrderPopover] = useState(false);
    const [itemPopover, setItemPopover] = useState(false);
    
    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const selectedJob = useMemo(() => jobOrders.find(jo => jo.id === selectedJobId), [jobOrders, selectedJobId]);
    const selectedItem = useMemo(() => selectedJob?.items.find(item => item.id === selectedItemId), [selectedJob, selectedItemId]);

    const handleJobSelect = (jobId: string) => {
        setSelectedJobId(jobId);
        setSelectedItemId(''); // Reset item when job changes
        const job = jobOrders.find(jo => jo.id === jobId);
        setCertificateData(prev => ({
            ...initialCertificateState,
            customer: job?.customerName || "",
            supplier: businessProfile?.name || "",
        }));
        setJobOrderPopover(false);
    };

    const handleItemSelect = (itemId: string) => {
        setSelectedItemId(itemId);
        const item = selectedJob?.items.find(i => i.id === itemId);
        setCertificateData(prev => ({
            ...prev,
            materialDescription: item?.description || "",
            quantity: item?.quantity.toString() || "",
            scopeOfWork: `SUPPLY OF: ${item?.description || ""}`,
            jobOrderId: selectedJobId,
            jobOrderItemId: itemId,
            threadFeatureATitle: item?.description || "",
            threadFeatureBTitle: item?.description || "",
        }));
        setItemPopover(false);
    };
    
    const handleDataChange = (field: keyof Certificate, value: any) => {
        setCertificateData(prev => ({ ...prev, [field]: value }));
    };

    const handleThreadFeatureChange = (section: 'A' | 'B', feature: string, value: string) => {
        const featureKey = section === 'A' ? 'threadFeaturesA' : 'threadFeaturesB';
        setCertificateData(prev => ({
            ...prev,
            [featureKey]: {
                ...(prev[featureKey] as object),
                [feature]: value
            }
        }));
    };
    
    const handleGeneratePdf = async () => {
        if (!printRef.current || !certificateData || !loggedInUser?.businessId) return;
      
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            const canvas = await html2canvas(content, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: 'a4' });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            const newImgWidth = pdfWidth;
            const newImgHeight = newImgWidth / ratio;
            
            pdf.addImage(imgData, 'PNG', 0, 0, newImgWidth, newImgHeight);
            const pdfBlob = pdf.output('blob');

            const fileName = `certificate-${certificateData.certificateNumber || Date.now()}.pdf`;
            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            
            const url = await getPublicUrl(loggedInUser.businessId, filePath);
            
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
      
        } catch (error: any) {
            toast({ title: "Error Processing PDF", description: `An unexpected error occurred: ${error.message}`, variant: "destructive" });
        } finally {
            setIsGeneratingPdf(false);
            setIsPrintDialogOpen(false);
        }
    };


    const renderFeatureRow = (section: 'A' | 'B', feature: string, label: string) => (
        <div className="grid grid-cols-4 items-center gap-2 border-b py-1">
            <Label className="col-span-2">{label}</Label>
            <RadioGroup
                value={section === 'A' ? certificateData.threadFeaturesA?.[feature] : certificateData.threadFeaturesB?.[feature]}
                onValueChange={(value) => handleThreadFeatureChange(section, feature, value)}
                className="col-span-2 grid grid-cols-3"
            >
                <div className="flex items-center space-x-2"><RadioGroupItem value="AS" id={`${section}-${feature}-as`} /><Label htmlFor={`${section}-${feature}-as`}>AS</Label></div>
                <div className="flex items-center space-x-2"><RadioGroupItem value="NS" id={`${section}-${feature}-ns`} /><Label htmlFor={`${section}-${feature}-ns`}>NS</Label></div>
                <div className="flex items-center space-x-2"><RadioGroupItem value="DIM" id={`${section}-${feature}-dim`} /><Label htmlFor={`${section}-${feature}-dim`}>DIM</Label></div>
            </RadioGroup>
        </div>
    );
    
    return (
        <div className="space-y-8">
            <PageHeader title="Certificate of Conformity" description="Generate certificates for job order items." />

            <Card>
                <CardHeader>
                    <CardTitle>Certificate Details</CardTitle>
                    <CardDescription>Select a job and item, then fill in the certificate information.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* --- Job and Item Selection --- */}
                    <div className="grid md:grid-cols-2 gap-6">
                         <div className="space-y-2">
                            <Label htmlFor="job-order">Job Order</Label>
                            <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                                <PopoverTrigger asChild>
                                    <Button id="job-order" variant="outline" role="combobox" className="w-full justify-between">
                                        <span className="truncate">{selectedJob ? `#${selectedJob.jobOrderNumber} - ${selectedJob.customerName}` : "Select a job order..."}</span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command><CommandInput placeholder="Search jobs..." /><CommandList><CommandEmpty>No job orders found.</CommandEmpty><CommandGroup>
                                        {jobOrders.map(jo => (<CommandItem key={jo.id} value={`${jo.jobOrderNumber} ${jo.customerName}`} onSelect={() => handleJobSelect(jo.id)}><Check className={cn("mr-2 h-4 w-4", selectedJobId === jo.id ? "opacity-100" : "opacity-0")}/>#{jo.jobOrderNumber} - {jo.customerName}</CommandItem>))}
                                    </CommandGroup></CommandList></Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="job-item">Item from Job</Label>
                            <Popover open={itemPopover} onOpenChange={setItemPopover}>
                                <PopoverTrigger asChild>
                                    <Button id="job-item" variant="outline" role="combobox" className="w-full justify-between" disabled={!selectedJob}>
                                        <span className="truncate">{selectedItem?.description || "Select an item..."}</span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command><CommandInput placeholder="Search items..." /><CommandList><CommandEmpty>No items found.</CommandEmpty><CommandGroup>
                                        {selectedJob?.items.map(item => (<CommandItem key={item.id} value={item.description} onSelect={() => handleItemSelect(item.id)}><Check className={cn("mr-2 h-4 w-4", selectedItemId === item.id ? "opacity-100" : "opacity-0")}/>{item.description}</CommandItem>))}
                                    </CommandGroup></CommandList></Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                    
                    <Separator />

                    {/* --- Certificate Form --- */}
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <div className="space-y-2"><Label>Customer</Label><Input value={certificateData.customer} onChange={(e) => handleDataChange('customer', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Supplier</Label><Input value={certificateData.supplier} onChange={(e) => handleDataChange('supplier', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Location</Label><Input value={certificateData.location} onChange={(e) => handleDataChange('location', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Certificate No.</Label><Input value={certificateData.certificateNumber} onChange={(e) => handleDataChange('certificateNumber', e.target.value)} /></div>
                        <div className="space-y-2"><Label>PO Ref</Label><Input value={certificateData.poRef} onChange={(e) => handleDataChange('poRef', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Inspection/Exam. Date</Label><Input type="date" value={certificateData.inspectionDate} onChange={(e) => handleDataChange('inspectionDate', e.target.value)} /></div>
                    </div>

                    <Separator />
                    <h3 className="font-semibold text-lg">Details</h3>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <div className="space-y-2 lg:col-span-3"><Label>Description of material</Label><Input value={certificateData.materialDescription} onChange={(e) => handleDataChange('materialDescription', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Serial/Batch No</Label><Input value={certificateData.serialBatchNo} onChange={(e) => handleDataChange('serialBatchNo', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Quantity</Label><Input value={certificateData.quantity} onChange={(e) => handleDataChange('quantity', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Material Grade</Label><Input value={certificateData.materialGrade} onChange={(e) => handleDataChange('materialGrade', e.target.value)} /></div>
                        <div className="space-y-2 lg:col-span-3"><Label>Scope of Work</Label><Input value={certificateData.scopeOfWork} onChange={(e) => handleDataChange('scopeOfWork', e.target.value)} /></div>
                    </div>

                    <Separator />
                    <h3 className="font-semibold text-lg">Inspection Details</h3>
                    {/* ... Other inspection types and thread features ... */}
                    <div className="grid md:grid-cols-2 gap-8">
                        <div>
                            <Input 
                                className="font-medium mb-2 h-8" 
                                value={certificateData.threadFeatureATitle} 
                                onChange={(e) => handleDataChange('threadFeatureATitle', e.target.value)}
                            />
                            {renderFeatureRow("A", "finishedProfile", "Finished Profile")}
                            {renderFeatureRow("A", "threadProfile", "Thread Profile")}
                            {renderFeatureRow("A", "taper", "Taper")}
                            {renderFeatureRow("A", "outerDiameter", "Outer Diameter")}
                            {renderFeatureRow("A", "counterBoreDepth", "Counter Bore Depth")}
                            {renderFeatureRow("A", "threadLength", "Thread Length")}
                            {renderFeatureRow("A", "boreBackLength", "Bore Back Length")}
                            {renderFeatureRow("A", "boreBackDiameter", "Bore Back Diameter")}
                            {renderFeatureRow("A", "seal", "Seal")}
                            {renderFeatureRow("A", "threadPerInch", "Thread Per Inch")}
                            {renderFeatureRow("A", "lead", "Lead")}
                        </div>
                        <div>
                             <Input 
                                className="font-medium mb-2 h-8" 
                                value={certificateData.threadFeatureBTitle} 
                                onChange={(e) => handleDataChange('threadFeatureBTitle', e.target.value)}
                            />
                            {renderFeatureRow("B", "finishedProfile", "Finished Profile")}
                            {renderFeatureRow("B", "threadProfile", "Thread Profile")}
                            {renderFeatureRow("B", "taper", "Taper")}
                            {renderFeatureRow("B", "shoulderTo1ThreadFlank", "Shoulder to 1\" Thread Flank")}
                            {renderFeatureRow("B", "threadLength", "Thread Length")}
                            {renderFeatureRow("B", "seal", "Seal")}
                            {renderFeatureRow("B", "reliefGrooveWidth", "Relief Groove Width")}
                            {renderFeatureRow("B", "outerDiameter", "Outer Diameter")}
                            {renderFeatureRow("B", "boreBackDiameter", "Bore Back Diameter")}
                            {renderFeatureRow("B", "threadPerInch", "Thread Per Inch")}
                            {renderFeatureRow("B", "lead", "Lead")}
                            {renderFeatureRow("B", "internalDiameter", "Internal Diameter")}
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label>Post-repair Treatment</Label>
                        <RadioGroup value={certificateData.postRepairTreatment} onValueChange={(v) => handleDataChange('postRepairTreatment', v)} className="flex gap-4">
                            <div className="flex items-center space-x-2"><RadioGroupItem value="Not Applicable" id="prt-na" /><Label htmlFor="prt-na">Not Applicable</Label></div>
                            <div className="flex items-center space-x-2"><RadioGroupItem value="Phosphate" id="prt-phos" /><Label htmlFor="prt-phos">Phosphate</Label></div>
                            <div className="flex items-center space-x-2"><RadioGroupItem value="Anneal" id="prt-ann" /><Label htmlFor="prt-ann">Anneal</Label></div>
                            <div className="flex items-center space-x-2"><RadioGroupItem value="Carbonize" id="prt-carb" /><Label htmlFor="prt-carb">Carbonize</Label></div>
                            <div className="flex items-center space-x-2"><RadioGroupItem value="Chrome" id="prt-chrome" /><Label htmlFor="prt-chrome">Chrome</Label></div>
                        </RadioGroup>
                    </div>

                    <Separator />
                    <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label>General Condition</Label>
                            <Input value={certificateData.generalCondition} onChange={(e) => handleDataChange('generalCondition', e.target.value)} />
                        </div>
                        <div className="space-y-2">
                             <Label>Remarks</Label>
                            <Textarea value={certificateData.remarks} onChange={(e) => handleDataChange('remarks', e.target.value)} />
                        </div>
                         <div className="space-y-2">
                            <Label>Inspector Name</Label>
                            <Input value={certificateData.inspectorName} onChange={(e) => handleDataChange('inspectorName', e.target.value)} />
                        </div>
                         <div className="space-y-2">
                            <Label>Inspector Qualification</Label>
                            <Input value={certificateData.inspectorQualification} onChange={(e) => handleDataChange('inspectorQualification', e.target.value)} />
                        </div>
                    </div>

                </CardContent>
                <CardFooter>
                    <Button size="lg" onClick={() => setIsPrintDialogOpen(true)} disabled={!selectedItemId}>
                        <FileSignature className="mr-2 h-5 w-5" />
                        Generate Certificate
                    </Button>
                </CardFooter>
            </Card>
            
            <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle>Print Preview: Certificate of Conformity</DialogTitle>
                    </DialogHeader>
                    <div className="flex-1 min-h-0">
                        <ScrollArea className="h-full bg-secondary rounded-md p-4">
                            <div className="flex justify-center">
                                <PrintableCertificate ref={printRef} data={certificateData as Certificate} />
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                            {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                            {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}


    

    



    