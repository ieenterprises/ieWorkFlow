
"use client";

import React from "react";
import Image from "next/image";
import { format } from "date-fns";
import type { Sale, OpenTicket, SaleItem } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";

type PrintableA4ReceiptProps = {
  data: (Sale | OpenTicket) & { type: 'receipt' | 'ticket' };
  type: 'receipt' | 'ticket';
  headerStyle?: 'standard' | 'banner';
};

export const PrintableA4Receipt = React.forwardRef<HTMLDivElement, PrintableA4ReceiptProps>(
  ({ data, type, headerStyle }, ref) => {
    const { receiptSettings, currency, businessProfile, loggedInUser } = useSettings();
    
    const isSale = (d: any): d is Sale => type === 'receipt' && 'order_number' in d;

    const useBannerHeader = (headerStyle === 'banner' || (!headerStyle && businessProfile?.headerStyle === 'banner') || (!headerStyle && !businessProfile?.headerStyle && !!businessProfile?.headerBannerUrl)) && !!businessProfile?.headerBannerUrl;

    // Simplified logic, assumes single business entity
    const currentBranch = { name: businessProfile?.name, address: businessProfile?.address, slogan: businessProfile?.slogan, email: businessProfile?.email, phone: businessProfile?.phone };
    const branchId = 'main'; // Placeholder

    const defaultSettings = {
      header: `Welcome to ${currentBranch?.name || 'our branch'}!`,
      footer: "Thank you for your purchase!",
      emailedLogo: null,
      showCustomerInfo: true,
    };

    const currentReceiptSettings = (branchId && receiptSettings[branchId]) || defaultSettings;

    const items = data.items as SaleItem[];
    const total = data.total;
    const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const tax = total - subtotal;

    const documentTitle = isSale(data) ? "Tax Invoice" : "Order Ticket";
    const orderNumber = isSale(data) ? data.order_number : (data as OpenTicket).order_number;

    return (
      <div ref={ref} className="bg-white text-black p-8 font-sans w-[210mm] min-h-[297mm]">
        {useBannerHeader ? (
          <header className="pb-4 border-b mb-2">
            <div className="w-full flex justify-center items-center mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={businessProfile!.headerBannerUrl!}
                alt={`${currentBranch?.name || 'Company'} Header`}
                className="w-full max-h-36 sm:max-h-40 object-contain object-top"
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex justify-between items-end pt-1">
              <div className="text-xs space-y-0.5 text-gray-600">
                <p><span className="font-semibold text-gray-700">Cashier:</span> {loggedInUser?.name || 'Staff'}</p>
              </div>
              <div className="text-right">
                <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
                <p className="text-sm">Order #{orderNumber}</p>
                <p className="text-sm">Date: {format(new Date(data.created_at!), "LLL dd, y HH:mm")}</p>
              </div>
            </div>
          </header>
        ) : (
          <header className="flex justify-between items-start pb-4 border-b">
            <div className="flex items-center gap-4">
              {(businessProfile?.logoUrl || currentReceiptSettings.emailedLogo) && (
                <div className="relative h-16 w-auto shrink-0 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={businessProfile?.logoUrl || currentReceiptSettings.emailedLogo!}
                    alt={`${currentBranch?.name || 'Branch'} Logo`}
                    className="max-h-16 max-w-[120px] object-contain shrink-0"
                    crossOrigin="anonymous"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}
              <div>
                <h1 className="text-2xl font-bold">{currentBranch?.name || "ieOrderFlow POS"}</h1>
                {currentBranch.slogan && <p className="text-sm italic">{currentBranch.slogan}</p>}
                <div className="text-xs space-y-px mt-1">
                  {currentBranch.address && <p>{currentBranch.address}</p>}
                  {currentBranch.email && <p>{currentBranch.email}</p>}
                  {currentBranch.phone && <p>{currentBranch.phone}</p>}
                </div>
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
              <p className="text-sm">Order #{orderNumber}</p>
              <p className="text-sm">Date: {format(new Date(data.created_at!), "LLL dd, y HH:mm")}</p>
            </div>
          </header>
        )}

        {businessProfile?.registrationNumber && (
            <div className="mt-2 mb-1 py-1 px-2.5 bg-gray-50 border border-gray-200 rounded text-[11px] text-gray-700 flex items-center gap-1.5 break-inside-avoid print:bg-gray-50" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <span className="font-semibold text-gray-800">Business Reg. No:</span>
                <span className="font-mono font-semibold text-black">{businessProfile.registrationNumber}</span>
            </div>
        )}

        <section className="my-6 grid grid-cols-2 gap-4">
          <div>
            <h3 className="font-semibold mb-1">Billed To:</h3>
            {currentReceiptSettings.showCustomerInfo && data.customers ? (
              <div className="text-sm text-gray-600">
                <p>{data.customers.name}</p>
              </div>
            ) : (
              <p className="text-sm text-gray-600">Walk-in Customer</p>
            )}
          </div>
          <div className="text-right">
            <h3 className="font-semibold mb-1">Served By:</h3>
            <p className="text-sm text-gray-600">{data.users?.name || 'N/A'}</p>
          </div>
        </section>

        <section className="my-8">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50">
                <TableHead className="w-1/2">Item Description</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, index) => (
                <TableRow key={`${item.id}-${index}`}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="text-center">{item.quantity}</TableCell>
                  <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{currency}{(item.price * item.quantity).toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section className="flex justify-end my-8">
          <div className="w-1/2 space-y-2">
              <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Subtotal:</span>
                  <span>{currency}{subtotal.toFixed(2)}</span>
              </div>
               <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Tax:</span>
                  <span>{currency}{tax.toFixed(2)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-lg">
                  <span>{isSale(data) ? 'Total Paid:' : 'Amount Due:'}</span>
                  <span>{currency}{total.toFixed(2)}</span>
              </div>
          </div>
        </section>
        
        {isSale(data) && (
          <section className="my-8">
              <h3 className="font-semibold mb-2">Payment Details</h3>
              {(data.payment_methods as string[]).map(method => (
                  <div key={method} className="text-sm text-gray-600">
                      Paid with {method}
                  </div>
              ))}
          </section>
        )}

        <footer className="mt-auto pt-8 border-t text-center text-xs text-gray-500">
          <p>{currentReceiptSettings.footer}</p>
        </footer>
      </div>
    );
  }
);
PrintableA4Receipt.displayName = "PrintableA4Receipt";
