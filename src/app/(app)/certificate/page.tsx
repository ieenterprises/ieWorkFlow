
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
import { JobOrder, JobOrderItem, Certificate, CertificateFeature, CertificateStatusOption } from "@/lib/types";
import { FileSignature, ChevronsUpDown, Check, Loader2, FileDown, PlusCircle, Edit, Trash2, Settings } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { PrintableCertificate } from "@/components/printable-certificate";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useRouter, usePathname } from "next/navigation";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const initialFeaturesA: CertificateFeature[] = [
    { id: '1', name: 'Finished Profile', status: ['AS'] },
    { id: '2', name: 'Thread Profile', status: ['AS'] },
    { id: '3', name: 'Taper', status: ['AS'] },
    { id: '4', name: 'Outer Diameter', status: ['AS'] },
    { id: '5', name: 'Counter Bore Depth', status: ['AS'] },
    { id: '6', name: 'Thread Length', status: ['AS'] },
    { id: '7', name: 'Bore Back Length', status: ['AS'] },
    { id: '8', name: 'Bore Back Diameter', status: ['AS'] },
    { id: '9', name: 'Seal', status: ['AS'] },
    { id: '10', name: 'Thread Per Inch', status: ['AS'] },
    { id: '11', name: 'Lead', status: ['AS'] },
];

const initialFeaturesB: CertificateFeature[] = [
    { id: '12', name: 'Finished Profile', status: ['AS'] },
    { id: '13', name: 'Thread Profile', status: ['AS'] },
    { id: '14', name: 'Taper', status: ['AS'] },
    { id: '15', name: 'Shoulder to 1" Thread Flank', status: ['AS'] },
    { id: '16', name: 'Thread Length', status: ['AS'] },
    { id: '17', name: 'Seal', status: ['AS'] },
    { id: '18', name: 'Relief Groove Width', status: ['AS'] },
    { id: '19', name: 'Outer Diameter', status: ['AS'] },
    { id: '20', name: 'Bore Back Diameter', status: ['AS'] },
    { id: '21', name: 'Thread Per Inch', status: ['AS'] },
    { id: '22', name: 'Lead', status: ['AS'] },
    { id: '23', name: 'Internal Diameter', status: ['AS'] },
];

const initialStatusOptions: Omit<CertificateStatusOption, 'businessId'>[] = [
    { id: '1', name: 'AS' },
    { id: '2', name: 'NS' },
    { id: '3', name: 'DIM' },
    { id: '4', name: 'RE' },
    { id: '5', name: 'MF' },
    { id: '6', name: 'N/A' },
];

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
    visualInspection: "AS",
    mpi: "N/A",
    lpi: "N/A",
    apiSpec72: "N/A",
    apiRp7g: "N/A",
    ds1Cat2: "N/A",
    apiRp5ct: "N/A",
    threadFeatureATitle: "",
    threadFeatureBTitle: "",
    threadFeaturesA: initialFeaturesA,
    threadFeaturesB: initialFeaturesB,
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
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
    const [certificateData, setCertificateData] = useState<Partial<Certificate>>(initialCertificateState);
    const [certificateStatusOptions, setCertificateStatusOptions] = useState(initialStatusOptions);


    const [jobOrderPopover, setJobOrderPopover] = useState(false);
    const [itemPopover, setItemPopover] = useState(false);
    
    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const [isFeatureDialogOpen, setIsFeatureDialogOpen] = useState(false);
    const [editingFeature, setEditingFeature] = useState<{ section: 'A' | 'B', feature: CertificateFeature } | null>(null);

    const [isStatusOptionDialogOpen, setIsStatusOptionDialogOpen] = useState(false);
    const [editingStatusOption, setEditingStatusOption] = useState<Omit<CertificateStatusOption, 'businessId'> | null>(null);

    const selectedJob = useMemo(() => jobOrders.find(jo => jo.id === selectedJobId), [jobOrders, selectedJobId]);
    const selectedItems = useMemo(() => selectedJob?.items.filter(item => selectedItemIds.includes(item.id)) || [], [selectedJob, selectedItemIds]);

    const handleJobSelect = (jobId: string) => {
        setSelectedJobId(jobId);
        setSelectedItemIds([]); // Reset items when job changes
        const job = jobOrders.find(jo => jo.id === jobId);
        setCertificateData(prev => ({
            ...initialCertificateState,
            customer: job?.customerName || "",
            supplier: businessProfile?.name || "",
        }));
        setJobOrderPopover(false);
    };

    const handleItemToggle = (itemId: string) => {
        const newSelectedItemIds = selectedItemIds.includes(itemId)
            ? selectedItemIds.filter(id => id !== itemId)
            : [...selectedItemIds, itemId];
        
        setSelectedItemIds(newSelectedItemIds);
        
        const newSelectedItems = selectedJob?.items.filter(i => newSelectedItemIds.includes(i.id)) || [];

        const combinedDescription = newSelectedItems.map(i => i.description).join(', ');
        const totalQuantity = newSelectedItems.reduce((acc, i) => acc + i.quantity, 0);

        setCertificateData(prev => ({
            ...prev,
            materialDescription: combinedDescription,
            quantity: totalQuantity.toString(),
            scopeOfWork: `SUPPLY OF: ${combinedDescription}`,
            jobOrderId: selectedJobId,
            jobOrderItemId: newSelectedItemIds.join(','), // Store as comma-separated string
            threadFeatureATitle: combinedDescription,
            threadFeatureBTitle: combinedDescription,
        }));
    };
    
    const handleDataChange = (field: keyof Certificate, value: any) => {
        setCertificateData(prev => ({ ...prev, [field]: value }));
    };
    
    const handleFeatureChange = (section: 'A' | 'B', featureId: string, statusValue: string, isChecked: boolean) => {
        const featureKey = section === 'A' ? 'threadFeaturesA' : 'threadFeaturesB';
        setCertificateData(prev => ({
            ...prev,
            [featureKey]: prev[featureKey]?.map(f => {
                if (f.id === featureId) {
                    const currentStatus = f.status || [];
                    const newStatus = isChecked
                        ? [...currentStatus, statusValue]
                        : currentStatus.filter(s => s !== statusValue);
                    return { ...f, status: newStatus };
                }
                return f;
            })
        }));
    };

    const handleOpenFeatureDialog = (section: 'A' | 'B', feature: CertificateFeature | null) => {
        if (feature) {
            setEditingFeature({ section, feature: { ...feature } });
        } else {
            setEditingFeature({ section, feature: { id: Date.now().toString(), name: '', status: ['AS'] } });
        }
        setIsFeatureDialogOpen(true);
    };

    const handleSaveFeature = () => {
        if (!editingFeature) return;
        const { section, feature } = editingFeature;
        const featureKey = section === 'A' ? 'threadFeaturesA' : 'threadFeaturesB';
        
        setCertificateData(prev => {
            const features = prev[featureKey] || [];
            const exists = features.some(f => f.id === feature.id);
            if (exists) {
                return { ...prev, [featureKey]: features.map(f => f.id === feature.id ? feature : f) };
            } else {
                return { ...prev, [featureKey]: [...features, feature] };
            }
        });

        setIsFeatureDialogOpen(false);
        setEditingFeature(null);
    };

    const handleDeleteFeature = (section: 'A' | 'B', featureId: string) => {
        const featureKey = section === 'A' ? 'threadFeaturesA' : 'threadFeaturesB';
        setCertificateData(prev => ({
            ...prev,
            [featureKey]: prev[featureKey]?.filter(f => f.id !== featureId)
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

    const handleOpenStatusOptionDialog = (option: Omit<CertificateStatusOption, 'businessId'> | null) => {
        setEditingStatusOption(option);
        setIsStatusOptionDialogOpen(true);
    };

    const handleSaveStatusOption = () => {
        if (!editingStatusOption?.name) return;

        if (editingStatusOption.id) {
            // Update existing
            setCertificateStatusOptions(prev => prev.map(opt => opt.id === editingStatusOption.id ? editingStatusOption : opt));
        } else {
            // Add new
            setCertificateStatusOptions(prev => [...prev, { ...editingStatusOption, id: Date.now().toString() }]);
        }
        setEditingStatusOption(null); // Clear editing state after save
    };

    const handleDeleteStatusOption = (optionId: string) => {
        setCertificateStatusOptions(prev => prev.filter(opt => opt.id !== optionId));
    };


    const renderFeatureRow = (section: 'A' | 'B', feature: CertificateFeature) => (
        <div key={feature.id} className="grid grid-cols-1 md:grid-cols-2 items-center gap-4 border-b py-2">
            <Label className="truncate font-medium">{feature.name}</Label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {(certificateStatusOptions || []).map(opt => (
                    <div key={opt.id} className="flex items-center space-x-2">
                        <Checkbox
                            id={`${section}-${feature.id}-${opt.name}`}
                            checked={(feature.status || []).includes(opt.name)}
                            onCheckedChange={(checked) => handleFeatureChange(section, feature.id, opt.name, !!checked)}
                        />
                        <Label htmlFor={`${section}-${feature.id}-${opt.name}`} className="text-sm font-normal">
                            {opt.name}
                        </Label>
                    </div>
                ))}
                <div className="flex gap-1 ml-auto">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleOpenFeatureDialog(section, feature)}><Edit className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteFeature(section, feature.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
            </div>
        </div>
    );
    
    return (
        <div className="space-y-8">
            <PageHeader title="Certificate of Conformity" description="Generate certificates for job order items." />

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle>Certificate Details</CardTitle>
                            <CardDescription>Select a job and item(s), then fill in the certificate information.</CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => handleOpenStatusOptionDialog(null)}>
                            <Settings className="mr-2 h-4 w-4" /> Manage Status Options
                        </Button>
                    </div>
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
                            <Label htmlFor="job-item">Item(s) from Job</Label>
                            <Popover open={itemPopover} onOpenChange={setItemPopover}>
                                <PopoverTrigger asChild>
                                    <Button id="job-item" variant="outline" role="combobox" className="w-full justify-between" disabled={!selectedJob}>
                                        <span className="truncate">
                                            {selectedItems.length > 0
                                                ? `${selectedItems.length} item(s) selected`
                                                : "Select item(s)..."}
                                        </span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search items..." />
                                        <CommandList>
                                            <CommandEmpty>No items found.</CommandEmpty>
                                            <CommandGroup>
                                                {selectedJob?.items.map(item => (
                                                    <CommandItem 
                                                        key={item.id} 
                                                        value={item.description} 
                                                        onSelect={() => handleItemToggle(item.id)}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", selectedItemIds.includes(item.id) ? "opacity-100" : "opacity-0")}/>
                                                        {item.description}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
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
                        <div className="space-y-2 lg:col-span-2"><Label>Scope of Work</Label><Input value={certificateData.scopeOfWork} onChange={(e) => handleDataChange('scopeOfWork', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Type of Inspection</Label><Input value={certificateData.typeOfInspection} onChange={(e) => handleDataChange('typeOfInspection', e.target.value)} /></div>
                    </div>
                    
                    <Separator />
                     <h3 className="font-semibold text-lg">Standard Inspection</h3>
                     <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="space-y-2">
                            <Label>Visual Inspection</Label>
                            <Select value={certificateData.visualInspection} onValueChange={(value) => handleDataChange('visualInspection', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>MPI</Label>
                            <Select value={certificateData.mpi} onValueChange={(value) => handleDataChange('mpi', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>LPI</Label>
                             <Select value={certificateData.lpi} onValueChange={(value) => handleDataChange('lpi', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>API Spec 7-2</Label>
                            <Select value={certificateData.apiSpec72} onValueChange={(value) => handleDataChange('apiSpec72', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>API RP7G</Label>
                             <Select value={certificateData.apiRp7g} onValueChange={(value) => handleDataChange('apiRp7g', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>DS-1 CAT 2</Label>
                            <Select value={certificateData.ds1Cat2} onValueChange={(value) => handleDataChange('ds1Cat2', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label>API RP 5CT</Label>
                            <Select value={certificateData.apiRp5ct} onValueChange={(value) => handleDataChange('apiRp5ct', value)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{(certificateStatusOptions || []).map(opt => <SelectItem key={opt.id} value={opt.name}>{opt.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                    </div>


                    <Separator />
                    <h3 className="font-semibold text-lg">Inspection Details</h3>
                    <div className="grid md:grid-cols-2 gap-8">
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <Input 
                                    className="font-medium h-8 flex-1" 
                                    value={certificateData.threadFeatureATitle} 
                                    onChange={(e) => handleDataChange('threadFeatureATitle', e.target.value)}
                                />
                                <Button size="sm" variant="outline" className="ml-2" onClick={() => handleOpenFeatureDialog('A', null)}><PlusCircle className="mr-2 h-4 w-4"/>Add</Button>
                            </div>
                            {(certificateData.threadFeaturesA || []).map(feature => renderFeatureRow("A", feature))}
                        </div>
                        <div>
                             <div className="flex items-center justify-between mb-2">
                                <Input 
                                    className="font-medium h-8 flex-1" 
                                    value={certificateData.threadFeatureBTitle} 
                                    onChange={(e) => handleDataChange('threadFeatureBTitle', e.target.value)}
                                />
                                <Button size="sm" variant="outline" className="ml-2" onClick={() => handleOpenFeatureDialog('B', null)}><PlusCircle className="mr-2 h-4 w-4"/>Add</Button>
                            </div>
                            {(certificateData.threadFeaturesB || []).map(feature => renderFeatureRow("B", feature))}
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label>Post-repair Treatment</Label>
                        <Textarea value={certificateData.postRepairTreatment} onChange={(e) => handleDataChange('postRepairTreatment', e.target.value)} />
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
                    <Button size="lg" onClick={() => setIsPrintDialogOpen(true)} disabled={selectedItemIds.length === 0}>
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

            <Dialog open={isFeatureDialogOpen} onOpenChange={setIsFeatureDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingFeature?.feature.id ? 'Edit Feature' : 'Add New Feature'}</DialogTitle>
                    </DialogHeader>
                    {editingFeature && (
                         <div className="py-4 space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="feature-name">Feature Name</Label>
                                <Input 
                                    id="feature-name"
                                    value={editingFeature.feature.name}
                                    onChange={(e) => setEditingFeature(prev => prev ? { ...prev, feature: { ...prev.feature, name: e.target.value }} : null)}
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsFeatureDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveFeature}>Save Feature</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Manage Status Options Dialog */}
            <Dialog open={isStatusOptionDialogOpen} onOpenChange={setIsStatusOptionDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Manage Certificate Status Options</DialogTitle>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="flex items-center gap-2">
                            <Input
                                placeholder={editingStatusOption ? "Enter new name..." : "New status option name..."}
                                value={editingStatusOption?.name || ''}
                                onChange={(e) => setEditingStatusOption(prev => ({ ...(prev || { id: '', name: '' }), name: e.target.value }))}
                            />
                            <Button onClick={handleSaveStatusOption}>
                                {editingStatusOption?.id ? "Update" : "Add"}
                            </Button>
                            {editingStatusOption && (
                                <Button variant="ghost" onClick={() => setEditingStatusOption(null)}>Cancel</Button>
                            )}
                        </div>
                        <ScrollArea className="h-48">
                            <div className="space-y-2 pr-4">
                            {certificateStatusOptions.map(opt => (
                                <div key={opt.id} className="flex items-center justify-between p-2 rounded-md bg-muted/50">
                                    <span className="font-medium">{opt.name}</span>
                                    <div className="flex gap-1">
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenStatusOptionDialog(opt)}>
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteStatusOption(opt.id)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsStatusOptionDialogOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}

    
