
"use client";

import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const currencies = [
    { value: 'USD', label: 'USD ($) - United States Dollar' },
    { value: 'EUR', label: 'EUR (€) - Euro' },
    { value: 'GBP', label: 'GBP (£) - British Pound Sterling' },
    { value: 'JPY', label: 'JPY (¥) - Japanese Yen' },
    { value: 'AUD', label: 'AUD (A$) - Australian Dollar' },
    { value: 'CAD', label: 'CAD (C$) - Canadian Dollar' },
    { value: 'CHF', label: 'CHF (Fr) - Swiss Franc' },
    { value: 'CNY', label: 'CNY (元) - Chinese Yuan' },
    { value: 'SEK', label: 'SEK (kr) - Swedish Krona' },
    { value: 'NZD', label: 'NZD (NZ$) - New Zealand Dollar' },
    { value: 'NGN', label: 'NGN (₦) - Nigerian Naira' },
];

export default function SuperAdminSettingsPage() {
    const [globalCurrency, setGlobalCurrency] = useState("USD");
    const { toast } = useToast();

    const handleCurrencyChange = (value: string) => {
        setGlobalCurrency(value);
        // In a real app, you would save this to the super admin's settings in the database.
        toast({
            title: "Currency View Updated",
            description: "Your currency preference has been saved.",
        });
    };

    return (
        <div className="space-y-8">
            <PageHeader
                title="Settings"
                description="Manage platform-wide configurations."
            />

            <Card>
                <CardHeader>
                    <CardTitle>Super Admin Settings</CardTitle>
                    <CardDescription>Manage platform-wide settings.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="max-w-md space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="global-currency">Global Currency View</Label>
                            <Select value={globalCurrency} onValueChange={handleCurrencyChange}>
                                <SelectTrigger id="global-currency">
                                    <SelectValue placeholder="Select a currency" />
                                </SelectTrigger>
                                <SelectContent>
                                    {currencies.map(c => (
                                        <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-sm text-muted-foreground">
                                This changes the currency display for you as a Super Admin, allowing you to see values in your preferred currency. It does not change the business's base currency.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
