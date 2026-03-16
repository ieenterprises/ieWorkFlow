"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { JobOrder, Request, WorkshopStage, JobOrderItem, Complaint, BankAccount, JobMovement, Tax } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import { numberToWords } from "@/lib/utils";
import { History, MapPin } from "lucide-react";

type DocumentType = 'Invoice' | 'Waybill' | 'Quote' | 'Full Report';

type PrintableDocumentProps = {
  data: JobOrder;
  type: DocumentType;
  items: JobOrderItem[];
  customInvoiceNumber?: string;
  selectedBankAccounts?: BankAccount[];
  selectedTaxes?: Tax[];
  hidePrices?: boolean;
  recipientName?: string;
  recipientAddress?: string;
};

export const PrintableDocument = React.forwardRef<HTMLDivElement, PrintableDocumentProps>(
  ({ data: jobOrder, type, items, customInvoiceNumber, selectedBankAccounts, selectedTaxes, hidePrices, recipientName, recipientAddress }, ref) => {
    const { users, requests, currency, businessProfile, workshopStages, complaints, loggedInUser } = useSettings();

    const themeColors = businessProfile?.themeColors || ['#000000', '#fef08a', '#fef08a', '#22c55e'];
    const businessNameColor = themeColors[0];
    const tableHeaderBg = themeColors[1];
    const quoteTotalBg = themeColors[2];
    const invoiceTotalBg = themeColors[3];

    const formatNumber = (num: number) => {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
    };

    const jobOrderRequests = useMemo(() => {
        return requests.filter(r => r.jobOrderId === jobOrder.id);
    }, [requests, jobOrder.id]);
    
    const jobComplaints = useMemo(() => {
        return complaints.filter(c => c.jobOrderId === jobOrder.id);
    }, [complaints, jobOrder.id]);

    const totalCost = useMemo(() => {
        if (jobOrder.finalCost && jobOrder.finalCost > 0) {
            return jobOrder.finalCost;
        }
        return jobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
    }, [jobOrder]);

    const totalPaid = useMemo(() => {
        return (jobOrder.payments || []).reduce((acc, p) => acc + p.amount, 0);
    }, [jobOrder]);

    const taxCalcs = useMemo(() => {
        if (!selectedTaxes || selectedTaxes.length === 0) return [];
        return selectedTaxes.map(tax => {
            const amount = (totalCost * tax.rate) / 100;
            return { ...tax, calculatedAmount: amount };
        });
    }, [selectedTaxes, totalCost]);

    const finalGrandTotal = useMemo(() => {
        let total = totalCost;
        taxCalcs.forEach(calc => {
            if (calc.type === 'Added') {
                total += calc.calculatedAmount;
            }
        });
        return total;
    }, [totalCost, taxCalcs]);
    
    const balanceDue = finalGrandTotal - totalPaid;
    
    const documentTitle = type;
    const documentNumber = `${type.toUpperCase()}-${jobOrder.jobOrderNumber}`;

    const invoiceNumber = useMemo(() => {
        if (type !== 'Invoice') return '';
        if (customInvoiceNumber) return customInvoiceNumber;
        return jobOrder.jobOrderNumber;
    }, [type, jobOrder.jobOrderNumber, customInvoiceNumber]);
    
    const itemsToDisplay = items;

    if (type === 'Full Report') {
        const associatedCost = jobOrderRequests.reduce((acc, req) => acc + req.items.reduce((itemAcc, item) => itemAcc + (item.utilizedQuantity || 0) * item.price, 0), 0);

        return (
             <div ref={ref} className="bg-white text-black p-8 font-sans w-[210mm] min-h-[297mm] flex flex-col">
                <header className="flex justify-between items-start pb-4 border-b">
                    <div className="flex items-center gap-4">
                        {businessProfile?.logoUrl && (
                            <div className="relative w-16 h-16">
                                <Image src={businessProfile.logoUrl} alt={`${businessProfile.name} Logo`} fill style={{objectFit: 'contain'}} />
                            </div>
                        )}
                        <div>
                            <h1 className="text-2xl font-bold" style={{ color: businessNameColor }}>{businessProfile?.name || 'Your Company'}</h1>
                            {businessProfile?.slogan && <p className="text-sm italic text-gray-600">{businessProfile.slogan}</p>}
                            <div className="text-xs space-y-px mt-1">
                                {businessProfile?.address && <p>{businessProfile.address}</p>}
                                <p><span className="font-semibold">Initiator:</span> {loggedInUser?.name}</p>
                                <p><span className="font-semibold">Email:</span> {loggedInUser?.email}</p>
                                {businessProfile?.phone && <p><span className="font-semibold">Phone:</span> {businessProfile.phone}</p>}
                            </div>
                        </div>
                    </div>
                    <div className="text-right">
                        <h2 className="text-3xl font-bold uppercase text-gray-700">Job Report</h2>
                        <p className="text-sm">Job #: {jobOrder.jobOrderNumber}</p>
                        <p className="text-sm">Date: {format(new Date(), "PPP")}</p>
                    </div>
                </header>

                <section className="my-6">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Job Details</h3>
                    <div className="grid grid-cols-2 gap-8 text-sm">
                        <div>
                            <p><span className="font-medium text-gray-600">Customer:</span> {jobOrder.customerName}</p>
                            {jobOrder.customerAddress && (
                                <div className="text-gray-600 whitespace-pre-line pl-4 text-xs italic mb-1">
                                    <p className="font-semibold not-italic">Address:</p>
                                    <p>{jobOrder.customerAddress}</p>
                                </div>
                            )}
                            <p><span className="font-medium text-gray-600">Job Date:</span> {format(new Date(jobOrder.date), "PPP")}</p>
                        </div>
                        <div className="text-right">
                             <p><span className="font-medium text-gray-600">Status:</span> {jobOrder.status}</p>
                             <p><span className="font-medium text-gray-600">Deadline:</span> {jobOrder.deadline ? format(new Date(jobOrder.deadline), "PPP") : 'N/A'}</p>
                        </div>
                    </div>
                </section>
                
                {jobOrder.generalRemark && (
                  <section className="my-4 text-sm">
                      <h3 className="font-semibold text-lg mb-2 border-b pb-1">General Remarks:</h3>
                      <p className="text-gray-700 p-3 border rounded-md bg-gray-50 whitespace-pre-line">{jobOrder.generalRemark}</p>
                  </section>
                )}
                
                <section className="my-4">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Items & Services</h3>
                    <Table className="border border-black border-collapse">
                        <TableHeader>
                            <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                                <TableHead className="w-12 border-r border-black text-black">S/N</TableHead>
                                <TableHead className="border-r border-black text-black">Description</TableHead>
                                <TableHead className="text-center w-20 border-r border-black text-black">Qty</TableHead>
                                <TableHead className="text-right w-32 border-r border-black text-black">Unit Price</TableHead>
                                <TableHead className="text-right w-32 border-r border-black text-black">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {jobOrder.items.map((item, index) => (
                                <TableRow key={item.id} className="border-b border-black">
                                    <TableCell className="border-r border-black">{index + 1}</TableCell>
                                    <TableCell className="border-r border-black">
                                        <div>
                                            <p className="font-medium">{item.description}</p>
                                            {item.remark && item.remark !== 'Pending' && <p className="text-xs text-gray-500 italic pl-2">- {item.remark}</p>}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center border-r border-black">{item.quantity}</TableCell>
                                    <TableCell className="text-right border-r border-black">{currency}{formatNumber(item.price || 0)}</TableCell>
                                    <TableCell className="text-right border-r border-black">{currency}{formatNumber((item.price || 0) * item.quantity)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </section>

                <section className="my-4">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Financial Summary</h3>
                    <div className="flex justify-end mt-4">
                        <div className="w-1/2 space-y-2 text-sm">
                            <div className="flex justify-between"><span className="text-gray-600">Associated Internal Cost:</span><span>{currency}{formatNumber(associatedCost)}</span></div>
                            <Separator />
                            <div className="flex justify-between p-1 rounded" style={{ backgroundColor: invoiceTotalBg }}><span className="font-semibold">Subtotal:</span><span className="font-bold">{currency}{formatNumber(totalCost)}</span></div>
                            
                            {taxCalcs.length > 0 && (
                                <div className="space-y-1">
                                    {taxCalcs.map(tax => (
                                        <div key={tax.id} className="flex justify-between text-gray-600">
                                            <span>{tax.name} ({tax.rate}%) {tax.type === 'Included' ? '(Incl.)' : ''}</span>
                                            <span>{currency}{formatNumber(tax.calculatedAmount)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="flex justify-between font-bold border-t pt-1"><span>Grand Total:</span><span className="font-bold">{currency}{formatNumber(finalGrandTotal)}</span></div>
                            
                            <Separator />
                            {(jobOrder.payments || []).map(p => (<div key={p.id} className="flex justify-between text-gray-600"><span>Payment ({format(new Date(p.date), 'MMM d, yyyy')})</span><span>({currency}{formatNumber(p.amount)})</span></div>))}
                            <div className="flex justify-between font-semibold"><span>Total Paid:</span><span>{currency}{formatNumber(totalPaid)}</span></div>
                            <Separator />
                            <div className="flex justify-between font-bold text-lg"><span>Balance Due:</span><span>{currency}{formatNumber(balanceDue)}</span></div>
                        </div>
                    </div>
                    <div className="mt-4 text-sm italic">
                        <p><span className="font-bold">Amount in words:</span> {numberToWords(finalGrandTotal, currency)}</p>
                    </div>
                </section>

                <section className="my-4">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Movement Log</h3>
                    {jobOrder.movements && jobOrder.movements.length > 0 ? (
                        <div className="space-y-4 pt-2">
                            {jobOrder.movements.map((mv, i) => (
                                <div key={mv.id} className="text-xs border p-2 rounded bg-gray-50/50">
                                    <p className="font-bold text-blue-700">{mv.type.toUpperCase()} MOVEMENT - {format(new Date(mv.date), "MMM d, yyyy h:mm a")}</p>
                                    <p className="mt-1"><span className="font-semibold">Recipient:</span> {mv.recipientName}</p>
                                    <p className="text-gray-500 italic">"{mv.details}"</p>
                                    <p className="mt-1"><span className="font-semibold">Items:</span> {mv.items.join(', ')}</p>
                                </div>
                            ))}
                        </div>
                    ) : <p className="text-sm text-gray-500 italic">No physical movements recorded.</p>}
                </section>

                 <section className="my-4">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Associated Requests</h3>
                     {jobOrderRequests.length > 0 ? (
                        <Table className="border border-black border-collapse">
                            <TableHeader><TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black"><TableHead className="w-12 border-r border-black text-black">S/N</TableHead><TableHead className="border-r border-black text-black">Date</TableHead><TableHead className="border-r border-black text-black">Description</TableHead><TableHead className="text-right border-r border-black text-black">Cost</TableHead></TableRow></TableHeader>
                            <TableBody>
                            {jobOrderRequests.map((req, index) => (
                                <TableRow key={req.id} className="border-b border-black"><TableCell className="border-r border-black">{index + 1}</TableCell><TableCell className="border-r border-black">{format(new Date(req.date), "PPP")}</TableCell><TableCell className="border-r border-black">{req.description}</TableCell><TableCell className="text-right border-r border-black">{currency}{formatNumber(req.totalCost)}</TableCell></TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-sm text-gray-500">No requests for this job.</p>}
                </section>

                <section className="my-4">
                    <h3 className="font-semibold text-lg mb-2 border-b pb-1">Complaint History</h3>
                     {jobComplaints.length > 0 ? (
                        <Table className="border border-black border-collapse">
                            <TableHeader><TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black"><TableHead className="w-12 border-r border-black text-black">S/N</TableHead><TableHead className="border-r border-black text-black">Date</TableHead><TableHead className="border-r border-black text-black">Subject</TableHead><TableHead className="text-black border-r border-black">Status</TableHead></TableRow></TableHeader>
                            <TableBody>
                            {jobComplaints.map((complaint, index) => (
                                <TableRow key={complaint.id} className="border-b border-black">
                                    <TableCell className="border-r border-black">{index + 1}</TableCell>
                                    <TableCell className="border-r border-black">{format(new Date(complaint.date), "PPP")}</TableCell>
                                    <TableCell className="border-r border-black">{complaint.subject}</TableCell>
                                    <TableCell className="border-r border-black">{complaint.status}</TableCell>
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-sm text-gray-500">No complaints logged for this job.</p>}
                </section>

                 <footer className="mt-auto pt-8 text-xs text-gray-500 space-y-8">
                    <p className="text-center">This is a system-generated report.</p>
                </footer>
            </div>
        );
    }


    return (
      <div ref={ref} className="bg-white text-black p-8 font-sans w-[210mm] min-h-[297mm] flex flex-col">
        <header className="flex justify-between items-start pb-4 border-b">
          <div className="flex items-center gap-4">
            {businessProfile?.logoUrl && (
                <div className="relative w-16 h-16">
                    <Image src={businessProfile.logoUrl} alt={`${businessProfile.name} Logo`} fill style={{objectFit: 'contain'}} />
                </div>
            )}
            <div>
              <h1 className="text-2xl font-bold" style={{ color: businessNameColor }}>{businessProfile?.name || 'Your Company'}</h1>
               {businessProfile?.slogan && <p className="text-sm italic text-gray-600">{businessProfile.slogan}</p>}
                <div className="text-xs space-y-px mt-1">
                    {businessProfile?.address && <p>{businessProfile.address}</p>}
                    <p><span className="font-semibold">Initiator:</span> {loggedInUser?.name}</p>
                    <p><span className="font-semibold">Email:</span> {loggedInUser?.email}</p>
                    {businessProfile?.phone && <p><span className="font-semibold">Phone:</span> {businessProfile.phone}</p>}
                </div>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
            {type === 'Invoice' ? (
                <>
                    <p className="text-sm">Job Order No: {jobOrder.jobOrderNumber}</p>
                    <p className="text-sm font-bold">Invoice No: {invoiceNumber}</p>
                </>
            ) : (
                <p className="text-sm">Ref No: {documentNumber}</p>
            )}
            <p className="text-sm">Date: {format(new Date(), "PPP")}</p>
          </div>
        </header>

        <section className="my-6 grid grid-cols-2 gap-8 text-sm">
            <div>
                <h3 className="font-semibold mb-2 text-base text-gray-500">{type === 'Waybill' ? 'DELIVER TO:' : 'BILLED TO:'}</h3>
                <p className="font-bold">{recipientName || jobOrder.customerName}</p>
                {(recipientAddress || jobOrder.customerAddress) && <p className="text-gray-600 whitespace-pre-line">{recipientAddress || jobOrder.customerAddress}</p>}
            </div>
             <div className="text-right">
                {type === 'Invoice' && (
                    <>
                        <h3 className="font-semibold mb-1">Job Order No:</h3>
                        <p className="text-gray-700">{jobOrder.jobOrderNumber}</p>
                    </>
                )}
                <h3 className="font-semibold mb-1 mt-2">Job Date:</h3>
                <p className="text-gray-700">{format(new Date(jobOrder.date), "PPP")}</p>
            </div>
        </section>

        {jobOrder.generalRemark && (
          <section className="my-4 text-sm">
              <h3 className="font-semibold mb-2 text-base">Remarks:</h3>
              <p className="text-gray-700 p-3 border rounded-md bg-gray-50 whitespace-pre-line">{jobOrder.generalRemark}</p>
          </section>
        )}

        <section className="my-6 flex-1">
          <Table className="border border-black border-collapse">
            <TableHeader>
              <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                <TableHead className="w-12 border-r border-black text-black">S/N</TableHead>
                <TableHead className="border-r border-black text-black">{type === 'Waybill' ? 'Equipment / Item Description' : 'Item / Service Description'}</TableHead>
                <TableHead className="text-center w-20 border-r border-black text-black">Quantity</TableHead>
                {type !== 'Waybill' && !hidePrices && <TableHead className="text-right w-32 border-r border-black text-black">Unit Price</TableHead>}
                {type !== 'Waybill' && !hidePrices && <TableHead className="text-right w-32 border-r border-black text-black">Total Price</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemsToDisplay.map((item, index) => (
                <TableRow key={index} className="border-b border-black">
                  <TableCell className="border-r border-black">{index + 1}</TableCell>
                  <TableCell className="border-r border-black">
                    <p className="font-medium">{item.description}</p>
                    {item.remark && item.remark !== 'Pending' && <p className="text-xs text-gray-500 italic pl-2">- {item.remark}</p>}
                  </TableCell>
                  <TableCell className="text-center border-r border-black">{item.quantity}</TableCell>
                  {type !== 'Waybill' && !hidePrices && <TableCell className="text-right border-r border-black">{currency}{formatNumber(item.price || 0)}</TableCell>}
                  {type !== 'Waybill' && !hidePrices && <TableCell className="text-right border-r border-black">{currency}{formatNumber((item.price || 0) * item.quantity)}</TableCell>}
                </TableRow>
              ))}
              {itemsToDisplay.length === 0 && (
                <TableRow>
                  <TableCell colSpan={type === 'Waybill' || hidePrices ? 3 : 5} className="text-center py-8 text-gray-500 border-r border-black">{type === 'Waybill' ? 'No completed items to ship.' : 'No items listed for this job.'}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {type !== 'Waybill' && !hidePrices && (
            <div className="flex justify-end mt-6">
                <div className="w-1/2 space-y-3 text-sm">
                    <div className="flex justify-between p-1 rounded" style={{ backgroundColor: type === 'Quote' ? quoteTotalBg : invoiceTotalBg }}>
                        <span className="font-bold">{type === 'Invoice' ? 'Subtotal:' : 'Grand Total:'}</span>
                        <span className="font-bold">{currency}{formatNumber(totalCost)}</span>
                    </div>
                    {type === 'Invoice' && taxCalcs.length > 0 && (
                        <div className="space-y-1">
                            {taxCalcs.map(tax => (
                                <div key={tax.id} className="flex justify-between text-gray-600">
                                    <span>{tax.name} ({tax.rate}%) {tax.type === 'Included' ? '(Incl.)' : ''}</span>
                                    <span>{currency}{formatNumber(tax.calculatedAmount)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    {type === 'Invoice' && (
                        <>
                            {taxCalcs.some(t => t.type === 'Added') && (
                                <div className="flex justify-between font-bold border-t pt-1">
                                    <span>Grand Total:</span>
                                    <span>{currency}{formatNumber(finalGrandTotal)}</span>
                                </div>
                            )}
                            <Separator />
                            {(jobOrder.payments || []).map(p => (
                                <div key={p.id} className="flex justify-between text-gray-600">
                                    <span>Payment ({format(new Date(p.date), 'MMM d, yyyy')}) - {p.method}</span>
                                    <span>({currency}{formatNumber(p.amount)})</span>
                                </div>
                            ))}
                            <div className="flex justify-between font-semibold">
                                <span >Total Paid:</span>
                                <span className="font-semibold">{currency}{formatNumber(totalPaid)}</span>
                            </div>
                            <Separator />
                            <div className="flex justify-between font-bold text-lg">
                                <span>Balance Due:</span>
                                <span>{currency}{formatNumber(balanceDue)}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>
           )}

           {type !== 'Waybill' && !hidePrices && (
               <div className="mt-4 text-sm italic">
                   <p><span className="font-bold">Amount in words:</span> {numberToWords(finalGrandTotal, currency)}</p>
               </div>
           )}

           {type === 'Invoice' && selectedBankAccounts && selectedBankAccounts.length > 0 && (
               <section className="my-8 text-sm">
                   <h3 className="font-semibold mb-2 text-base text-gray-500">PAYMENT INFORMATION:</h3>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                       {selectedBankAccounts.map(acc => (
                           <div key={acc.id} className="p-3 border rounded-md bg-gray-50 space-y-1">
                               <p><span className="font-bold">Bank:</span> {acc.bankName}</p>
                               <p><span className="font-bold">Account Name:</span> {acc.accountName}</p>
                               <p><span className="font-bold">Account Number:</span> {acc.accountNumber}</p>
                           </div>
                       ))}
                   </div>
               </section>
           )}

        </section>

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
