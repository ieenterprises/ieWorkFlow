"use client";

import React from "react";
import { format } from "date-fns";
import type { Request } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import { numberToWords } from "@/lib/utils";

type PrintableRequestProps = {
  data: Request;
  type: 'Request' | 'Requisition';
};

export const PrintableRequest = React.forwardRef<HTMLDivElement, PrintableRequestProps>(
  ({ data, type }, ref) => {
    const { users, jobOrders, currency, businessProfile, loggedInUser } = useSettings();
    
    const themeColors = businessProfile?.themeColors || ['#000000', '#fef08a', '#fef08a', '#22c55e'];
    const businessNameColor = themeColors[0];
    const tableHeaderBg = themeColors[1];
    const totalBg = themeColors[3];

    const formatNumber = (num: number) => {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
    };

    const requester = users.find(u => u.id === data.requestedById);
    const creator = data.createdBy ? users.find(u => u.id === data.createdBy) : null;
    
    const approvalNames = (data.approvals || [])
        .map(approval => approval.userName)
        .filter(Boolean);

    const currentAssigneeNames = (data.assignedToIds || [])
        .map(id => users.find(u => u.id === id)?.name)
        .filter(Boolean);
    
    let fullAssigneeName = approvalNames.join(' -> ');
    if (data.status !== 'Approved' && data.status !== 'Rejected' && data.status !== 'Completed' && currentAssigneeNames.length > 0) {
        if (approvalNames.length === 0 || approvalNames[approvalNames.length - 1] !== currentAssigneeNames[0]) {
          fullAssigneeName += (fullAssigneeName ? ' -> ' : '') + currentAssigneeNames.join(', ');
        } else if (currentAssigneeNames.length > 1) {
          fullAssigneeName += ' -> ' + currentAssigneeNames.slice(1).join(', ');
        }
    }
    
    const approvedByName = data.approvedById ? (users.find(u => u.id === data.approvedById)?.name || 'N/A') : 'N/A';

    const jobOrder = data.jobOrderId ? jobOrders.find(jo => jo.id === data.jobOrderId) : null;

    const documentTitle = type === 'Request' ? "Request for Materials" : "Purchase Requisition";
    
    const totalPaid = (data.payments || []).reduce((acc, p) => acc + p.amount, 0);
    const balanceDue = data.totalCost - totalPaid;
    
    const showCreatedBy = creator && creator.id !== requester?.id;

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
            <p className="text-sm">Ref ID: {data.purchaseOrderNumber || data.id.substring(0, 8)}</p>
            <p className="text-sm">Date: {format(new Date(data.date), "PPP")}</p>
          </div>
        </header>

        <section className="my-6 grid grid-cols-2 gap-8 text-sm">
            <div>
                <h3 className="font-semibold mb-2 text-base text-gray-500">Details:</h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span className="font-medium text-gray-600">Request For:</span>
                    <span>{requester?.name || 'N/A'}</span>
                    
                    {showCreatedBy && (
                        <>
                            <span className="font-medium text-gray-600">Created By:</span>
                            <span>{creator?.name || 'N/A'}</span>
                        </>
                    )}

                    <span className="font-medium text-gray-600">Assigned To:</span>
                    <span className="whitespace-pre-wrap">{fullAssigneeName || 'Unassigned'}</span>
                     <span className="font-medium text-gray-600">Status:</span>
                    <span>{data.status}</span>
                    {type === 'Requisition' && data.vendorName && (
                        <>
                            <span className="font-medium text-gray-600">Vendor:</span>
                            <div className="flex flex-col">
                                <span>{data.vendorName}</span>
                                {data.vendorAddress && <span className="text-xs text-gray-500">{data.vendorAddress}</span>}
                            </div>
                        </>
                    )}
                </div>
            </div>
             <div>
                <h3 className="font-semibold mb-2 text-base text-gray-500">Job Association:</h3>
                {jobOrder ? (
                     <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                        <span className="font-medium text-gray-600">Job Order #:</span>
                        <span>{jobOrder.jobOrderNumber}</span>
                        <span className="font-medium text-gray-600">Customer:</span>
                        <span>{jobOrder.customerName}</span>
                    </div>
                ) : (
                    <p className="text-gray-600">{data.jobOrderId === 'GENERAL_EXPENSE' ? 'This is a general expense.' : 'This requisition is for general stock.'}</p>
                )}
            </div>
        </section>

        {data.description && (
            <section className="my-4 text-sm">
                <h3 className="font-semibold mb-2 text-base text-gray-500">Description:</h3>
                <p className="text-gray-700 p-3 border rounded-md bg-gray-50">{data.description}</p>
            </section>
        )}

        <section className="my-6 flex-1">
          <Table className="border border-black border-collapse">
            <TableHeader>
              <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                <TableHead className="w-12 border-r border-black text-black">S/N</TableHead>
                <TableHead className="border-r border-black text-black">Item Description</TableHead>
                <TableHead className="text-center w-20 border-r border-black text-black">Quantity</TableHead>
                <TableHead className="text-right w-32 border-r border-black text-black">Unit Price</TableHead>
                <TableHead className="text-right w-32 border-r border-black text-black">Total Price</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item, index) => (
                <TableRow key={item.id} className="border-b border-black">
                  <TableCell className="border-r border-black">{index + 1}</TableCell>
                  <TableCell className="border-r border-black font-medium">{item.name}</TableCell>
                  <TableCell className="text-center border-r border-black">{item.quantity}</TableCell>
                  <TableCell className="text-right border-r border-black">{currency}{formatNumber(item.price)}</TableCell>
                  <TableCell className="text-right border-r border-black">{currency}{formatNumber(item.price * item.quantity)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex justify-end mt-6">
                <div className="w-1/2 space-y-3 text-sm">
                    <div className="flex justify-between p-1 rounded" style={{ backgroundColor: totalBg }}>
                        <span className="font-bold">Total Cost:</span>
                        <span className="font-bold">{currency}{formatNumber(data.totalCost)}</span>
                    </div>
                    {(data.payments || []).length > 0 && <Separator />}
                    {(data.payments || []).map(p => (
                        <div key={p.id} className="flex justify-between text-gray-600">
                            <span>Payment on {format(new Date(p.date), 'MMM d, yyyy')}</span>
                            <span>({currency}{formatNumber(p.amount)})</span>
                        </div>
                    ))}
                    {(data.payments || []).length > 0 && (
                      <>
                        <div className="flex justify-between font-semibold">
                            <span >Total Paid:</span>
                            <span>{currency}{formatNumber(totalPaid)}</span>
                        </div>
                        <Separator />
                      </>
                    )}
                    <div className="flex justify-between font-bold text-lg">
                        <span>Balance Due:</span>
                        <span>{currency}{formatNumber(balanceDue)}</span>
                    </div>
                </div>
            </div>
            
            <div className="mt-4 text-sm italic">
                <p><span className="font-bold">Amount in words:</span> {numberToWords(data.totalCost, currency)}</p>
            </div>
        </section>

        <footer className="mt-auto pt-8 text-xs text-gray-500 space-y-8">
            <div className="grid grid-cols-3 gap-8">
                 <div className="text-center">
                    <Separator className="bg-black h-[1px] mb-2"/>
                    <p className="font-semibold text-sm text-black">{creator?.name || requester?.name || '____________________'}</p>
                    <p>{creator ? 'Created By' : 'Requested By'}</p>
                </div>
                
                <div className="text-center">
                    <Separator className="bg-black h-[1px] mb-2"/>
                    <p className="font-semibold text-sm text-black">{approvedByName !== 'N/A' ? approvedByName : '____________________'}</p>
                    <p>Approved By</p>
                </div>

                 <div className="text-center">
                    <Separator className="bg-black h-[1px] mb-2"/>
                    <p>Received By</p>
                </div>
            </div>
          <p className="text-center">Thank you for your business!</p>
        </footer>
      </div>
    );
  }
);
PrintableRequest.displayName = "PrintableRequest";
