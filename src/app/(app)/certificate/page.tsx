
"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, Certificate, CertificateFeature, CertificateStatusOption, CustomSupplierProfile, CustomCertificateSection, DocumentReference } from "@/lib/types";
import { FileSignature, ChevronsUpDown, Check, Loader2, FileDown, PlusCircle, Edit, Trash2, ListPlus, FileSpreadsheet } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";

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

const initialStatusOptions: CertificateStatusOption[] = [
    { id: '1', name: 'AS' },
    { id: '2', name: 'NS' },
    { id: '3', name: 'DIM' },
];

const initialInspectionTypes: CertificateStatusOption[] = [
    { id: 't1', name: 'Visual Inspection' },
    { id: 't2', name: 'MPI' },
    { id: 't3', name: 'LPI' },
    { id: 't4', name: 'API Spec 7-2' },
];

const initialPostRepairTreatments: CertificateStatusOption[] = [
    { id: 'p1', name: 'Not Applicable' },
    { id: 'p2', name: 'Phosphate' },
    { id: 'p3', name: 'Anneal' },
];

const initialGeneralConditions: CertificateStatusOption[] = [
    { id: 'gc1', name: 'Acceptable for service' },
    { id: 'gc2', name: 'Requires minor repairs' },
    { id: 'gc3', name: 'Not suitable for service' },
];

const initialCertificateState: Partial<Certificate> = {
    customer: "",
    customerInitial: "",
    supplier: "",
    supplierInitial: "",
    location: "",
    certificateNumber: "",
    poRef: "",
    inspectionDate: new Date().toISOString().split('T')[0],
    materialDescription: "",
    serialBatchNo: [''], // Start with one serial number input
    quantity: "",
    materialGrade: "",
    scopeOfWork: "",
    typeOfInspection: [],
    postRepairTreatment: [],
    threadFeatureATitle: "",
    threadFeatureBTitle: "",
    threadFeaturesA: initialFeaturesA,
    threadFeaturesB: initialFeaturesB,
    customSections: [],
    generalCondition: "Acceptable for service.",
    selectedGeneralConditions: [],
    remarks: "I certify that the item(s) described above has (have) been fully examined and found in conformance with the prescribed specification.",
    inspectorName: "",
    inspectorQualification: "",
    jobOrderId: "",
    jobOrderItemId: "",
    isoLogoUrl: null,
    useBusinessProfile: true,
    customSupplierProfile: null,
};


type OptionManagerType = 'inspectionStatus' | 'inspectionType' | 'postRepair' | 'generalCondition' | 'custom';

export default function CertificatePage() {
    const { jobOrders, businessProfile, loggedInUser } = useSettings();
    const [selectedJobId, setSelectedJobId] = useState<string>('');
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
    const [certificateData, setCertificateData] = useState<Partial<Certificate>>(initialCertificateState);
    const [isoLogoFile, setIsoLogoFile] = useState<File | null>(null);
    const [isoLogoPreviewUrl, setIsoLogoPreviewUrl] = useState<string | null>(null);

    const [customSupplierLogoFile, setCustomSupplierLogoFile] = useState<File | null>(null);
    const [customSupplierLogoPreviewUrl, setCustomSupplierLogoPreviewUrl] = useState<string | null>(null);

    const [certNumberSuffix, setCertNumberSuffix] = useState('');
    const [serialNumberSuffixes, setSerialNumberSuffixes] = useState<string[]>(['']);
    
    // State for dynamic options
    const [inspectionStatusOptions, setInspectionStatusOptions] = useState<CertificateStatusOption[]>(initialStatusOptions);
    const [inspectionTypeOptions, setInspectionTypeOptions] = useState<CertificateStatusOption[]>(initialInspectionTypes);
    const [postRepairOptions, setPostRepairOptions] = useState<CertificateStatusOption[]>(initialPostRepairTreatments);
    const [generalConditionOptions, setGeneralConditionOptions] = useState<CertificateStatusOption[]>(initialGeneralConditions);

    const [jobOrderPopover, setJobOrderPopover] = useState(false);
    const [itemPopover, setItemPopover] = useState(false);
    
    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const [isFeatureDialogOpen, setIsFeatureDialogOpen] = useState(false);
    const [editingFeature, setEditingFeature] = useState<{ section: 'A' | 'B', feature: CertificateFeature } | null>(null);

    const [isOptionManagerOpen, setIsOptionManagerOpen] = useState(false);
    const [optionManagerType, setOptionManagerType] = useState<OptionManagerType>('inspectionStatus');
    const [editingOption, setEditingOption] = useState<CertificateStatusOption | null>(null);
    const [currentCustomSectionId, setCurrentCustomSectionId] = useState<string | null>(null);


    const selectedJob = useMemo(() => jobOrders.find(jo => jo.id === selectedJobId), [jobOrders, selectedJobId]);
    const selectedItems = useMemo(() => selectedJob?.items.filter(item => selectedItemIds.includes(item.id)) || [], [selectedJob, selectedItemIds]);

    // Set supplier based on toggle
    useEffect(() => {
        if (certificateData.useBusinessProfile) {
            handleDataChange('supplier', businessProfile?.name || "");
        } else {
            handleDataChange('supplier', certificateData.customSupplierProfile?.name || "");
        }
    }, [certificateData.useBusinessProfile, businessProfile, certificateData.customSupplierProfile?.name]);
    
    // Create a local URL for previewing the logo instantly
    useEffect(() => {
        if (isoLogoFile) {
            const objectUrl = URL.createObjectURL(isoLogoFile);
            setIsoLogoPreviewUrl(objectUrl);
            return () => URL.revokeObjectURL(objectUrl);
        }
        setIsoLogoPreviewUrl(null);
    }, [isoLogoFile]);

    // Create a local URL for custom supplier logo
    useEffect(() => {
        if (customSupplierLogoFile) {
            const objectUrl = URL.createObjectURL(customSupplierLogoFile);
            setCustomSupplierLogoPreviewUrl(objectUrl);
            return () => URL.revokeObjectURL(objectUrl);
        }
        setCustomSupplierLogoPreviewUrl(null);
    }, [customSupplierLogoFile]);
    
    // Effect to auto-format certificate number and serial numbers
    useEffect(() => {
        const { supplierInitial, customerInitial } = certificateData;
        const certPrefix = `${supplierInitial || ''}${customerInitial ? '-' + customerInitial : ''}${supplierInitial || customerInitial ? '-' : ''}`;
        const serialPrefix = `${supplierInitial || ''}${customerInitial ? '/' + customerInitial : ''}${supplierInitial || customerInitial ? '/' : ''}`;

        setCertificateData(prev => ({
            ...prev,
            certificateNumber: certPrefix + certNumberSuffix,
            serialBatchNo: serialNumberSuffixes.map(suffix => serialPrefix + suffix),
        }));
    }, [certificateData.supplierInitial, certificateData.customerInitial, certNumberSuffix, serialNumberSuffixes]);


    const handleJobSelect = (jobId: string) => {
        setSelectedJobId(jobId);
        setSelectedItemIds([]); // Reset items when job changes
        const job = jobOrders.find(jo => jo.id === jobId);
        setCertificateData(prev => ({
            ...initialCertificateState,
            customer: job?.customerName || "",
            supplier: businessProfile?.name || "",
            useBusinessProfile: true, // Reset to default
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

        handleQuantityChange(totalQuantity);

        setCertificateData(prev => ({
            ...prev,
            materialDescription: combinedDescription,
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

    const handleQuantityChange = (value: string | number) => {
        const newQuantity = typeof value === 'string' ? parseInt(value, 10) : value;
        
        if (isNaN(newQuantity) || newQuantity < 0) {
            setCertificateData(prev => ({ ...prev, quantity: '', serialBatchNo: [''] }));
            setSerialNumberSuffixes(['']);
            return;
        }

        const numInputs = Math.max(1, newQuantity);
        const newSuffixes = Array(numInputs).fill('');
        const newSerialNumbers = Array(numInputs).fill('');

        // Preserve existing values
        for (let i = 0; i < Math.min(serialNumberSuffixes.length, numInputs); i++) {
            newSuffixes[i] = serialNumberSuffixes[i];
        }
        
        const { supplierInitial, customerInitial } = certificateData;
        const serialPrefix = `${supplierInitial || ''}${customerInitial ? '/' + customerInitial : ''}${supplierInitial || customerInitial ? '/' : ''}`;

        setSerialNumberSuffixes(newSuffixes);
        setCertificateData(prev => ({
            ...prev,
            quantity: newQuantity > 0 ? newQuantity.toString() : '',
            serialBatchNo: newSuffixes.map(s => serialPrefix + s)
        }));
    };

    const handleSerialNumberChange = (index: number, value: string) => {
        const { supplierInitial, customerInitial } = certificateData;
        const serialPrefix = `${supplierInitial || ''}${customerInitial ? '/' + customerInitial : ''}${supplierInitial || customerInitial ? '/' : ''}`;

        const newSuffixes = [...serialNumberSuffixes];
        // Store only the part of the value that comes after the prefix
        newSuffixes[index] = value.startsWith(serialPrefix) ? value.substring(serialPrefix.length) : value;
        setSerialNumberSuffixes(newSuffixes);
    };

    const handleCertificateNumberChange = (value: string) => {
        const { supplierInitial, customerInitial } = certificateData;
        const certPrefix = `${supplierInitial || ''}${customerInitial ? '-' + customerInitial : ''}${supplierInitial || customerInitial ? '-' : ''}`;

        // Store only the part of the value that comes after the prefix
        const newSuffix = value.startsWith(certPrefix) ? value.substring(certPrefix.length) : value;
        setCertNumberSuffix(newSuffix);
    };

    const handleCustomSupplierChange = (field: keyof CustomSupplierProfile, value: string) => {
        setCertificateData(prev => ({
            ...prev,
            customSupplierProfile: {
                ...(prev.customSupplierProfile || { name: '', slogan: '' }),
                [field]: value,
            },
            // Also update the main supplier field if the name is changed
            ...(field === 'name' && { supplier: value })
        }));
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
    
    const handleAddCustomSection = () => {
        const newSection: CustomCertificateSection = {
            id: Date.now().toString(),
            title: 'New Section',
            content: '',
            options: [],
            selectedOptions: [],
        };
        handleDataChange('customSections', [...(certificateData.customSections || []), newSection]);
    };

    const handleDeleteCustomSection = (sectionId: string) => {
        handleDataChange('customSections', (certificateData.customSections || []).filter(s => s.id !== sectionId));
    };

    const handlePrepareAndGeneratePdf = async () => {
        if (!loggedInUser?.businessId) return;

        setIsGeneratingPdf(true);
        let finalCertificateData = { ...certificateData };

        try {
            if (isoLogoFile) {
                const logoPath = `certificate_logos/iso_${Date.now()}_${isoLogoFile.name}`;
                await uploadFile(loggedInUser.businessId, 'certificate_logos', isoLogoFile, () => {});
                const logoUrl = await getPublicUrl(loggedInUser.businessId, `certificate_logos/${isoLogoFile.name}`);
                finalCertificateData.isoLogoUrl = logoUrl;
            }

            if (customSupplierLogoFile && !certificateData.useBusinessProfile) {
                const logoPath = `certificate_logos/custom_${Date.now()}_${customSupplierLogoFile.name}`;
                await uploadFile(loggedInUser.businessId, `certificate_logos`, customSupplierLogoFile, () => {});
                const logoUrl = await getPublicUrl(loggedInUser.businessId, `certificate_logos/${customSupplierLogoFile.name}`);
                finalCertificateData.customSupplierProfile = {
                    ...(finalCertificateData.customSupplierProfile || { name: '', slogan: '' }),
                    logoUrl: logoUrl,
                };
            }
            
            setCertificateData(finalCertificateData); // Update state to pass to printable component
            await generatePdf(finalCertificateData as Certificate);
            
        } catch (error: any) {
              console.error("Application error:", error);
             toast({ title: "Error Processing PDF", description: `An unexpected error occurred: ${error.message}`, variant: "destructive" });
             setIsGeneratingPdf(false);
        }
    };
    
    const generatePdf = async (certDataForUpload: Certificate) => {
        if (!printRef.current) return;
        
        try {
            const content = printRef.current;
            const canvas = await html2canvas(content, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: 'a4' });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            
            const margin = 12.7 * (96 / 25.4); // 0.5 inch in pixels (assuming 96 DPI)
            const usableWidth = pdfWidth - (margin * 2);
            const usableHeight = pdfHeight - (margin * 2);
            
            const ratio = canvas.width / canvas.height;
            const newImgWidth = usableWidth;
            const newImgHeight = newImgWidth / ratio;
            
            pdf.addImage(imgData, 'PNG', margin, margin, newImgWidth, newImgHeight);
            
            // Mask margins
            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, pdfWidth, margin, 'F');
            pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
            pdf.rect(0, 0, margin, pdfHeight, 'F');
            pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');

            const pdfBlob = pdf.output('blob');

            const fileName = `certificate-${certDataForUpload.certificateNumber || Date.now()}.pdf`;
            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser!.businessId!, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            
            const url = await getPublicUrl(loggedInUser!.businessId!, filePath);
            
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
      
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Generating PDF", description: `An unexpected error occurred: ${error.message}`, variant: "destructive" });
        } finally {
            setIsGeneratingPdf(false);
            setIsPrintDialogOpen(false);
        }
    };

    const handleGenerateExcel = async () => {
        if (!printRef.current) return;
        
        setIsGeneratingExcel(true);
        try {
            const content = printRef.current.innerHTML;
            const excelHeader = `
                <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                <head>
                    <meta charset="utf-8">
                    <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Sheet1</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
                    <style>
                        table { border-collapse: collapse; width: 100%; }
                        th, td { border: 1px solid black; padding: 5px; }
                        .no-border { border: none; }
                    </style>
                </head>
                <body>${content}</body>
                </html>
            `;
            const blob = new Blob([excelHeader], { type: 'application/vnd.ms-excel' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `Certificate-${certificateData.certificateNumber || Date.now()}.xls`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast({ title: "Excel Downloaded", description: "Your certificate has been exported to Excel." });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingExcel(false);
        }
    };
    
    const handleOpenOptionManager = (type: OptionManagerType, sectionId?: string) => {
        setOptionManagerType(type);
        setCurrentCustomSectionId(sectionId || null);
        setEditingOption(null);
        setIsOptionManagerOpen(true);
    };
    
    const handleSaveOption = () => {
        if (!editingOption?.name) return;

        const getManager = () => {
            switch (optionManagerType) {
                case 'inspectionStatus': return { options: inspectionStatusOptions, setter: setInspectionStatusOptions };
                case 'inspectionType': return { options: inspectionTypeOptions, setter: setInspectionTypeOptions };
                case 'postRepair': return { options: postRepairOptions, setter: setPostRepairOptions };
                case 'generalCondition': return { options: generalConditionOptions, setter: setGeneralConditionOptions };
                case 'custom': {
                    const customSection = (certificateData.customSections || []).find(s => s.id === currentCustomSectionId);
                    const setter = (updater: (prev: CertificateStatusOption[]) => CertificateStatusOption[]) => {
                        const newSections = (certificateData.customSections || []).map(s => {
                            if (s.id === currentCustomSectionId) {
                                return { ...s, options: updater(s.options || []) };
                            }
                            return s;
                        });
                        handleDataChange('customSections', newSections);
                    };
                    return { options: customSection?.options || [], setter };
                }
            }
        };

        const { options, setter } = getManager();
        
        setter(prevOptions => {
            if (editingOption.id) { // Update existing
                return prevOptions.map(opt => opt.id === editingOption.id ? editingOption : opt);
            } else { // Add new
                return [...prevOptions, { ...editingOption, id: Date.now().toString() }];
            }
        });
        
        setEditingOption(null);
    };

    const handleDeleteOption = (optionId: string) => {
        const getManager = () => {
            switch (optionManagerType) {
                case 'inspectionStatus': return { setter: setInspectionStatusOptions };
                case 'inspectionType': return { setter: setInspectionTypeOptions };
                case 'postRepair': return { setter: setPostRepairOptions };
                case 'generalCondition': return { setter: setGeneralConditionOptions };
                case 'custom': {
                    const setter = (updater: (prev: CertificateStatusOption[]) => CertificateStatusOption[]) => {
                        const newSections = (certificateData.customSections || []).map(s => {
                            if (s.id === currentCustomSectionId) {
                                return { ...s, options: updater(s.options || []) };
                            }
                            return s;
                        });
                        handleDataChange('customSections', newSections);
                    };
                    return { setter };
                }
            }
        };
        const { setter } = getManager();
        setter(prev => prev.filter(opt => opt.id !== optionId));
    };

    const handleChecklistChange = (field: 'typeOfInspection' | 'postRepairTreatment' | 'selectedGeneralConditions', value: string, isChecked: boolean) => {
        setCertificateData(prev => {
            const currentValues = (prev[field] || []) as string[];
            const newValues = isChecked
                ? [...currentValues, value]
                : currentValues.filter(v => v !== value);
            return { ...prev, [field]: newValues };
        });
    };

    const handleCustomSectionChecklistChange = (sectionId: string, value: string, isChecked: boolean) => {
        const newSections = (certificateData.customSections || []).map(s => {
            if (s.id === sectionId) {
                const currentValues = s.selectedOptions || [];
                const newValues = isChecked
                    ? [...currentValues, value]
                    : currentValues.filter(v => v !== value);
                return { ...s, selectedOptions: newValues };
            }
            return s;
        });
        handleDataChange('customSections', newSections);
    };
    
    // Combine form data with the logo preview URLs for rendering
    const printableCertificateData: Certificate = {
        ...(certificateData as Certificate),
        isoLogoUrl: isoLogoPreviewUrl || certificateData.isoLogoUrl,
        customSupplierProfile: {
            ...(certificateData.customSupplierProfile || { name: '', slogan: '' }),
            logoUrl: customSupplierLogoPreviewUrl || certificateData.customSupplierProfile?.logoUrl
        }
    };


    const renderFeatureRow = (section: 'A' | 'B', feature: CertificateFeature) => (
        <div key={feature.id} className="grid grid-cols-1 md:grid-cols-2 items-center gap-4 border-b py-2">
            <Label className="truncate font-medium">{feature.name}</Label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {(inspectionStatusOptions || []).map(opt => (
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
                         <div className="flex items-center space-x-2">
                            <Switch
                                id="use-business-profile"
                                checked={certificateData.useBusinessProfile}
                                onCheckedChange={(checked) => handleDataChange('useBusinessProfile', checked)}
                            />
                            <Label htmlFor="use-business-profile">Use my business profile as Supplier</Label>
                        </div>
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
                     {!certificateData.useBusinessProfile && (
                        <div className="p-4 border border-dashed rounded-lg space-y-4">
                            <h3 className="font-semibold text-lg">Custom Supplier Details</h3>
                            <div className="grid md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Supplier Name</Label>
                                    <Input value={certificateData.customSupplierProfile?.name || ''} onChange={(e) => handleCustomSupplierChange('name', e.target.value)} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Supplier Logo</Label>
                                    <div className="flex items-center gap-2">
                                        <Input type="file" accept="image/*" onChange={(e) => setCustomSupplierLogoFile(e.target.files ? e.target.files[0] : null)} className="flex-1" />
                                        {customSupplierLogoFile && <Button variant="ghost" size="sm" onClick={() => setCustomSupplierLogoFile(null)}>Remove</Button>}
                                    </div>
                                </div>
                                <div className="space-y-2 md:col-span-2">
                                    <Label>Supplier Slogan/Motto</Label>
                                    <Input value={certificateData.customSupplierProfile?.slogan || ''} onChange={(e) => handleCustomSupplierChange('slogan', e.target.value)} />
                                </div>
                                <div className="space-y-2 md:col-span-2">
                                    <Label>Supplier Address</Label>
                                    <Input value={certificateData.customSupplierProfile?.address || ''} onChange={(e) => handleCustomSupplierChange('address', e.target.value)} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Supplier Email</Label>
                                    <Input type="email" value={certificateData.customSupplierProfile?.email || ''} onChange={(e) => handleCustomSupplierChange('email', e.target.value)} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Supplier Phone</Label>
                                    <Input type="tel" value={certificateData.customSupplierProfile?.phone || ''} onChange={(e) => handleCustomSupplierChange('phone', e.target.value)} />
                                </div>
                            </div>
                        </div>
                    )}
                    <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-6 items-end">
                        <div className="space-y-2 md:col-span-2 lg:col-span-2"><Label>Customer</Label><Input value={certificateData.customer} onChange={(e) => handleDataChange('customer', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Initial</Label><Input value={certificateData.customerInitial} onChange={(e) => handleDataChange('customerInitial', e.target.value.toUpperCase())} /></div>
                        <div></div> {/* Empty div for spacing */}

                        <div className="space-y-2 md:col-span-2 lg:col-span-2"><Label>Supplier</Label><Input value={certificateData.supplier} onChange={(e) => handleDataChange('supplier', e.target.value)} readOnly={certificateData.useBusinessProfile} /></div>
                        <div className="space-y-2"><Label>Initial</Label><Input value={certificateData.supplierInitial} onChange={(e) => handleDataChange('supplierInitial', e.target.value.toUpperCase())} /></div>
                        <div className="space-y-2"><Label>Location</Label><Input value={certificateData.location} onChange={(e) => handleDataChange('location', e.target.value)} /></div>
                        
                        <div className="space-y-2"><Label>Certificate No.</Label><Input value={certificateData.certificateNumber} onChange={(e) => handleCertificateNumberChange(e.target.value)} /></div>
                        <div className="space-y-2"><Label>PO Ref</Label><Input value={certificateData.poRef} onChange={(e) => handleDataChange('poRef', e.target.value)} /></div>
                        <div className="space-y-2"><Label>Inspection/Exam. Date</Label><Input type="date" value={certificateData.inspectionDate} onChange={(e) => handleDataChange('inspectionDate', e.target.value)} /></div>

                        <div className="space-y-2 col-span-1 md:col-span-full">
                            <Label htmlFor="iso-logo">ISO Certification Logo (Optional)</Label>
                            <div className="flex items-center gap-2">
                                <Input id="iso-logo" type="file" accept="image/*" onChange={(e) => setIsoLogoFile(e.target.files ? e.target.files[0] : null)} className="flex-1" />
                                {isoLogoFile && <Button variant="ghost" size="sm" onClick={() => setIsoLogoFile(null)}>Remove</Button>}
                            </div>
                        </div>
                    </div>

                    <Separator />
                    <h3 className="font-semibold text-lg">Details</h3>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <div className="space-y-2 lg:col-span-3"><Label>Description of material</Label><Input value={certificateData.materialDescription} onChange={(e) => handleDataChange('materialDescription', e.target.value)} /></div>
                        
                        <div className="lg:col-span-3 space-y-4">
                            <div className="grid md:grid-cols-4 gap-6">
                                <div className="space-y-2">
                                    <Label>Quantity</Label>
                                    <Input value={certificateData.quantity} onChange={(e) => handleQuantityChange(e.target.value)} type="number" min="0"/>
                                </div>
                                <div className="space-y-2 md:col-span-3">
                                    <Label>Material Grade</Label>
                                    <Input value={certificateData.materialGrade} onChange={(e) => handleDataChange('materialGrade', e.target.value)} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Serial/Batch No(s)</Label>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                                {Array.isArray(certificateData.serialBatchNo) && certificateData.serialBatchNo.map((serial, index) => (
                                    <Input 
                                        key={index}
                                        value={serial} 
                                        onChange={(e) => handleSerialNumberChange(index, e.target.value)}
                                        placeholder={`Serial/Batch No. ${index + 1}`}
                                    />
                                ))}
                                </div>
                            </div>
                        </div>
                        <div className="space-y-2 lg:col-span-2"><Label>Scope of Work</Label><Input value={certificateData.scopeOfWork} onChange={(e) => handleDataChange('scopeOfWork', e.target.value)} /></div>
                    </div>


                    <Separator />
                     <div>
                        <div className="flex items-center gap-4 mb-2">
                           <h3 className="font-semibold text-lg">Type of Inspection</h3>
                           <Button variant="outline" size="sm" onClick={() => handleOpenOptionManager('inspectionType')}><ListPlus className="mr-2 h-4 w-4"/>Manage Types</Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 border rounded-md">
                            {(inspectionTypeOptions || []).map(opt => (
                                <div key={opt.id} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`type-${opt.id}`}
                                        checked={(certificateData.typeOfInspection || []).includes(opt.name)}
                                        onCheckedChange={(checked) => handleChecklistChange('typeOfInspection', opt.name, !!checked)}
                                    />
                                    <Label htmlFor={`type-${opt.id}`} className="font-normal">{opt.name}</Label>
                                </div>
                            ))}
                        </div>
                    </div>

                    <Separator />
                     <div>
                        <div className="flex items-center gap-4 mb-2">
                            <h3 className="font-semibold text-lg">Inspection Details</h3>
                             <Button variant="outline" size="sm" onClick={() => handleOpenOptionManager('inspectionStatus')}>
                                <ListPlus className="mr-2 h-4 w-4" /> Manage Status Options
                            </Button>
                        </div>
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
                    </div>
                     <div>
                        <div className="flex items-center gap-4 mb-2">
                           <h3 className="font-semibold text-lg">Post-repair Treatment</h3>
                           <Button variant="outline" size="sm" onClick={() => handleOpenOptionManager('postRepair')}><ListPlus className="mr-2 h-4 w-4"/>Manage Treatments</Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 border rounded-md">
                            {(postRepairOptions || []).map(opt => (
                                <div key={opt.id} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`post-repair-${opt.id}`}
                                        checked={(certificateData.postRepairTreatment || []).includes(opt.name)}
                                        onCheckedChange={(checked) => handleChecklistChange('postRepairTreatment', opt.name, !!checked)}
                                    />
                                    <Label htmlFor={`post-repair-${opt.id}`} className="font-normal">{opt.name}</Label>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    <Separator />
                    <div>
                        <div className="flex items-center gap-4 mb-2">
                            <h3 className="font-semibold text-lg">Custom Sections</h3>
                            <Button variant="outline" size="sm" onClick={handleAddCustomSection}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Custom Section
                            </Button>
                        </div>
                        <div className="space-y-4">
                           {(certificateData.customSections || []).map((section, index) => (
                                <div key={section.id} className="p-4 border rounded-lg space-y-4 relative">
                                    <div className="absolute top-2 right-2 flex gap-1">
                                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDeleteCustomSection(section.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <Input
                                            value={section.title}
                                            onChange={(e) => {
                                                const newSections = (certificateData.customSections || []).map(s =>
                                                    s.id === section.id ? { ...s, title: e.target.value } : s
                                                );
                                                handleDataChange('customSections', newSections);
                                            }}
                                            placeholder="Enter a title for this section"
                                            className="font-semibold border-0 border-b-2 rounded-none px-0 focus-visible:ring-0 text-base"
                                        />
                                        <Button variant="outline" size="sm" onClick={() => handleOpenOptionManager('custom', section.id)}>
                                            <ListPlus className="mr-2 h-4 w-4"/>Manage Options
                                        </Button>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-2 border rounded-md">
                                        {(section.options || []).map(opt => (
                                            <div key={opt.id} className="flex items-center space-x-2">
                                                <Checkbox
                                                    id={`custom-${section.id}-${opt.id}`}
                                                    checked={(section.selectedOptions || []).includes(opt.name)}
                                                    onCheckedChange={(checked) => handleCustomSectionChecklistChange(section.id, opt.name, !!checked)}
                                                />
                                                <Label htmlFor={`custom-${section.id}-${opt.id}`} className="font-normal">{opt.name}</Label>
                                            </div>
                                        ))}
                                    </div>
                                    <Textarea
                                        value={section.content}
                                        onChange={(e) => {
                                            const newSections = (certificateData.customSections || []).map(s => 
                                                s.id === section.id ? { ...s, content: e.target.value } : s
                                            );
                                            handleDataChange('customSections', newSections);
                                        }}
                                        placeholder="Enter any additional custom content here..."
                                        rows={2}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>


                    <Separator />
                    <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <div className="flex items-center gap-4 mb-2">
                                <h3 className="font-semibold text-lg">General Condition</h3>
                                <Button variant="outline" size="sm" onClick={() => handleOpenOptionManager('generalCondition')}>
                                    <ListPlus className="mr-2 h-4 w-4"/>Manage Conditions
                                </Button>
                            </div>
                            <Input placeholder="Enter custom condition text here..." value={certificateData.generalCondition} onChange={(e) => handleDataChange('generalCondition', e.target.value)} />
                             <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 border rounded-md">
                                {(generalConditionOptions || []).map(opt => (
                                    <div key={opt.id} className="flex items-center space-x-2">
                                        <Checkbox
                                            id={`condition-${opt.id}`}
                                            checked={(certificateData.selectedGeneralConditions || []).includes(opt.name)}
                                            onCheckedChange={(checked) => handleChecklistChange('selectedGeneralConditions', opt.name, !!checked)}
                                        />
                                        <Label htmlFor={`condition-${opt.id}`} className="font-normal">{opt.name}</Label>
                                    </div>
                                ))}
                            </div>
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
                                <PrintableCertificate ref={printRef} data={printableCertificateData} inspectionStatusOptions={inspectionStatusOptions} />
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                            <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel}>
                                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4"/>}
                                Download Excel
                            </Button>
                        </div>
                        <Button onClick={handlePrepareAndGeneratePdf} disabled={isGeneratingPdf}>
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

            {/* Manage Options Dialog */}
            <Dialog open={isOptionManagerOpen} onOpenChange={setIsOptionManagerOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                           Manage Options for {
                                optionManagerType === 'inspectionStatus' ? 'Inspection Status' :
                                optionManagerType === 'inspectionType' ? 'Type of Inspection' :
                                optionManagerType === 'generalCondition' ? 'General Condition' :
                                optionManagerType === 'custom' ? `Custom Section: "${certificateData.customSections?.find(s => s.id === currentCustomSectionId)?.title}"` :
                                'Post-repair Treatment'
                            }
                        </DialogTitle>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="flex items-center gap-2">
                            <Input
                                placeholder={editingOption ? "Enter new name..." : "New option name..."}
                                value={editingOption?.name || ''}
                                onChange={(e) => setEditingOption(prev => ({ ...(prev || { id: '', name: '' }), name: e.target.value }))}
                            />
                            <Button onClick={handleSaveOption}>
                                {editingOption?.id ? "Update" : "Add"}
                            </Button>
                            {editingOption && (
                                <Button variant="ghost" onClick={() => setEditingOption(null)}>Cancel</Button>
                            )}
                        </div>
                        <ScrollArea className="h-48">
                            <div className="space-y-2 pr-4">
                            {(
                                optionManagerType === 'inspectionStatus' ? inspectionStatusOptions :
                                optionManagerType === 'inspectionType' ? inspectionTypeOptions :
                                optionManagerType === 'generalCondition' ? generalConditionOptions :
                                optionManagerType === 'postRepair' ? postRepairOptions :
                                (certificateData.customSections?.find(s => s.id === currentCustomSectionId)?.options || [])
                            ).map(opt => (
                                <div key={opt.id} className="flex items-center justify-between p-2 rounded-md bg-muted/50">
                                    <span className="font-medium">{opt.name}</span>
                                    <div className="flex gap-1">
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingOption(opt)}>
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteOption(opt.id)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsOptionManagerOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}
