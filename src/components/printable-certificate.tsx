"use client";

import React from "react";
import { format } from "date-fns";
import type { Certificate, CertificateFeature, CertificateStatusOption, CustomSupplierProfile } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";

type PrintableCertificateProps = {
  data: Certificate;
  inspectionStatusOptions: CertificateStatusOption[];
};

export const PrintableCertificate = React.forwardRef<HTMLDivElement, PrintableCertificateProps>(
  ({ data, inspectionStatusOptions }, ref) => {
    const { businessProfile, loggedInUser } = useSettings();

    const displayProfile: Partial<CustomSupplierProfile & {logoUrl?: string | null}> = (data.useBusinessProfile
        ? (businessProfile || {})
        : data.customSupplierProfile) || {};

    const renderFeatureTable = (title: string, features: CertificateFeature[]) => {
        if (!features || features.length === 0) return null;
        return (
             <div className="grid grid-cols-1">
                 <Table className="border text-[8pt]">
                    <TableHeader>
                        <TableRow>
                            <TableHead className="border-r font-bold h-6 text-center" colSpan={1 + inspectionStatusOptions.length}>{title}</TableHead>
                        </TableRow>
                         <TableRow>
                            <TableHead className="border-r font-bold h-6">FEATURES</TableHead>
                            {inspectionStatusOptions.map(opt => (
                                <TableHead key={opt.id} className="text-center font-bold h-6 w-12">{opt.name}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {features.map(feature => (
                             <TableRow key={feature.id}>
                                <TableCell className="border-r py-0.5 px-2">{feature.name}</TableCell>
                                {inspectionStatusOptions.map(opt => (
                                    <TableCell key={opt.id} className="text-center py-0.5 px-2">
                                        {(feature.status || []).includes(opt.name) && (
                                            <span className="font-bold text-black">✔</span>
                                        )}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        )
    };
    
     const renderCustomSectionContent = (section: any) => {
        const selectedOptionsText = (section.selectedOptions || []).join(', ');
        const allContent = [selectedOptionsText, section.content].filter(Boolean).join('; ');
        return allContent;
    };
    
    const combinedGeneralCondition = [
        data.generalCondition,
        ...(data.selectedGeneralConditions || [])
    ].filter(Boolean).join('; ');

    return (
      <div ref={ref} className="bg-white text-black p-4 font-sans text-[9pt] leading-snug w-[210mm] min-h-[297mm] border">
        {/* Header */}
        <header className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-2">
                {displayProfile?.logoUrl && (
                    <div className="relative h-12 w-auto shrink-0 flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={displayProfile.logoUrl}
                            alt={`${displayProfile.name || 'Company'} Logo`}
                            className="max-h-12 max-w-[120px] object-contain shrink-0"
                            crossOrigin="anonymous"
                            referrerPolicy="no-referrer"
                        />
                    </div>
                )}
                 <div>
                    <h1 className="text-lg font-bold">{displayProfile?.name || 'Your Company'}</h1>
                    {displayProfile?.slogan && <p className="text-xs italic text-gray-600">{displayProfile.slogan}</p>}
                    <div className="text-xs space-y-px">
                        {displayProfile?.address && <p>{displayProfile.address}</p>}
                        <p><span className="font-semibold">Initiator:</span> {loggedInUser?.name}</p>
                        <p><span className="font-semibold">Email:</span> {loggedInUser?.email}</p>
                        {displayProfile?.phone && <p>{displayProfile.phone}</p>}
                    </div>
                </div>
            </div>
             {data.isoLogoUrl && (
                <div className="relative w-16 h-16">
                    <Image src={data.isoLogoUrl} alt="ISO Logo" fill style={{objectFit: 'contain'}} />
                </div>
            )}
        </header>

        {businessProfile?.registrationNumber && (
            <div className="mt-1 mb-2 py-1 px-2.5 bg-gray-50 border border-gray-200 rounded text-[11px] text-gray-700 flex items-center gap-1.5 break-inside-avoid print:bg-gray-50" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <span className="font-semibold text-gray-800">Business Reg. No:</span>
                <span className="font-mono font-semibold text-black">{businessProfile.registrationNumber}</span>
            </div>
        )}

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
                <p><span className="font-bold w-32 inline-block">Insp./Exam. Date:</span> {data.inspectionDate ? format(new Date(data.inspectionDate), "dd MMMM, yyyy") : ''}</p>
            </div>
        </div>

        {/* Details */}
        <div className="border-2 border-black p-1 text-xs">
            <h3 className="text-center font-bold text-sm mb-1">DETAILS</h3>
            <div className="grid grid-cols-2">
                <div><p><span className="font-bold">Description of material:</span> {data.materialDescription}</p></div>
                <div><p><span className="font-bold">Serial/Batch No:</span> {Array.isArray(data.serialBatchNo) ? data.serialBatchNo.join(', ') : data.serialBatchNo}</p></div>
                <div><p><span className="font-bold">MATERIAL GRADE:</span> {data.materialGrade}</p></div>
                <div><p><span className="font-bold">Quantity:</span> {data.quantity}</p></div>
            </div>
            <p className="mt-1"><span className="font-bold">Scope of work:</span> {data.scopeOfWork}</p>
        </div>

        {/* Inspection Type */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
             <p><span className="font-bold">Type of inspection:</span> {(data.typeOfInspection || []).join(', ')}</p>
        </div>

        {/* Thread Features */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <div className="grid grid-cols-2 gap-2">
                {renderFeatureTable(data.threadFeatureATitle, data.threadFeaturesA || [])}
                {renderFeatureTable(data.threadFeatureBTitle, data.threadFeaturesB || [])}
            </div>
        </div>

        {/* Post-repair & Custom Sections & General Condition */}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <p><span className="font-bold">Post-repair Treatment:</span> {(data.postRepairTreatment || []).join(', ')}</p>
        </div>
        {(data.customSections || []).map(section => (
            <div key={section.id} className="border-x-2 border-b-2 border-black p-1 text-xs">
                <p><span className="font-bold">{section.title}:</span> {renderCustomSectionContent(section)}</p>
            </div>
        ))}
        <div className="border-x-2 border-b-2 border-black p-1 text-xs">
            <p><span className="font-bold">General condition:</span> {combinedGeneralCondition}</p>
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
