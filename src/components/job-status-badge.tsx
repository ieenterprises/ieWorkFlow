
import { Badge } from "@/components/ui/badge";
import { JobOrder } from "@/lib/types";
import { CheckCircle, Truck, Eye, DollarSign, Wrench, Undo2 } from "lucide-react";

export const JobStatusBadge = ({ job }: { job: Partial<JobOrder> }) => {
    
    if (job.status === 'Rented Out' && job.type === 'Rental') {
        const allItemsReturned = job.items?.every(item => item.returned);
        if (allItemsReturned) {
            return (
                <Badge variant="default" className="flex items-center gap-1.5 w-fit bg-blue-600 hover:bg-blue-700">
                    <Undo2 className="h-3 w-3" /> Returned
                </Badge>
            );
        }
    }

    if (job.status === 'In Progress') {
        return (
            <Badge variant="outline" className="flex items-center gap-1.5 w-fit bg-amber-50 text-amber-800 border-amber-300 font-semibold text-xs animate-pulse shadow-xs">
                <Wrench className="h-3 w-3 text-amber-600" /> In Progress
            </Badge>
        );
    }

    if (job.status === 'Not Started') {
        const isInReview =
            job.workflowStage === 'review' ||
            job.workflowStage === 'pending_approval' ||
            (Array.isArray(job.assignedToIds) &&
                job.assignedToIds.length > 0 &&
                job.workflowStage !== 'approved' &&
                job.workflowStage !== 'cancelled');
        if (isInReview) {
            return (
                <Badge variant="outline" className="flex items-center gap-1.5 w-fit bg-sky-50 text-sky-800 border-sky-300 font-medium text-xs">
                    <Eye className="h-3 w-3 text-sky-600" /> In Review
                </Badge>
            );
        }
        return (
            <Badge variant="outline" className="flex items-center gap-1.5 w-fit bg-blue-50 text-blue-800 border-blue-300 font-medium text-xs">
                <Eye className="h-3 w-3 text-blue-600" /> Job Order
            </Badge>
        );
    }

    const variants: Record<JobOrder['status'], { variant: "default" | "secondary" | "outline" | "destructive", icon: React.ElementType, label: string }> = {
        'Not Started': { variant: 'outline', icon: Eye, label: 'Job Order' },
        'In Progress': { variant: 'secondary', icon: Wrench, label: 'In Progress' },
        'Rented Out': { variant: 'secondary', icon: Truck, label: 'Rented Out' },
        'Completed': { variant: 'default', icon: CheckCircle, label: 'Completed' },
        'Billed': { variant: 'default', icon: DollarSign, label: 'Billed' },
    };
    
    const { variant, icon: Icon, label } = variants[job.status!] || variants['Not Started'];
    return <Badge variant={variant} className="flex items-center gap-1.5 w-fit"><Icon className="h-3 w-3" /> {label}</Badge>;
};

export const PaymentStatusBadge = ({ status }: { status: JobOrder['paymentStatus'] }) => {
    const variants: Record<JobOrder['paymentStatus'], { variant: "default" | "secondary" | "outline" | "destructive", label: string }> = {
        'Unpaid': { variant: 'destructive', label: 'Unpaid' },
        'Partially Paid': { variant: 'secondary', label: 'Partial' },
        'Fully Paid': { variant: 'default', label: 'Paid' },
    };
    const { variant, label } = variants[status] || variants['Unpaid'];
    return <Badge variant={variant}>{label}</Badge>;
};
