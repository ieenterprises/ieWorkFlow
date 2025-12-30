
"use client";

import { useMemo, useState } from "react";
import { useReactTable } from "@tanstack/react-table";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getUsageColumns, type UsageRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { runTransaction, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Request } from "@/lib/types";

export default function UsageInspectionPage() {
    const { requests, jobOrders, users, loggedInUser } = useSettings();
    const { toast } = useToast();
    
    const [isInspectionDialogOpen, setIsInspectionDialogOpen] = useState(false);
    const [editingUsageRow, setEditingUsageRow] = useState<UsageRow | null>(null);
    const [inspectedQuantity, setInspectedQuantity] = useState<number>(0);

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
    
    const handleOpenInspectionDialog = (row: UsageRow) => {
        setEditingUsageRow(row);
        setInspectedQuantity(row.inspectedQty ?? row.utilizedQty);
        setIsInspectionDialogOpen(true);
    };

    const handleSaveInspection = async () => {
        if (!editingUsageRow) return;

        try {
            await runTransaction(db, async (transaction) => {
                const requestRef = doc(db, 'requests', editingUsageRow.requestId);
                const requestDoc = await transaction.get(requestRef);

                if (!requestDoc.exists()) {
                    throw new Error("Request document not found!");
                }

                const currentRequestData = requestDoc.data() as Request;
                const updatedItems = currentRequestData.items.map(item =>
                    item.id === editingUsageRow.itemId
                        ? { ...item, inspectedQuantity: inspectedQuantity }
                        : item
                );
                
                transaction.update(requestRef, { items: updatedItems });
            });

            toast({ title: "Inspection Updated", description: "The inspected quantity has been recorded." });
            setIsInspectionDialogOpen(false);
            setEditingUsageRow(null);

        } catch (error: any) {
            toast({ title: "Error Updating Inspection", description: error.message, variant: "destructive" });
        }
    };

    const columns = useMemo(() => getUsageColumns(handleOpenInspectionDialog), []);

    const canBulkDelete = false; // No bulk delete on this page

    return (
        <div className="space-y-8">
            <PageHeader
                title="Usage Inspection"
                description="Inspect and confirm the actual quantity of items utilized for each request."
            />

            <Card>
                <CardHeader>
                    <CardTitle>Usage Log</CardTitle>
                    <CardDescription>
                        A log of all utilized items from job requests, showing requested, used, and inspected quantities.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable columns={columns} data={usageData}>
                         <DataTableToolbar filterColumn="itemName" />
                    </DataTable>
                </CardContent>
            </Card>

            <Dialog open={isInspectionDialogOpen} onOpenChange={setIsInspectionDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Update Inspected Quantity</DialogTitle>
                        <DialogDescription>
                           For item: <span className="font-semibold">{editingUsageRow?.itemName}</span>
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-center">
                            <div>
                                <Label>Requested</Label>
                                <p className="text-2xl font-bold">{editingUsageRow?.requestedQty}</p>
                            </div>
                             <div>
                                <Label>Utilized by Staff</Label>
                                <p className="text-2xl font-bold">{editingUsageRow?.utilizedQty}</p>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="inspected-quantity">Actual Inspected Quantity</Label>
                            <Input
                                id="inspected-quantity"
                                type="number"
                                value={inspectedQuantity}
                                onChange={(e) => setInspectedQuantity(Number(e.target.value))}
                                max={editingUsageRow?.requestedQty}
                                min={0}
                            />
                            <p className="text-xs text-muted-foreground mt-2">
                                Enter the quantity you have physically confirmed was used.
                            </p>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsInspectionDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveInspection}>Save Inspection</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
