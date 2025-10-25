
"use client";

import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Mock data - replace with actual data fetching
const incomingRequests = [
  // {
  //   businessName: "Innovate Inc.",
  //   requestedBy: "Alice Johnson",
  //   duration: "1 Year",
  //   totalCost: "450.00",
  //   status: "Pending",
  //   date: "2024-07-28",
  // },
];

const featurePrices = {
    "Job Orders": 10.00,
    "WorkFlow": 10.00,
    "Complaints": 5.00,
    "Requests": 8.00,
    "Requisitions": 8.00,
    "Financials": 15.00,
    "Operations Tracker": 12.00,
    "Inventory System": 10.00,
    "Quick Add System": 5.00,
    "File Manager": 10.00,
    "Client Base": 5.00,
    "User Management": 8.00,
}

export default function SubscriptionRequestsPage() {
    const { toast } = useToast();

    // State for platform settings
    const [bankName, setBankName] = useState("First Bank Nigeria");
    const [accountName, setAccountName] = useState("Tamunonimim Kellyiyi Ibama");
    const [accountNumber, setAccountNumber] = useState("3101900163");
    const [trialPeriod, setTrialPeriod] = useState("15");
    const [prices, setPrices] = useState(featurePrices);

    const handlePriceChange = (feature: string, value: string) => {
        setPrices(prev => ({
            ...prev,
            [feature]: parseFloat(value) || 0,
        }));
    };
    
    const handleSaveSettings = () => {
        // In a real app, you would save these settings to your database
        console.log({
            bankName,
            accountName,
            accountNumber,
            trialPeriod,
            prices,
        });
        toast({
            title: "Settings Saved",
            description: "Platform settings have been updated successfully.",
        });
    }

    return (
        <div className="space-y-8">
            <PageHeader
                title="Subscription Requests"
                description="Review and manage incoming subscription requests from businesses."
            />

            <Card>
                <CardHeader>
                    <CardTitle>Incoming Requests</CardTitle>
                    <CardDescription>
                        Review requests and then go to the Businesses page to update their subscription.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Business Name</TableHead>
                                <TableHead>Requested By</TableHead>
                                <TableHead>Duration</TableHead>
                                <TableHead>Total Cost</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {incomingRequests.length > 0 ? (
                                incomingRequests.map((req, index) => (
                                    <TableRow key={index}>
                                        <TableCell>{req.businessName}</TableCell>
                                        <TableCell>{req.requestedBy}</TableCell>
                                        <TableCell>{req.duration}</TableCell>
                                        <TableCell>${req.totalCost}</TableCell>
                                        <TableCell>{req.status}</TableCell>
                                        <TableCell>{req.date}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm">View</Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
                                        No incoming requests.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Manage Platform Settings</CardTitle>
                    <CardDescription>
                        Set the monthly price for each feature and configure bank details for payments.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="bank-name">Bank Name</Label>
                            <Input id="bank-name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="account-name">Account Name</Label>
                            <Input id="account-name" value={accountName} onChange={(e) => setAccountName(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="account-number">Account Number</Label>
                            <Input id="account-number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-2 max-w-xs">
                        <Label htmlFor="trial-period">Default Trial Period (Days)</Label>
                        <Input id="trial-period" type="number" value={trialPeriod} onChange={(e) => setTrialPeriod(e.target.value)} />
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
                        {Object.entries(prices).map(([feature, price]) => (
                            <div key={feature} className="space-y-2">
                                <Label htmlFor={`price-${feature.toLowerCase().replace(/\s/g, '-')}`}>{feature}</Label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">$</span>
                                    <Input
                                        id={`price-${feature.toLowerCase().replace(/\s/g, '-')}`}
                                        type="number"
                                        step="0.01"
                                        value={price.toFixed(2)}
                                        onChange={(e) => handlePriceChange(feature, e.target.value)}
                                        className="pl-7"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
                <CardHeader>
                     <Button className="w-fit" onClick={handleSaveSettings}>
                        <Save className="mr-2 h-4 w-4" /> Save Settings
                    </Button>
                </CardHeader>
            </Card>
        </div>
    );
}
