
import { Badge } from "@/components/ui/badge";
import { JobOrder } from "@/lib/types";
import { CheckCircle, Truck, Eye, DollarSign, Wrench } from "lucide-react";

export const JobStatusBadge = ({ status }: { status: JobOrder['status'] }) => {
    const variants: Record<JobOrder['status'], { variant: "default" | "secondary" | "outline" | "destructive", icon: React.ElementType, label: string }> = {
        'Not Started': { variant: 'outline', icon: Eye, label: 'Not Started' },
        'In Progress': { variant: 'secondary', icon: Wrench, label: 'In Progress' },
        'Rented Out': { variant: 'secondary', icon: Truck, label: 'Rented Out' },
        'Completed': { variant: 'default', icon: CheckCircle, label: 'Completed' },
        'Billed': { variant: 'default', icon: DollarSign, label: 'Billed' },
    };
    const { variant, icon: Icon, label } = variants[status] || variants['Not Started'];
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
