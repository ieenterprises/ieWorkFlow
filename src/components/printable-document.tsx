

"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { JobOrder, Request, WorkshopStage } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";

type DocumentType = 'Invoice' | 'Waybill' | 'Quote';

type PrintableDocumentProps = {
  data: JobOrder;
  type: DocumentType;
};

export const PrintableDocument = React.forwardRef<HTMLDivElement, PrintableDocumentProps>(
  ({ data: jobOrder, type }, ref) => {
    const { users, requests, currency, businessProfile, workshopStages } = useSettings();

    const jobOrderRequests = useMemo(() => {
        return requests.filter(r => r.jobOrderId === jobOrder.id);
    }, [requests, jobOrder.id]);

    const totalCost = useMemo(() => {
        if (jobOrder.finalCost && jobOrder.finalCost > 0) {
            return jobOrder.finalCost;
        }
        return jobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
    }, [jobOrder]);

    const totalPaid = useMemo(() => {
        return (jobOrder.payments || []).reduce((acc, p) => acc + p.amount, 0);
    }, [jobOrder]);
    
    const balanceDue = totalCost - totalPaid;
    
    const documentTitle = type;
    const documentNumber = `${type.toUpperCase()}-${jobOrder.jobOrderNumber}`;
    
    const itemsToDisplay = useMemo(() => {
        if (type === 'Waybill') {
            return jobOrder.items.filter(item => (item.completedStages?.length || 0) === workshopStages.length);
        }
        return jobOrder.items;
    }, [jobOrder.items, type, workshopStages.length]);

    return (
      <div ref={ref} className="bg-white text-black p-8 font-sans w-[210mm] min-h-[297mm] flex flex-col">
        {/* Header */}
        <header className="flex justify-between items-start pb-4 border-b">
          <div className="flex items-center gap-4">
            {businessProfile?.logoUrl && (
                <div className="relative w-16 h-16">
                    <Image src={businessProfile.logoUrl} alt={`${businessProfile.name} Logo`} fill style={{objectFit: 'contain'}} />
                </div>
            )}
            <div>
              <h1 className="text-2xl font-bold">{businessProfile?.name || 'Your Company'}</h1>
              <p className="text-sm text-gray-600">{businessProfile?.address || 'Your Business Address, Anytown'}</p>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
            <p className="text-sm">No: {documentNumber}</p>
            <p className="text-sm">Date: {format(new Date(), "PPP")}</p>
          </div>
        </header>

        {/* Customer & Job Info */}
        <section className="my-6 grid grid-cols-2 gap-8 text-sm">
            <div>
                <h3 className="font-semibold mb-2 text-base text-gray-500">BILLED TO:</h3>
                <p className="font-bold">{jobOrder.customerName}</p>
                {/* You can add more customer details here if they exist */}
            </div>
             <div className="text-right">
                <h3 className="font-semibold mb-1">Job Order No:</h3>
                <p className="text-gray-700">{jobOrder.jobOrderNumber}</p>
                <h3 className="font-semibold mb-1 mt-2">Job Date:</h3>
                <p className="text-gray-700">{format(new Date(jobOrder.date), "PPP")}</p>
            </div>
        </section>

        {/* Items Table */}
        <section className="my-6 flex-1">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-100">
                <TableHead className="w-[60%]">{type === 'Waybill' ? 'Equipment / Item Description' : 'Item / Service Description'}</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                {type !== 'Waybill' && <TableHead className="text-right">Unit Price</TableHead>}
                {type !== 'Waybill' && <TableHead className="text-right">Total Price</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemsToDisplay.map((item, index) => (
                <TableRow key={index}>
                  <TableCell className="font-medium">{item.description}</TableCell>
                  <TableCell className="text-center">{item.quantity}</TableCell>
                  {type !== 'Waybill' && <TableCell className="text-right">{currency}{(item.price || 0).toFixed(2)}</TableCell>}
                  {type !== 'Waybill' && <TableCell className="text-right">{currency}{((item.price || 0) * item.quantity).toFixed(2)}</TableCell>}
                </TableRow>
              ))}
              {itemsToDisplay.length === 0 && (
                <TableRow>
                  <TableCell colSpan={type === 'Waybill' ? 2 : 4} className="text-center py-8 text-gray-500">{type === 'Waybill' ? 'No completed items to ship.' : 'No items listed for this job.'}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {/* Totals and Payments Section */}
          {type === 'Invoice' && (
            <div className="flex justify-end mt-6">
                <div className="w-1/2 space-y-3 text-sm">
                    <div className="flex justify-between">
                        <span className="font-semibold">Grand Total:</span>
                        <span className="font-semibold">{currency}{totalCost.toFixed(2)}</span>
                    </div>
                    <Separator />
                    {(jobOrder.payments || []).map(p => (
                        <div key={p.id} className="flex justify-between text-gray-600">
                            <span>Payment ({format(new Date(p.date), 'MMM d, yyyy')}) - {p.method}</span>
                            <span>({currency}{p.amount.toFixed(2)})</span>
                        </div>
                    ))}
                    <div className="flex justify-between">
                        <span className="font-semibold">Total Paid:</span>
                        <span className="font-semibold">{currency}{totalPaid.toFixed(2)}</span>
                    </div>
                    <Separator />
                    <div className="flex justify-between font-bold text-lg">
                        <span>Balance Due:</span>
                        <span>{currency}{balanceDue.toFixed(2)}</span>
                    </div>
                </div>
            </div>
           )}
           
           {type === 'Quote' && (
             <div className="flex justify-end mt-6">
                <div className="w-1/2 space-y-3 text-sm">
                    <div className="flex justify-between font-bold text-base">
                        <span className="font-semibold">Grand Total:</span>
                        <span className="font-semibold">{currency}{totalCost.toFixed(2)}</span>
                    </div>
                </div>
            </div>
           )}

        </section>

        {/* Footer */}
        <footer className="mt-auto pt-8 text-xs text-gray-500 space-y-8">
            <div className="grid grid-cols-2 gap-16">
                <div className="text-center">
                    <Separator className="bg-black h-[1px] mb-2"/>
                    <p>Authorized Signature</p>
                </div>
                 <div className="text-center">
                    <Separator className="bg-black h-[1px] mb-2"/>
                    <p>Customer Signature</p>
                </div>
            </div>
          <p className="text-center">Thank you for your business!</p>
        </footer>
      </div>
    );
  }
);
PrintableDocument.displayName = "PrintableDocument";

    


    