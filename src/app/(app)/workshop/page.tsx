
"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, DocumentReference } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Paperclip, Link as LinkIcon, Loader2, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPublicUrl } from "@/lib/firebase-storage";
import { useRouter } from "next/navigation";

export default function WorkshopPage() {
    const { jobOrders, loggedInUser, requests } = useSettings();
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    const router = useRouter();

    const inProgressJobs = useMemo(() => {
        return jobOrders
            .filter(jo => jo.status === 'In Progress')
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [jobOrders]);

    const allJobDocuments = useMemo(() => {
        const documents: { path: string; source: string; jobOrderId: string; isPrivate?: boolean }[] = [];
        const normalizeDoc = (doc: string | DocumentReference): DocumentReference => 
            typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;

        inProgressJobs.forEach(job => {
            // Add documents directly attached to the job order
            (job.requestDocuments || []).forEach(doc => {
                const normalized = normalizeDoc(doc);
                if (!normalized.isPrivate) {
                    documents.push({ ...normalized, source: 'Direct', jobOrderId: job.id });
                }
            });

            // Add documents from associated requests
            const jobRequests = requests.filter(r => r.jobOrderId === job.id);
            jobRequests.forEach(req => {
                (req.requestDocuments || []).forEach(doc => {
                     const normalized = normalizeDoc(doc);
                    if (!normalized.isPrivate) {
                        documents.push({ ...normalized, source: `Request #${req.id.substring(0, 5)}...`, jobOrderId: job.id });
                    }
                });
            });
        });
        return documents;
    }, [inProgressJobs, requests]);
    
    const fetchDocumentUrls = useCallback(async (documents: {path: string}[]) => {
        if (!documents || !loggedInUser?.businessId) return;
        
        const newUrls: Record<string, string> = {};
        const urlsToFetch = documents.filter(doc => !documentUrls[doc.path]);

        if (urlsToFetch.length === 0) return;

        await Promise.all(urlsToFetch.map(async (doc) => {
            try {
                const url = await getPublicUrl(loggedInUser.businessId!, doc.path);
                newUrls[doc.path] = url;
            } catch (e) {
                console.error("Could not get document URL", e);
                newUrls[doc.path] = ''; // Prevent re-fetching on error
            }
        }));

        if(Object.keys(newUrls).length > 0) {
            setDocumentUrls(prev => ({ ...prev, ...newUrls }));
        }
    }, [loggedInUser?.businessId, documentUrls]);

     useEffect(() => {
        fetchDocumentUrls(allJobDocuments);
    }, [allJobDocuments, fetchDocumentUrls]);
    
    const navigateToJobOrderFolder = (jobOrderId: string) => {
        const path = `job_orders/${jobOrderId}`;
        router.push(`/file-manager?path=${encodeURIComponent(path)}`);
    };

    return (
        <div className="space-y-8">
            <PageHeader
                title="Workshop"
                description="Overview of all jobs currently in progress."
            />

            <div className="space-y-6">
                {inProgressJobs.length > 0 ? (
                    inProgressJobs.map(job => (
                        <Card key={job.id}>
                            <CardHeader>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <CardTitle>Job Order #{job.jobOrderNumber}</CardTitle>
                                        <CardDescription>For {job.customerName}</CardDescription>
                                        {job.deadline && (
                                            <p className="text-sm text-muted-foreground mt-1">
                                                Deadline: {format(new Date(job.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNow(new Date(job.deadline), { addSuffix: true })})
                                            </p>
                                        )}
                                    </div>
                                    <Button variant="outline" size="sm" onClick={() => navigateToJobOrderFolder(job.id)}>
                                        <FolderOpen className="mr-2 h-4 w-4" /> View All Files
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <div>
                                        <h3 className="text-lg font-semibold mb-4">Items to Fabricate</h3>
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead className="w-16">S/N</TableHead>
                                                    <TableHead>Equipment Description</TableHead>
                                                    <TableHead className="text-center">Qty</TableHead>
                                                    <TableHead>Status</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {job.items.length > 0 ? job.items.map(item => (
                                                    <TableRow key={item.id}>
                                                        <TableCell>{item.serialNumber}</TableCell>
                                                        <TableCell className="font-medium">{item.description}</TableCell>
                                                        <TableCell className="text-center">{item.quantity}</TableCell>
                                                        <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                                                    </TableRow>
                                                )) : (
                                                    <TableRow><TableCell colSpan={4} className="h-24 text-center">No items for this job.</TableCell></TableRow>
                                                )}
                                            </TableBody>
                                        </Table>
                                    </div>
                                     <div>
                                        <h3 className="text-lg font-semibold mb-4">All Documents</h3>
                                        <div className="space-y-2">
                                            {allJobDocuments.filter(d => d.jobOrderId === job.id).length > 0 ? (
                                                allJobDocuments.filter(d => d.jobOrderId === job.id).map(doc => (
                                                    <div key={doc.path} className="flex items-center justify-between p-2 border rounded-md">
                                                        <div className="flex items-center gap-2 text-sm overflow-hidden">
                                                            <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                            <div className="flex flex-col overflow-hidden">
                                                                <span className="truncate flex-1 font-medium">{doc.path.split('/').pop()}</span>
                                                                <span className="text-xs text-muted-foreground">{doc.source}</span>
                                                            </div>
                                                        </div>
                                                        {documentUrls[doc.path] ? (
                                                            <Button variant="ghost" size="sm" asChild className="flex-shrink-0">
                                                                <a href={documentUrls[doc.path]} target="_blank" rel="noopener noreferrer"><LinkIcon className="mr-2 h-4 w-4" /> View</a>
                                                            </Button>
                                                        ) : <Loader2 className="h-4 w-4 animate-spin flex-shrink-0"/>}
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-sm text-muted-foreground text-center pt-4">No documents for this job.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                ) : (
                    <Card className="h-64 flex items-center justify-center">
                        <div className="text-center text-muted-foreground">
                            <h3 className="text-lg font-semibold">No Jobs in Progress</h3>
                            <p>Move a job order to the workshop to see it here.</p>
                        </div>
                    </Card>
                )}
            </div>
        </div>
    );
}
