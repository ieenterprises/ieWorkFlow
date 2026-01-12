

"use client";

import { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  flexRender,
} from "@tanstack/react-table"
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getJobColumns, getExpenseColumns, getUsageColumns, getTrackerColumns, getStockRequestColumns, type JobOrderRow, type ExpenseRow, type UsageRow, type TrackerRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table-pagination";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { updateDoc, doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { JobOrder, Payment, PaymentStatus, Request, DocumentReference } from "@/lib/types";
import { format } from "date-fns";
import { PlusCircle, XCircle, UploadCloud, Loader2, Paperclip, Eye, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_PAYMENT: Payment = {
    id: uid(),
    amount: 0,
    date: new Date().toISOString(),
    method: 'Cash',
};

const PreviewContent = ({ fileUrl, fileType }: { fileUrl: string, fileType: string }) => {
    const isOfficeDoc = fileType.includes('officedocument') || fileType.includes('msword') || fileType.includes('mspowerpoint') || fileType.includes('msexcel') || fileType === 'application/pdf';

    if (fileType.startsWith('image/')) {
        return <img src={fileUrl} alt="File preview" className="max-w-full max-h-[80vh] mx-auto" />;
    }
    if (fileType.startsWith('video/')) {
        return <video controls src={fileUrl} className="w-full max-h-[80vh]" />;
    }
    if (fileType.startsWith('audio/')) {
        return <audio controls src={fileUrl} className="w-full" />;
    }
    if (isOfficeDoc) {
        const googleDocsUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
        return <iframe src={googleDocsUrl} className="w-full h-full border-0" title="Document Preview" />;
    }

    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <p className="text-lg font-semibold mb-4">Preview not available</p>
            <p className="text-muted-foreground mb-6">This file type cannot be previewed directly in the browser.</p>
            <Button asChild>
                <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Open in New Tab
                </a>
            </Button>
        </div>
    );
};


export default function OperationsTrackerPage() {
  const { jobOrders, requests, users, currency, paymentTypes, loggedInUser, setJobOrders, setRequests, getPublicUrl } = useSettings();
  const { toast } = useToast();
  
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<JobOrderRow | ExpenseRow | null>(null);
  const [editingType, setEditingType] = useState<'job' | 'expense' | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Unpaid');
  
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ jobOrder?: JobOrder, requisition?: Request } | null>(null);
  
  const [isSaving, setIsSaving] = useState(false);

  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [itemToReview, setItemToReview] = useState<TrackerRow | null>(null);
  
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  const [documentToPreview, setDocumentToPreview] = useState<{ url: string; name: string; type: string } | null>(null);


  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  const allJobs = useMemo<JobOrderRow[]>(() => {
    return jobOrders.map(jo => {
      const amountPaid = (jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
      const totalBilled = jo.finalCost || jo.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
      return {
        ...jo,
        amountPaid,
        balanceDue: totalBilled - amountPaid,
      };
    });
  }, [jobOrders]);

  const allExpenses = useMemo<ExpenseRow[]>(() => {
    const newPurchases = requests.filter(req => {
        const isFromStock = (req.items || []).length > 0 && (req.items || []).every(item => item.inventoryItemId);
        return !isFromStock;
    });

    return newPurchases.map(req => {
      const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
      let jobAssociation = '';
      if (req.jobOrderId === 'FOR_STOCK') {
          jobAssociation = 'For Stock';
      } else if (req.jobOrderId === 'GENERAL_EXPENSE') {
          jobAssociation = 'General Expense';
      } else if (req.jobOrderId) {
          jobAssociation = jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber || 'N/A';
      }

      return {
        ...req,
        jobOrderNumber: jobAssociation,
        requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
        amountPaid,
        balanceDue: req.totalCost - amountPaid,
      };
    });
  }, [requests, users, jobOrders]);
  
  const allTrackableItems = useMemo<TrackerRow[]>(() => {
    const jobItems: TrackerRow[] = allJobs
        .filter(jo => !jo.isTreated)
        .map(jo => ({
            id: jo.id,
            type: 'Job Order',
            date: jo.date,
            number: jo.jobOrderNumber,
            customerOrVendor: jo.customerName,
            description: jo.description,
            status: jo.status,
            total: jo.finalCost || 0,
            originalData: jo,
        }));
    const reqItems: TrackerRow[] = allExpenses
        .filter(req => !req.isTreated)
        .map(req => ({
            id: req.id,
            type: 'Requisition',
            date: req.date,
            number: req.id.substring(0, 7),
            customerOrVendor: req.vendorName || 'N/A',
            description: req.description,
            status: req.status,
            total: req.totalCost,
            originalData: req,
        }));
    return [...jobItems, ...reqItems].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [allJobs, allExpenses]);

  const usageData = useMemo<UsageRow[]>(() => {
    return requests.flatMap(req => {
        const approver = users.find(u => (req.assignedToIds || []).includes(u.id));
        return (req.items || []) // Add a fallback for the items array
            .filter(item => typeof item.utilizedQuantity === 'number')
            .map(item => ({
                id: `${req.id}-${item.id}`,
                requestId: req.id,
                itemId: item.id,
                date: req.date,
                jobOrderNumber: jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber || 'For Stock',
                itemName: item.name,
                requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
                approverName: approver?.name || 'N/A',
                requestedQty: item.quantity,
                utilizedQty: item.utilizedQuantity!,
                inspectedQty: item.inspectedQuantity,
            }));
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, jobOrders, users]);

  const paidJobs = useMemo(() => allJobs.filter(j => j.paymentStatus === 'Fully Paid'), [allJobs]);
  const unpaidJobs = useMemo(() => allJobs.filter(j => j.paymentStatus === 'Unpaid' || j.paymentStatus === 'Partially Paid'), [allJobs]);
  
  const paidExpenses = useMemo(() => allExpenses.filter(e => e.paymentStatus === 'Fully Paid'), [allExpenses]);
  const unpaidExpenses = useMemo(() => allExpenses.filter(e => e.paymentStatus === 'Unpaid' || e.paymentStatus === 'Partially Paid'), [allExpenses]);

  const quoteJobs = useMemo(() => allJobs.filter(j => j.type === 'Quote'), [allJobs]);
  const orderJobs = useMemo(() => allJobs.filter(j => j.type === 'Order'), [allJobs]);
  const rentalJobs = useMemo(() => allJobs.filter(j => j.type === 'Rental'), [allJobs]);

  const forStockExpenses = useMemo(() => allExpenses.filter(e => e.jobOrderNumber === 'For Stock'), [allExpenses]);
  const generalExpenses = useMemo(() => allExpenses.filter(e => e.jobOrderNumber === 'General Expense'), [allExpenses]);
  const jobRequisitionsData = useMemo(() => allExpenses.filter(e => e.jobOrderId && e.jobOrderId !== 'FOR_STOCK' && e.jobOrderId !== 'GENERAL_EXPENSE'), [allExpenses]);
  
  const purchaseRequisitionsData = useMemo(() => {
    return requests.filter(req => (req.items || []).some(item => !item.inventoryItemId)).map(req => ({
        ...req,
        amountPaid: (req.payments || []).reduce((acc, p) => acc + p.amount, 0),
        balanceDue: req.totalCost - (req.payments || []).reduce((acc, p) => acc + p.amount, 0),
        requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
    }));
  }, [requests, users]);
  
  const stockRequisitionsData = useMemo(() => {
    return requests.filter(req => (req.items || []).length > 0 && (req.items || []).every(item => item.inventoryItemId)).map(req => ({
        ...req,
        amountPaid: (req.payments || []).reduce((acc, p) => acc + p.amount, 0),
        balanceDue: req.totalCost - (req.payments || []).reduce((acc, p) => acc + p.amount, 0),
        requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
    }));
  }, [requests, users]);


  const handleOpenPaymentDialog = (item: JobOrderRow | ExpenseRow) => {
    const isJob = 'jobOrderNumber' in item && item.hasOwnProperty('customerId');
    setEditingItem(item);
    setEditingType(isJob ? 'job' : 'expense');
    setPayments(item.payments || []);
    setPaymentStatus(item.paymentStatus || 'Unpaid');
    setIsPaymentDialogOpen(true);
  };
  
  const handleOpenUploadDialog = () => {
    if (!editingItem) return;
    if (editingType === 'job') {
      setUploadContext({ jobOrder: editingItem as JobOrder });
    } else {
      setUploadContext({ requisition: editingItem as Request });
    }
    setIsUploadDialogOpen(true);
  };
  
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
    if (!editingItem) return;

    setEditingItem(prev => {
        if (!prev) return null;
        const newDocs = [...(prev.requestDocuments || []), ...uploadedPaths];
        return { ...prev, requestDocuments: newDocs };
    });
    
    // Also update the main state lists for immediate reflection
    if (editingType === 'job') {
        setJobOrders(prevJobs => prevJobs.map(jo => 
            jo.id === editingItem.id ? { ...jo, requestDocuments: [...(jo.requestDocuments || []), ...uploadedPaths] } : jo
        ));
    } else {
        setRequests(prevReqs => prevReqs.map(req =>
            req.id === editingItem.id ? { ...req, requestDocuments: [...(req.requestDocuments || []), ...uploadedPaths] } : req
        ));
    }
    
    toast({ title: "Uploads Complete!", description: "The document has been attached." });
  };
  
  const handleAddPayment = () => {
    setPayments(prev => [...prev, { ...EMPTY_PAYMENT, id: uid() }]);
  };

  const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
    setPayments(prev => prev.map(p => p.id === paymentId ? { ...p, [field]: value } : p));
  };
  
  const handleRemovePayment = (paymentId: string) => {
    setPayments(prev => prev.filter(p => p.id !== paymentId));
  };

  const handleSavePayment = async () => {
    if (!editingItem || !editingType || !loggedInUser?.businessId) return;

    setIsSaving(true);
    
    const collectionName = editingType === 'job' ? 'job_orders' : 'requests';
    const docRef = doc(db, collectionName, editingItem.id);
    
    const totalPaid = payments.reduce((acc, p) => acc + p.amount, 0);
    const totalCost = 'finalCost' in editingItem ? (editingItem.finalCost || 0) : editingItem.totalCost;

    let newPaymentStatus: PaymentStatus = paymentStatus;
    if (totalCost > 0 && totalPaid >= totalCost) {
        newPaymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        newPaymentStatus = 'Partially Paid';
    } else {
        newPaymentStatus = 'Unpaid';
    }

    const updateData: Partial<JobOrder & Request> = {
        payments,
        paymentStatus: newPaymentStatus,
        requestDocuments: editingItem.requestDocuments, // Include potentially updated docs
    };

    try {
        await updateDoc(docRef, updateData);
        
        toast({ title: 'Payment Updated Successfully' });
        setIsPaymentDialogOpen(false);
    } catch (error: any) {
        toast({ title: 'Error Updating Payment', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkDeleteJobs = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "job_orders", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} job order(s) deleted`, variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting job orders", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDeleteExpenses = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "requests", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} expense(s) deleted`, variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting expenses", description: error.message, variant: "destructive" });
    }
  };
  
  const handleOpenReviewDialog = (item: TrackerRow) => {
    setItemToReview(item);
    setIsReviewDialogOpen(true);
  };
  
  const handleConfirmTreated = async () => {
    if (!itemToReview) return;
    const { id, type } = itemToReview;
    const collectionName = type === 'Job Order' ? 'job_orders' : 'requests';
    const docRef = doc(db, collectionName, id);

    try {
        await updateDoc(docRef, { isTreated: true });
        toast({ title: 'Item Marked as Treated' });
        setIsReviewDialogOpen(false);
        setItemToReview(null);
    } catch (error: any) {
        toast({ title: "Error", description: `Could not mark item as treated: ${error.message}`, variant: "destructive" });
    }
  };

  const handlePreviewDocument = async (doc: DocumentReference) => {
    if (!loggedInUser?.businessId) return;
    try {
        const url = await getPublicUrl(loggedInUser.businessId, doc.path);
        const extension = doc.path.split('.').pop()?.toLowerCase();
        let fileType = 'application/octet-stream';
        if (extension === 'pdf') fileType = 'application/pdf';
        else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
        else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        
        setDocumentToPreview({
            url,
            name: doc.path.split('/').pop() || 'Document',
            type: fileType, 
        });
        setIsPreviewDialogOpen(true);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error Loading Document', description: error.message });
    }
  };


  const jobColumns = useMemo(() => getJobColumns(currency, handleOpenPaymentDialog), [currency]);
  const expenseColumns = useMemo(() => getExpenseColumns(currency, handleOpenPaymentDialog), [currency]);
  const stockRequestColumns = useMemo(() => getStockRequestColumns(currency, handleOpenPaymentDialog), [currency]);
  const usageColumns = useMemo(() => getUsageColumns(), []);
  const trackerColumns = useMemo(() => getTrackerColumns(currency, handleOpenReviewDialog), [currency]);
  
  const unpaidJobsTable = useReactTable({ data: unpaidJobs, columns: jobColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const unpaidExpensesTable = useReactTable({ data: unpaidExpenses, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const paidJobsTable = useReactTable({ data: paidJobs, columns: jobColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const paidExpensesTable = useReactTable({ data: paidExpenses, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const usageTable = useReactTable({ data: usageData, columns: usageColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const quoteJobsTable = useReactTable({ data: quoteJobs, columns: jobColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const orderJobsTable = useReactTable({ data: orderJobs, columns: jobColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const rentalJobsTable = useReactTable({ data: rentalJobs, columns: jobColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const forStockTable = useReactTable({ data: forStockExpenses, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const generalExpenseTable = useReactTable({ data: generalExpenses, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const jobRequisitionsTable = useReactTable({ data: jobRequisitionsData, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const trackerTable = useReactTable({ data: allTrackableItems, columns: trackerColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const purchasesTable = useReactTable({ data: purchaseRequisitionsData, columns: expenseColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });
  const stockRequestsTable = useReactTable({ data: stockRequisitionsData, columns: stockRequestColumns, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFacetedRowModel: getFacetedRowModel(), getFacetedUniqueValues: getFacetedUniqueValues(), });


  return (
    <div className="space-y-8">
      <PageHeader title="Operations Tracker" description="Track all paid and unpaid jobs and expenses." />

      <Tabs defaultValue="unpaid">
        <TabsList className="mb-4 grid w-full grid-cols-2 md:grid-cols-6 lg:grid-cols-12 h-auto">
            <TabsTrigger value="unpaid">Unpaid</TabsTrigger>
            <TabsTrigger value="paid">Paid</TabsTrigger>
            <TabsTrigger value="quotes">Quotes</TabsTrigger>
            <TabsTrigger value="orders">Job Orders</TabsTrigger>
            <TabsTrigger value="rentals">Rentals</TabsTrigger>
            <TabsTrigger value="stock">For Stock</TabsTrigger>
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="job-requisitions">Job Requisitions</TabsTrigger>
            <TabsTrigger value="purchases">Purchases</TabsTrigger>
            <TabsTrigger value="stock-requests">Stock Requests</TabsTrigger>
            <TabsTrigger value="usage">Usage</TabsTrigger>
            <TabsTrigger value="tracker">Tracker</TabsTrigger>
        </TabsList>
        
        <TabsContent value="unpaid" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Accounts Receivable (Unpaid Jobs)</CardTitle>
              <CardDescription>All job orders awaiting full payment.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                  table={unpaidJobsTable}
                  statuses={[ { value: 'Unpaid', label: 'Unpaid' }, { value: 'Partially Paid', label: 'Partially Paid' }, ]}
                  statusesFilterColumn="paymentStatus"
                  onDelete={canBulkDelete ? handleBulkDeleteJobs : undefined}
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {unpaidJobsTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {unpaidJobsTable.getRowModel().rows?.length ? (
                            unpaidJobsTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={jobColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={unpaidJobsTable} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Accounts Payable (Unpaid Expenses)</CardTitle>
              <CardDescription>All requisitions and expenses awaiting full payment.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                  table={unpaidExpensesTable}
                  statuses={[ { value: 'Unpaid', label: 'Unpaid' }, { value: 'Partially Paid', label: 'Partially Paid' }, ]}
                  statusesFilterColumn="paymentStatus"
                  onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined}
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {unpaidExpensesTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {unpaidExpensesTable.getRowModel().rows?.length ? (
                            unpaidExpensesTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={expenseColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={unpaidExpensesTable} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="paid" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Cleared Jobs</CardTitle>
              <CardDescription>All job orders that have been fully paid.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                    table={paidJobsTable}
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                    statusesFilterColumn="paymentStatus"
                    onDelete={canBulkDelete ? handleBulkDeleteJobs : undefined}
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {paidJobsTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {paidJobsTable.getRowModel().rows?.length ? (
                            paidJobsTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={jobColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={paidJobsTable} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cleared Expenses</CardTitle>
              <CardDescription>All requisitions and expenses that have been fully paid.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                    table={paidExpensesTable}
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                    statusesFilterColumn="paymentStatus"
                    onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined}
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {paidExpensesTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {paidExpensesTable.getRowModel().rows?.length ? (
                            paidExpensesTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={expenseColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={paidExpensesTable} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quotes">
          <Card>
            <CardHeader>
                <CardTitle>All Quotes</CardTitle>
                <CardDescription>A list of all quotes created for potential jobs.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={quoteJobsTable} onDelete={canBulkDelete ? handleBulkDeleteJobs : undefined} />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {quoteJobsTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {quoteJobsTable.getRowModel().rows?.length ? (
                                quoteJobsTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow>
                                    <TableCell colSpan={jobColumns.length} className="h-24 text-center">No quotes found.</TableCell>
                                </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={quoteJobsTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="orders">
          <Card>
            <CardHeader>
                <CardTitle>All Job Orders</CardTitle>
                <CardDescription>A list of all confirmed job orders.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={orderJobsTable} onDelete={canBulkDelete ? handleBulkDeleteJobs : undefined} />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {orderJobsTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {orderJobsTable.getRowModel().rows?.length ? (
                                orderJobsTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow>
                                    <TableCell colSpan={jobColumns.length} className="h-24 text-center">No job orders found.</TableCell>
                                </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={orderJobsTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="rentals">
          <Card>
            <CardHeader>
                <CardTitle>All Rentals</CardTitle>
                <CardDescription>A list of all equipment and item rentals.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={rentalJobsTable} onDelete={canBulkDelete ? handleBulkDeleteJobs : undefined} />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {rentalJobsTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {rentalJobsTable.getRowModel().rows?.length ? (
                                rentalJobsTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow>
                                    <TableCell colSpan={jobColumns.length} className="h-24 text-center">No rentals found.</TableCell>
                                </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={rentalJobsTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="stock">
          <Card>
            <CardHeader>
                <CardTitle>Requisitions for Stock</CardTitle>
                <CardDescription>All requisitions made to replenish inventory.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={forStockTable} onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined} />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {forStockTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {forStockTable.getRowModel().rows?.length ? (
                                forStockTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow>
                                    <TableCell colSpan={expenseColumns.length} className="h-24 text-center">No requisitions for stock found.</TableCell>
                                </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={forStockTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="general">
            <Card>
                <CardHeader>
                    <CardTitle>General Expenses</CardTitle>
                    <CardDescription>All non-stock, operational expenses.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        <DataTableToolbar table={generalExpenseTable} onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined} />
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    {generalExpenseTable.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => (
                                        <TableHead key={header.id}>
                                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                        </TableHead>
                                        ))}
                                    </TableRow>
                                    ))}
                                </TableHeader>
                                <TableBody>
                                    {generalExpenseTable.getRowModel().rows?.length ? (
                                    generalExpenseTable.getRowModel().rows.map((row) => (
                                        <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell key={cell.id}>
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </TableCell>
                                        ))}
                                        </TableRow>
                                    ))
                                    ) : (
                                    <TableRow>
                                        <TableCell colSpan={expenseColumns.length} className="h-24 text-center">No general expenses found.</TableCell>
                                    </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                        <DataTablePagination table={generalExpenseTable} />
                    </div>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="job-requisitions">
            <Card>
                <CardHeader>
                    <CardTitle>Job Requisitions</CardTitle>
                    <CardDescription>All requisitions associated with a specific job order.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        <DataTableToolbar table={jobRequisitionsTable} onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined} />
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    {jobRequisitionsTable.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => (
                                        <TableHead key={header.id}>
                                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                        </TableHead>
                                        ))}
                                    </TableRow>
                                    ))}
                                </TableHeader>
                                <TableBody>
                                    {jobRequisitionsTable.getRowModel().rows?.length ? (
                                    jobRequisitionsTable.getRowModel().rows.map((row) => (
                                        <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell key={cell.id}>
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </TableCell>
                                        ))}
                                        </TableRow>
                                    ))
                                    ) : (
                                    <TableRow>
                                        <TableCell colSpan={expenseColumns.length} className="h-24 text-center">No job requisitions found.</TableCell>
                                    </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                        <DataTablePagination table={jobRequisitionsTable} />
                    </div>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="purchases">
          <Card>
            <CardHeader>
                <CardTitle>All Purchases</CardTitle>
                <CardDescription>A list of all requisitions for items that are purchased (not from stock).</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={purchasesTable} onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined} />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {purchasesTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>{header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}</TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {purchasesTable.getRowModel().rows?.length ? (
                                purchasesTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow><TableCell colSpan={expenseColumns.length} className="h-24 text-center">No purchases found.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={purchasesTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stock-requests">
            <Card>
                <CardHeader>
                    <CardTitle>All Stock Requests</CardTitle>
                    <CardDescription>A list of all requisitions for items taken from inventory.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        <DataTableToolbar table={stockRequestsTable} onDelete={canBulkDelete ? handleBulkDeleteExpenses : undefined} />
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    {stockRequestsTable.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => (
                                        <TableHead key={header.id}>{header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}</TableHead>
                                        ))}
                                    </TableRow>
                                    ))}
                                </TableHeader>
                                <TableBody>
                                    {stockRequestsTable.getRowModel().rows?.length ? (
                                    stockRequestsTable.getRowModel().rows.map((row) => (
                                        <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                                        ))}
                                        </TableRow>
                                    ))
                                    ) : (
                                    <TableRow><TableCell colSpan={stockRequestColumns.length} className="h-24 text-center">No stock requests found.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                        <DataTablePagination table={stockRequestsTable} />
                    </div>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="usage">
          <Card>
            <CardHeader>
                <CardTitle>Inventory Usage Log</CardTitle>
                <CardDescription>A log of all utilized items from job requests, showing requested vs. used quantities.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <DataTableToolbar table={usageTable} filterColumn="itemName" />
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                {usageTable.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                    ))}
                                </TableRow>
                                ))}
                            </TableHeader>
                            <TableBody>
                                {usageTable.getRowModel().rows?.length ? (
                                usageTable.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                    </TableRow>
                                ))
                                ) : (
                                <TableRow>
                                    <TableCell colSpan={usageColumns.length} className="h-24 text-center">
                                    No usage data available.
                                    </TableCell>
                                </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <DataTablePagination table={usageTable} />
                </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tracker">
            <Card>
                <CardHeader>
                    <CardTitle>Tracker</CardTitle>
                    <CardDescription>A combined view of all job orders and requisitions that have not been marked as treated.</CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable columns={trackerColumns} data={allTrackableItems}>
                      <DataTableToolbar table={trackerTable} />
                    </DataTable>
                </CardContent>
            </Card>
        </TabsContent>

      </Tabs>

      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Update Payment</DialogTitle>
            <DialogDescription>
              Update payment status and history for {editingType === 'job' ? `Job Order #${(editingItem as JobOrderRow)?.jobOrderNumber}` : `Expense #${(editingItem as ExpenseRow)?.id.substring(0,5)}...`}.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-4">
            <div className="space-y-2">
                <Label htmlFor="payment-status">Payment Status</Label>
                <Select value={paymentStatus} onValueChange={(value: PaymentStatus) => setPaymentStatus(value)}>
                    <SelectTrigger id="payment-status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Unpaid">Unpaid</SelectItem>
                        <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                        <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            
            <Separator />

            <div className="space-y-2">
                <div className="flex justify-between items-center mb-2">
                    <Label>Payment History</Label>
                    <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                        <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                    </Button>
                </div>
                <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                    {payments.length > 0 ? (
                        payments.map(p => (
                            <div key={p.id} className="flex items-center gap-2">
                                <Input type="date" value={format(new Date(p.date), 'yyyy-MM-dd')} onChange={(e) => handlePaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, 'method', value)}>
                                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                            </div>
                        ))
                    ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                </div>
            </div>

            <Separator />
            
            <div className="space-y-2">
                <Label>Attach Invoice</Label>
                <Button type="button" variant="outline" className="w-full justify-start" onClick={handleOpenUploadDialog}>
                    <UploadCloud className="mr-2 h-4 w-4" />
                    Upload Invoice or Supporting Document
                </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPaymentDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSavePayment} disabled={isSaving}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {uploadContext && (
        <DocumentUploadDialog
            isOpen={isUploadDialogOpen}
            onOpenChange={setIsUploadDialogOpen}
            jobOrder={uploadContext.jobOrder}
            requisition={uploadContext.requisition}
            onUploadComplete={handleUploadComplete}
        />
      )}

      <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
        <DialogContent className="max-w-2xl">
            <DialogHeader>
                <DialogTitle>Review &amp; Treat: {itemToReview?.type} #{itemToReview?.number}</DialogTitle>
                <DialogDescription>Please review all details before marking this item as treated.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-4">
                {itemToReview && (
                    <>
                        <div className="space-y-1">
                            <h4 className="font-semibold text-sm">Description</h4>
                            <p className="text-sm text-muted-foreground">{itemToReview.description || "N/A"}</p>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div><span className="font-semibold">{itemToReview.type === 'Job Order' ? 'Customer:' : 'Vendor:'}</span> {itemToReview.customerOrVendor}</div>
                            <div><span className="font-semibold">Date:</span> {format(new Date(itemToReview.date), 'PPP')}</div>
                            <div><span className="font-semibold">Status:</span> <Badge variant={'outline'}>{itemToReview.status}</Badge></div>
                            <div><span className="font-semibold">Total:</span> {currency}{itemToReview.total.toFixed(2)}</div>
                        </div>
                        <Separator />
                        <div>
                            <h4 className="font-semibold text-sm mb-2">Items</h4>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Item</TableHead>
                                        <TableHead className="text-right">Qty</TableHead>
                                        <TableHead className="text-right">Price</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {((itemToReview.originalData as Request).items || []).map(item => (
                                        <TableRow key={item.id}>
                                            <TableCell>{item.name}</TableCell>
                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                            <TableCell className="text-right">{currency}{(item.price || 0).toFixed(2)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        {(itemToReview.originalData.requestDocuments && itemToReview.originalData.requestDocuments.length > 0) && (
                            <>
                            <Separator />
                            <div>
                                <h4 className="font-semibold text-sm mb-2">Attached Documents</h4>
                                <div className="space-y-2">
                                    {(itemToReview.originalData.requestDocuments || []).map((doc: DocumentReference | string) => {
                                        const docPath = typeof doc === 'string' ? doc : doc.path;
                                        return (
                                            <Button key={docPath} variant="outline" className="w-full justify-start" onClick={() => handlePreviewDocument(typeof doc === 'string' ? {path: doc} : doc)}>
                                                <Paperclip className="mr-2 h-4 w-4" /> {docPath.split('/').pop()}
                                            </Button>
                                        )
                                    })}
                                </div>
                            </div>
                            </>
                        )}
                    </>
                )}
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsReviewDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleConfirmTreated}>Confirm &amp; Treat</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Document Preview Dialog */}
      <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
        <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col">
            {documentToPreview && (
                <>
                    <DialogHeader>
                        <DialogTitle>{documentToPreview.name}</DialogTitle>
                    </DialogHeader>
                    <div className="mt-4 flex-1 overflow-auto">
                        <PreviewContent fileUrl={documentToPreview.url} fileType={documentToPreview.type} />
                    </div>
                    <DialogFooter className="mt-4 flex-shrink-0">
                        <Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>Close</Button>
                    </DialogFooter>
                </>
            )}
        </DialogContent>
      </Dialog>

    </div>
  );
}
