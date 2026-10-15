
"use client";

import { useState, useEffect } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Save } from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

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
    const { platformSettings, setPlatformSettings: setGlobalPlatformSettings } = useSettings();
    const [globalCurrency, setGlobalCurrency] = useState("USD");
    const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
    const { toast } = useToast();

    useEffect(() => {
        if (platformSettings) {
            setGlobalCurrency(platformSettings.superAdminCurrency || 'USD');
            setExchangeRates(platformSettings.exchangeRates || { USD: 1 });
        }
    }, [platformSettings]);

    const handleSaveSettings = async () => {
        try {
            const settingsRef = doc(db, 'global_settings', 'platform');
            await setDoc(settingsRef, { 
                superAdminCurrency: globalCurrency,
                exchangeRates: exchangeRates 
            }, { merge: true });
            
            // This will trigger the listener in useSettings to update the context
            setGlobalPlatformSettings(prev => ({
                ...prev,
                superAdminCurrency: globalCurrency,
                exchangeRates: exchangeRates
            }));

            toast({
                title: "Settings Saved",
                description: "Your preferences have been updated.",
            });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({
                title: "Error Saving Settings",
                description: error.message,
                variant: "destructive",
            });
        }
    };

    const handleRateChange = (currency: string, value: string) => {
        setExchangeRates(prev => ({
            ...prev,
            [currency]: parseFloat(value) || 0,
        }));
    };

    return (
        <div className="space-y-8">
            <PageHeader
                title="Settings"
                description="Manage platform-wide configurations and your personal preferences."
            />

            <Card>
                <CardHeader>
                    <CardTitle>Super Admin Preferences</CardTitle>
                    <CardDescription>Customize your dashboard view.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="max-w-md space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="global-currency">Global Currency View</Label>
                            <Select value={globalCurrency} onValueChange={setGlobalCurrency}>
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
                                This changes the currency display for you as a Super Admin. It does not change the business's base currency.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Exchange Rates</CardTitle>
                    <CardDescription>Set exchange rates relative to the base currency (USD). 1 USD = ?</CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {currencies.filter(c => c.value !== 'USD').map((currency) => (
                            <div key={currency.value} className="space-y-2">
                                <Label htmlFor={`rate-${currency.value}`}>{currency.label}</Label>
                                <Input
                                    id={`rate-${currency.value}`}
                                    type="number"
                                    step="any"
                                    value={exchangeRates[currency.value] || ''}
                                    onChange={(e) => handleRateChange(currency.value, e.target.value)}
                                    placeholder={`e.g., 1400.00`}
                                />
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
            
            <Button onClick={handleSaveSettings}>
                <Save className="mr-2 h-4 w-4" /> Save All Settings
            </Button>
        </div>
    );
}
