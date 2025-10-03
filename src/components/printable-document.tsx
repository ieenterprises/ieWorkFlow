
"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { JobOrder, Request } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { IELogo } from "./ie-logo";

type DocumentType = 'Invoice' | 'Waybill' | 'Quote';

type PrintableDocumentProps = {
  data: JobOrder;
  type: DocumentType;
};

export const PrintableDocument = React.forwardRef<HTMLDivElement, PrintableDocumentProps>(
  ({ data: jobOrder, type }, ref) => {
    const { users, requests, currency } = useSettings();

    const jobOrderRequests = useMemo(() => {
        return requests.filter(r => r.jobOrderId === jobOrder.id);
    }, [requests, jobOrder.id]);

    const lineItems = useMemo(() => {
        const items: {description: string, quantity: number, price: number, total: number}[] = [];
        
        jobOrderRequests.forEach(req => {
            req.items.forEach(item => {
                const qty = item.utilizedQuantity ?? 0;
                if (qty > 0) {
                    items.push({
                        description: item.name,
                        quantity: qty,
                        price: item.price,
                        total: qty * item.price
                    });
                }
            });
        });
        
        return items;

    }, [jobOrderRequests]);

    const totalCost = useMemo(() => {
        return lineItems.reduce((acc, item) => acc + item.total, 0);
    }, [lineItems]);
    
    const documentTitle = type;
    const documentNumber = `${type.toUpperCase()}-${jobOrder.jobOrderNumber}`;

    return (
      <div ref={ref} className="bg-white text-black p-8 font-sans w-[210mm] min-h-[297mm] flex flex-col">
        {/* Header */}
        <header className="flex justify-between items-start pb-4 border-b">
          <div className="flex items-center gap-4">
            <IELogo className="w-16 h-16" />
            <div>
              <h1 className="text-2xl font-bold">ieWorkFlow</h1>
              <p className="text-sm text-gray-600">Your Business Address, Anytown</p>
              <p className="text-sm text-gray-600">your.email@example.com | (123) 456-7890</p>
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
                <TableHead className="w-[50%]">{type === 'Waybill' ? 'Equipment / Item Description' : 'Item / Service Description'}</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                {type !== 'Waybill' && <TableHead className="text-right">Unit Price</TableHead>}
                {type !== 'Waybill' && <TableHead className="text-right">Total Price</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineItems.map((item, index) => (
                <TableRow key={index}>
                  <TableCell className="font-medium">{item.description}</TableCell>
                  <TableCell className="text-center">{item.quantity}</TableCell>
                  {type !== 'Waybill' && <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>}
                  {type !== 'Waybill' && <TableCell className="text-right">{currency}{item.total.toFixed(2)}</TableCell>}
                </TableRow>
              ))}
              {lineItems.length === 0 && (
                <TableRow>
                  <TableCell colSpan={type === 'Waybill' ? 2 : 4} className="text-center py-8 text-gray-500">No items utilized for this job.</TableCell>
                </TableRow>
              )}
            </TableBody>
            {type !== 'Waybill' && (
                <TableFooter>
                    <TableRow className="font-bold text-base bg-gray-50">
                        <TableCell colSpan={3} className="text-right">Grand Total</TableCell>
                        <TableCell className="text-right">{currency}{totalCost.toFixed(2)}</TableCell>
                    </TableRow>
                </TableFooter>
            )}
          </Table>
        </section>

        {/* Footer */}
        <footer className="mt-auto pt-8 text-xs text-gray-500 space-y-8">
            {type === 'Invoice' && (
                 <div className="text-sm">
                    <h3 className="font-semibold mb-2">Payment Instructions:</h3>
                    <p>Please make payment to the account below within 15 days.</p>
                    <p className="mt-1">Bank: Your Bank Name</p>
                    <p>Account Number: 1234567890</p>
                </div>
            )}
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

