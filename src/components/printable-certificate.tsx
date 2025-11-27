
"use client";

import React from "react";
import { format } from "date-fns";
import type { Certificate } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import { Check } from "lucide-react";

type PrintableCertificateProps = {
  data: Certificate;
};

export const PrintableCertificate = React.forwardRef<HTMLDivElement, PrintableCertificateProps>(
  ({ data }, ref) => {
    const { businessProfile } = useSettings();

    const renderFeatureRow = (label: string, status?: 'OK' | 'AS' | 'NS' | 'DIM' | string) => (
        <TableRow>
            <TableCell className="border-r py-0.5 px-2">{label}</TableCell>
            <TableCell className="border-r text-center py-0.5 px-2">{status === 'AS' ? <Check className="h-4 w-4 inline"/> : ''}</TableCell>
            <TableCell className="text-center py-0.5 px-2">{status === 'DIM' ? <Check className="h-4 w-4 inline"/> : ''}</TableCell>
        </TableRow>
    );

    return (
      <div ref={ref} className="bg-white text-black p-4 font-sans text-[9pt] leading-snug w-[210mm] min-h-[297mm] border">
        {/* Header */}
        <header className="text-center mb-4">
            {businessProfile?.logoUrl && (
                <div className="relative w-20 h-10 mx-auto mb-1">
                    <Image src={businessProfile.logoUrl} alt={`${businessProfile.name} Logo`} fill style={{objectFit: 'contain'}} />
                </div>
            )}
            <h1 className="text-lg font-bold">{businessProfile?.name || 'Your Company'}</h1>
            <p className="text-xs">{businessProfile?.address || 'Your Business Address'}</p>
        </header>

        <h2 className="text-center font-bold text-lg border-y-2 border-black py-1 my-2">CERTIFICATE OF CONFORMITY</h2>
        
        {/* Meta Info */}
        <div className="grid grid-cols-2 text-xs mb-2">
            <div>
                <p><span className="font-bold w-20 inline-block">CUSTOMER:</span> {data.customer}</p>
                <p><span className="font-bold w-20 inline-block">SUPPLIER:</span> {data.supplier}</p>
                <p><span className="font-bold w-20 inline-block">LOCATION:</span> {data.location}</p>
            </div>
            <div className="text-left">
                <p><span className="font-bold w-32 inline-block">Cert. No:</span> {data.certificateNumber}</p>
                <p><span className="font-bold w-32 inline-block">PO Ref:</span> {data.poRef}</p>
                <p><span className="font-bold w-32 inline-block">Insp./Exam. Date:</span> {format(new Date(data.inspectionDate), "dd MMMM, yyyy")}</p>
            </div>
        </div>

        {/* Details */}
        <div className="border-2 border-black p-1 text-xs">
            <h3 className="text-center font-bold text-sm mb-1">DETAILS</h3>
            <div className="grid grid-cols-2">
                <div><p><span className="font-bold">Description of material:</span> {data.materialDescription}</p></div>
                <div><p><span className="font-bold">Serial/Batch No:</span> {data.serialBatchNo}</p></div>
                <div><p><span className="font-bold">MATERIAL GRADE:</span> {data.materialGrade}</p></div>
                <div><p><span className="font-bold">Quantity:</span> {data.quantity}</p></div>
            </div>
            <p className="mt-1"><span className="font-bold">Scope of work:</span> {data.scopeOfWork}</p>
        </div>

        {/* Inspection Type */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
             <p><span className="font-bold">Type of inspection:</span> {data.typeOfInspection}</p>
        </div>

        {/* Thread Features */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <div className="grid grid-cols-2">
                <Table className="border text-[8pt]">
                    <TableHeader><TableRow><TableHead className="border-r font-bold h-6">{data.threadFeatureATitle}</TableHead><TableHead className="border-r text-center font-bold h-6">AS</TableHead><TableHead className="text-center font-bold h-6">DIM</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {renderFeatureRow("Finished Profile", data.threadFeaturesA?.finishedProfile)}
                        {renderFeatureRow("Thread Profile", data.threadFeaturesA?.threadProfile)}
                        {renderFeatureRow("Taper", data.threadFeaturesA?.taper)}
                        {renderFeatureRow("Outer diameter", data.threadFeaturesA?.outerDiameter)}
                        {renderFeatureRow("Counter bore depth", data.threadFeaturesA?.counterBoreDepth)}
                        {renderFeatureRow("Thread length", data.threadFeaturesA?.threadLength)}
                        {renderFeatureRow("Bore back length", data.threadFeaturesA?.boreBackLength)}
                        {renderFeatureRow("Bore back diameter", data.threadFeaturesA?.boreBackDiameter)}
                        {renderFeatureRow("Seal", data.threadFeaturesA?.seal)}
                        {renderFeatureRow("Thread Per Inch", data.threadFeaturesA?.threadPerInch)}
                        {renderFeatureRow("Lead", data.threadFeaturesA?.lead)}
                    </TableBody>
                </Table>
                <Table className="border-r border-b text-[8pt]">
                    <TableHeader><TableRow><TableHead className="border-r font-bold h-6">{data.threadFeatureBTitle}</TableHead><TableHead className="border-r text-center font-bold h-6">AS</TableHead><TableHead className="text-center font-bold h-6">DIM</TableHead></TableRow></TableHeader>
                     <TableBody>
                        {renderFeatureRow("Finished Profile", data.threadFeaturesB?.finishedProfile)}
                        {renderFeatureRow("Thread Profile", data.threadFeaturesB?.threadProfile)}
                        {renderFeatureRow("Taper", data.threadFeaturesB?.taper)}
                        {renderFeatureRow("Shoulder to 1\" thread flank", data.threadFeaturesB?.shoulderTo1ThreadFlank)}
                        {renderFeatureRow("Thread length", data.threadFeaturesB?.threadLength)}
                        {renderFeatureRow("Seal", data.threadFeaturesB?.seal)}
                        {renderFeatureRow("Relief groove width:", data.threadFeaturesB?.reliefGrooveWidth)}
                        {renderFeatureRow("Outer diameter:", data.threadFeaturesB?.outerDiameter)}
                        {renderFeatureRow("Thread Per Inch:", data.threadFeaturesB?.threadPerInch)}
                        {renderFeatureRow("Lead:", data.threadFeaturesB?.lead)}
                        {renderFeatureRow("Internal diameter:", data.threadFeaturesB?.internalDiameter)}
                    </TableBody>
                </Table>
            </div>
        </div>

        {/* Post-repair & General Condition */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <p><span className="font-bold">Post-repair Treatment:</span> {data.postRepairTreatment}</p>
        </div>
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <p><span className="font-bold">General condition:</span> {data.generalCondition}</p>
        </div>
        
        {/* Remarks and Certification */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
             <p><span className="font-bold">Remarks:</span> {data.remarks}</p>
        </div>

        <div className="mt-4 flex justify-between text-xs">
            <div>
                <p className="font-bold">{data.inspectorName}</p>
                <p>{data.inspectorQualification}</p>
            </div>
            <div className="text-center">
                <p className="border-t border-black px-8 pt-1">Signature & seal</p>
            </div>
        </div>
        
      </div>
    );
  }
);
PrintableCertificate.displayName = "PrintableCertificate";

    

    

    