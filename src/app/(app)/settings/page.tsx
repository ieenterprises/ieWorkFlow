"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Users, Percent, Store, PlusCircle, MoreHorizontal, Edit, Trash2, CreditCard, KeyRound, RefreshCw, Loader2, DollarSign, Wrench, Building, Upload, ShoppingCart, Banknote, FileSignature, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useSettings, type BranchType, type PaymentType, type Tax, type AccessCode, User, type WorkshopStage, type FeatureSettings, type CertificateStatusOption, type BankAccount } from "@/hooks/use-settings";
import type { Business } from "@/lib/types";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { combineUploadedFiles, openLocalFileInNewTab } from "@/lib/pdf-merge-utils";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { allFeatures } from "@/lib/permissions";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { SUPPORTED_CURRENCIES, DEFAULT_EXCHANGE_RATES, getCurrencySymbol, getCurrencyCode, fetchLiveExchangeRates } from "@/lib/currency";
import { ApiIntegrationsCard } from "@/components/api-integrations-card";

const settingsNav = [
  { id: "profile", label: "Business Profile", icon: Building },
  { id: "workshop", label: "WorkFlow", icon: Wrench },
  { id: "taxes_currency", label: "Currency & Taxes", icon: DollarSign },
  { id: "payment_types", label: "Payment Types", icon: CreditCard },
  { id: "api_integrations", label: "API & AI Agent", icon: KeyRound },
  { id: "subscription", label: "Subscription", icon: ShoppingCart },
];

const currencies = SUPPORTED_CURRENCIES.map(c => ({
  value: c.code,
  label: `${c.code} (${c.symbol}) - ${c.name}`
}));

const EMPTY_TAX: Partial<Tax> = { name: '', rate: 0, type: 'Added', is_default: false };
const EMPTY_PAYMENT_TYPE: Partial<PaymentType> = { name: '', type: 'Other' };
const EMPTY_WORKSHOP_STAGE: Partial<WorkshopStage> = { name: '', order: 1 };
const EMPTY_CERTIFICATE_STATUS: Partial<CertificateStatusOption> = { name: '' };

const uid = () => `acc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

export default function SettingsPage() {
  const { 
    businessProfile,
    updateBusinessProfile,
    loggedInUser,
    workshopStages,
    workshopSettings,
    setWorkshopSettings,
    addCertificateStatusOption,
    updateCertificateStatusOption,
    deleteCertificateStatusOption,
    taxes,
    currency,
    setCurrency,
    exchangeRates,
    setExchangeRates,
    paymentTypes,
    users,
    generateAccessCode,
    addWorkshopStage,
    updateWorkshopStage,
    deleteWorkshopStage,
    addTax,
    updateTax,
    deleteTax,
    addPaymentType,
    updatePaymentType,
    deletePaymentType,
    featurePrices,
    platformSettings,
    submitSubscriptionRequest,
  } = useSettings();
  
  const [activeSection, setActiveSection] = useState("profile");
  
  const { toast } = useToast();

  const [isAddCurrencyDialogOpen, setIsAddCurrencyDialogOpen] = useState(false);
  const [newCurrencyCode, setNewCurrencyCode] = useState("");
  const [newCurrencyRate, setNewCurrencyRate] = useState("");
  const [isSyncingLiveRates, setIsSyncingLiveRates] = useState(false);
  const [lastRatesSyncTime, setLastRatesSyncTime] = useState<string | null>(null);

  const handleFetchLiveRates = async (targetBase?: string) => {
    const baseToUse = targetBase || currency || "NGN";
    setIsSyncingLiveRates(true);
    try {
      const res = await fetchLiveExchangeRates(baseToUse);
      if (res.success && res.rates && Object.keys(res.rates).length > 0) {
        setExchangeRates(res.rates);
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setLastRatesSyncTime(timeStr);
        toast({
          title: "Real-Time Exchange Rates Synced",
          description: `Successfully loaded live market rates for base currency ${baseToUse} (via open.er-api.com at ${timeStr}).`,
        });
      } else {
        toast({
          title: "Failed to Fetch Live Rates",
          description: res.error || "Could not retrieve live exchange rates.",
          variant: "destructive",
        });
      }
    } catch (err: any) {
      toast({
        title: "Exchange Rate Error",
        description: err?.message || "Failed to sync exchange rates.",
        variant: "destructive",
      });
    } finally {
      setIsSyncingLiveRates(false);
    }
  };

  const handleUpdateRate = (code: string, newRate: number) => {
    if (newRate <= 0) return;
    setExchangeRates((prev) => ({
      ...prev,
      [code]: newRate,
    }));
    toast({ title: "Exchange Rate Updated", description: `1 ${code} = ${newRate.toLocaleString()} ${currency}` });
  };

  const handleAddCurrencyRate = () => {
    if (!newCurrencyCode) return;
    const rate = parseFloat(newCurrencyRate) || 1;
    setExchangeRates((prev) => ({
      ...(prev && Object.keys(prev).length > 0 ? prev : DEFAULT_EXCHANGE_RATES),
      [newCurrencyCode]: rate,
    }));
    setIsAddCurrencyDialogOpen(false);
    setNewCurrencyCode("");
    setNewCurrencyRate("");
    toast({ title: "Currency Added", description: `Added ${newCurrencyCode} at equivalent 1 ${newCurrencyCode} = ${rate.toLocaleString()} ${currency}` });
  };

  const handleRemoveCurrencyRate = (code: string) => {
    if (code === currency) {
      toast({ title: "Cannot Remove Base Currency", variant: "destructive" });
      return;
    }
    setExchangeRates((prev) => {
      const current = prev && Object.keys(prev).length > 0 ? { ...prev } : { ...DEFAULT_EXCHANGE_RATES };
      delete current[code];
      return { ...current };
    });
    toast({ title: "Currency Removed", description: `${code} has been removed from exchange rates.` });
  };

  const configuredRates = useMemo(() => {
    const base = exchangeRates && Object.keys(exchangeRates).length > 0
      ? { ...exchangeRates }
      : { ...DEFAULT_EXCHANGE_RATES };
    base[currency] = 1;
    return base;
  }, [exchangeRates, currency]);
  
  const [isTaxDialogOpen, setIsTaxDialogOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<Partial<Tax> | null>(null);

  const [isPaymentTypeDialogOpen, setIsPaymentTypeDialogOpen] = useState(false);
  const [editingPaymentType, setEditingPaymentType] = useState<Partial<PaymentType> | null>(null);
  
  const [isWorkshopStageDialogOpen, setIsWorkshopStageDialogOpen] = useState(false);
  const [editingWorkshopStage, setEditingWorkshopStage] = useState<Partial<WorkshopStage> | null>(null);

  const [isCertificateStatusDialogOpen, setIsCertificateStatusDialogOpen] = useState(false);
  const [editingCertificateStatus, setEditingCertificateStatus] = useState<Partial<CertificateStatusOption> | null>(null);

  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<AccessCode | null>(null);

  const [workshopPageTitle, setWorkshopPageTitle] = useState(workshopSettings?.pageTitle || 'WorkFlow');
  
  const [editingBusinessName, setEditingBusinessName] = useState('');
  const [editingBusinessAddress, setEditingBusinessAddress] = useState('');
  const [editingBusinessSlogan, setEditingBusinessSlogan] = useState('');
  const [editingBusinessEmail, setEditingBusinessEmail] = useState('');
  const [editingBusinessPhone, setEditingBusinessPhone] = useState('');
  const [editingRegistrationNumber, setEditingRegistrationNumber] = useState('');
  const [editingTaxIdentificationNumber, setEditingTaxIdentificationNumber] = useState('');
  const [editingDefaultPoTerms, setEditingDefaultPoTerms] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [headerBannerFile, setHeaderBannerFile] = useState<File | null>(null);
  const [editingHeaderStyle, setEditingHeaderStyle] = useState<'standard' | 'banner'>('standard');
  const [editingBankAccounts, setEditingBankAccounts] = useState<BankAccount[]>([]);
  const [editingThemeColors, setEditingThemeColors] = useState<string[]>(['#000000', '#fef08a', '#fef08a', '#22c55e']);

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Subscription state
  const [subscriptionDuration, setSubscriptionDuration] = useState(1);
  const [selectedFeatures, setSelectedFeatures] = useState<FeatureSettings>({});
  const [proofOfPayment, setProofOfPayment] = useState<File | null>(null);
  const [totalCost, setTotalCost] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  useEffect(() => {
    setWorkshopPageTitle(workshopSettings?.pageTitle || 'WorkFlow');
  }, [workshopSettings]);
  
  useEffect(() => {
    if (businessProfile) {
      setEditingBusinessName(businessProfile.name || '');
      setEditingBusinessAddress(businessProfile.address || '');
      setEditingBusinessSlogan(businessProfile.slogan || '');
      setEditingBusinessEmail(businessProfile.email || '');
      setEditingBusinessPhone(businessProfile.phone || '');
      setEditingRegistrationNumber(businessProfile.registrationNumber || '');
      setEditingTaxIdentificationNumber(businessProfile.taxIdentificationNumber || '');
      setEditingDefaultPoTerms(businessProfile.defaultPoTerms || '');
      setEditingBankAccounts(businessProfile.bankAccounts || []);
      setEditingThemeColors(businessProfile.themeColors || ['#000000', '#fef08a', '#fef08a', '#22c55e']);
      setEditingHeaderStyle(businessProfile.headerStyle || (businessProfile.headerBannerUrl ? 'banner' : 'standard'));
    }
  }, [businessProfile]);
  
  const conversionRate = useMemo(() => platformSettings?.exchangeRates?.[currency] || 1, [platformSettings, currency]);

  useEffect(() => {
    const baseCost = Object.keys(selectedFeatures).reduce((acc, featureId) => {
      if (selectedFeatures[featureId]) {
        return acc + (featurePrices[featureId] || 0);
      }
      return acc;
    }, 0);
    const convertedCost = baseCost * conversionRate;
    setTotalCost(convertedCost * subscriptionDuration);
  }, [selectedFeatures, subscriptionDuration, featurePrices, conversionRate]);



  const handleWorkshopTitleChange = () => {
    setWorkshopSettings({ ...workshopSettings, pageTitle: workshopPageTitle });
    toast({ title: 'WorkFlow title updated' });
  };
  
  const readFileAsOptimizedDataUrl = (file: File, maxW: number = 800, maxH: number = 500): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (e) => {
        const rawResult = e.target?.result as string;
        const img = new window.Image();
        img.onerror = () => resolve(rawResult);
        img.onload = () => {
          const MAX_WIDTH = maxW;
          const MAX_HEIGHT = maxH;
          let width = img.width;
          let height = img.height;

          if (width > MAX_WIDTH || height > MAX_HEIGHT) {
            if (width / height > MAX_WIDTH / MAX_HEIGHT) {
              height = Math.round((height * MAX_WIDTH) / width);
              width = MAX_WIDTH;
            } else {
              width = Math.round((width * MAX_HEIGHT) / height);
              height = MAX_HEIGHT;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(rawResult);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const isPng = file.type === "image/png";
          const dataUrl = canvas.toDataURL(isPng ? "image/png" : "image/jpeg", 0.92);
          resolve(dataUrl);
        };
        img.src = rawResult;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSaveProfile = async (options?: boolean | { removeLogo?: boolean; removeBanner?: boolean }) => {
    if (!loggedInUser?.businessId || !businessProfile) return;
    
    setIsSavingProfile(true);
    const opts = typeof options === 'boolean' ? { removeLogo: options } : (options || {});
    let logoUrl = businessProfile.logoUrl;
    let headerBannerUrl = businessProfile.headerBannerUrl;
    
    if (opts.removeLogo) {
        logoUrl = null;
    }
    if (opts.removeBanner) {
        headerBannerUrl = null;
    }

    try {
      if (logoFile && !opts.removeLogo) {
        setUploadProgress(15);
        logoUrl = await readFileAsOptimizedDataUrl(logoFile, 800, 500);
        setUploadProgress(40);
        try {
          const filePath = `business_logos/${loggedInUser.businessId}/${logoFile.name}`;
          await uploadFile(loggedInUser.businessId, `business_logos/${loggedInUser.businessId}`, logoFile, p => setUploadProgress(40 + p*0.2));
        } catch (storageErr) {
          console.info("Using embedded optimized logo URL directly (storage skipped/offline):", storageErr);
        }
      }

      if (headerBannerFile && !opts.removeBanner) {
        setUploadProgress(50);
        headerBannerUrl = await readFileAsOptimizedDataUrl(headerBannerFile, 1800, 600);
        setUploadProgress(80);
        try {
          const filePath = `business_headers/${loggedInUser.businessId}/${headerBannerFile.name}`;
          await uploadFile(loggedInUser.businessId, `business_headers/${loggedInUser.businessId}`, headerBannerFile, p => setUploadProgress(80 + p*0.2));
        } catch (storageErr) {
          console.info("Using embedded optimized header banner URL directly (storage skipped/offline):", storageErr);
        }
      }
      setUploadProgress(100);

      const targetHeaderStyle = opts.removeBanner
        ? 'standard'
        : (headerBannerFile || headerBannerUrl ? editingHeaderStyle : 'standard');

      const profileData: Partial<Business> = {
        name: editingBusinessName,
        address: editingBusinessAddress,
        slogan: editingBusinessSlogan,
        email: editingBusinessEmail,
        phone: editingBusinessPhone,
        registrationNumber: editingRegistrationNumber.trim() || null,
        taxIdentificationNumber: editingTaxIdentificationNumber.trim() || null,
        defaultPoTerms: editingDefaultPoTerms.trim() || null,
        logoUrl: logoUrl,
        headerBannerUrl: headerBannerUrl,
        headerStyle: targetHeaderStyle,
        bankAccounts: editingBankAccounts,
        themeColors: editingThemeColors,
      };

      await updateBusinessProfile(profileData);
      toast({ 
        title: opts.removeLogo 
          ? "Logo removed" 
          : opts.removeBanner 
          ? "Header banner removed" 
          : "Business Profile Updated" 
      });
      if (opts.removeLogo || logoFile) setLogoFile(null);
      if (opts.removeBanner || headerBannerFile) setHeaderBannerFile(null);

    } catch (error: any) {
      toast({ title: "Error saving profile", description: error.message, variant: "destructive" });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAddBankAccount = () => {
    setEditingBankAccounts(prev => [...prev, { id: uid(), accountName: '', accountNumber: '', bankName: '', sortCode: '', swiftCode: '', correspondingBank: '' }]);
  };

  const handleRemoveBankAccount = (id: string) => {
    setEditingBankAccounts(prev => prev.filter(a => a.id !== id));
  };

  const handleBankAccountChange = (id: string, field: keyof BankAccount, value: string) => {
    setEditingBankAccounts(prev => prev.map(a => a.id === id ? { ...a, [field]: value } : a));
  };

  const handleThemeColorChange = (index: number, value: string) => {
    const newColors = [...editingThemeColors];
    newColors[index] = value;
    setEditingThemeColors(newColors);
  };

  // WorkFlow Stage Handlers
  const handleOpenWorkshopStageDialog = (stage: Partial<WorkshopStage> | null) => {
    const nextOrder = workshopStages.length > 0 ? Math.max(...workshopStages.map(s => s.order)) + 1 : 1;
    setEditingWorkshopStage(stage ? { ...stage } : { ...EMPTY_WORKSHOP_STAGE, order: nextOrder });
    setIsWorkshopStageDialogOpen(true);
  };

  const handleDeleteWorkshopStage = async (stageId: string) => {
    const success = await deleteWorkshopStage(stageId);
    if (success) {
      toast({ title: "WorkFlow Stage Deleted" });
    } else {
      toast({ title: "Error", description: "Could not delete stage.", variant: "destructive" });
    }
  };
  
  const handleWorkshopStageFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const stageData = {
      name: formData.get('name') as string,
      order: parseInt(formData.get('order') as string, 10),
    };

    if (editingWorkshopStage?.id) {
      updateWorkshopStage(editingWorkshopStage.id, stageData);
      toast({ title: "WorkFlow Stage Updated" });
    } else {
      addWorkshopStage(stageData);
      toast({ title: "WorkFlow Stage Added" });
    }
    setIsWorkshopStageDialogOpen(false);
  };

  // Certificate Status Handlers
  const handleOpenCertificateStatusDialog = (status: Partial<CertificateStatusOption> | null) => {
    setEditingCertificateStatus(status ? { ...status } : EMPTY_CERTIFICATE_STATUS);
    setIsCertificateStatusDialogOpen(true);
  };

  const handleSaveCertificateStatus = () => {
    if (!editingCertificateStatus?.name) return;
    if (editingCertificateStatus.id) {
      updateCertificateStatusOption(editingCertificateStatus.id, { name: editingCertificateStatus.name });
      toast({ title: "Status Option Updated" });
    } else {
      addCertificateStatusOption({ name: editingCertificateStatus.name });
      toast({ title: "Status Option Added" });
    }
    setIsCertificateStatusDialogOpen(false);
  };

  const handleDeleteCertificateStatus = (id: string) => {
    deleteCertificateStatusOption(id);
    toast({ title: "Status Option Deleted" });
  };


  // Tax Handlers
  const handleOpenTaxDialog = (tax: Partial<Tax> | null) => {
      setEditingTax(tax ? { ...tax } : EMPTY_TAX);
      setIsTaxDialogOpen(true);
  }

  const handleDeleteTax = (taxId: string) => {
      deleteTax(taxId);
      toast({ title: "Tax Deleted" });
  }
  
  const handleTaxFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const taxData = {
        name: formData.get('name') as string,
        rate: parseFloat(formData.get('rate') as string),
        type: formData.get('type') as 'Added' | 'Included',
        is_default: (formData.get('is_default') as string) === 'on',
    };

    if (editingTax?.id) {
        updateTax(editingTax.id, taxData);
        toast({ title: "Tax Updated" });
    } else {
        addTax(taxData);
        toast({ title: "Tax Added" });
    }
    setIsTaxDialogOpen(false);
  }

  // Payment Type Handlers
  const handleOpenPaymentTypeDialog = (pt: Partial<PaymentType> | null) => {
    setEditingPaymentType(pt ? { ...pt } : EMPTY_PAYMENT_TYPE);
    setIsPaymentTypeDialogOpen(true);
  };

  const handleDeletePaymentType = (id: string) => {
    deletePaymentType(id);
    toast({ title: "Payment Type Deleted" });
  };

  const handlePaymentTypeFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const ptData = {
      name: formData.get('name') as string,
      type: formData.get('type') as 'Cash' | 'Card' | 'Credit' | 'Other',
    };

    if (editingPaymentType?.id) {
      updatePaymentType(editingPaymentType.id, ptData);
      toast({ title: "Payment Type Updated" });
    } else {
      addPaymentType(ptData);
      toast({ title: "Payment Type Added" });
    }
    setIsPaymentTypeDialogOpen(false);
  };
  
  const handleGenerateCode = async () => {
    setIsGeneratingCode(true);
    const newCode = await generateAccessCode();
    if (newCode) {
      setGeneratedCode(newCode);
    } else {
      toast({ title: "Error", description: "Could not generate access code.", variant: "destructive" });
    }
    setIsGeneratingCode(false);
  };

  const handleFeatureToggle = (featureId: string) => {
    setSelectedFeatures(prev => ({
        ...prev,
        [featureId]: !prev[featureId],
    }));
  };

  const handleSubmitSubscriptionRequest = async () => {
    if (!proofOfPayment) {
        toast({ title: "Proof of Payment Required", description: "Please upload your proof of payment.", variant: 'destructive' });
        return;
    }
    if (!loggedInUser?.id || !loggedInUser.businessId) {
        toast({ title: "User not identified", description: "Cannot submit request.", variant: 'destructive' });
        return;
    }
    
    setIsSubmitting(true);
    try {
        const baseCost = Object.keys(selectedFeatures).reduce((acc, featureId) => {
          if (selectedFeatures[featureId]) {
            return acc + (featurePrices[featureId] || 0);
          }
          return acc;
        }, 0) * subscriptionDuration;
        
        const requestData = {
            businessId: loggedInUser.businessId,
            requestedById: loggedInUser.id,
            duration: subscriptionDuration,
            selectedFeatures,
            totalCost: baseCost, // Always submit the cost in base currency (USD)
        };
        await submitSubscriptionRequest(requestData, proofOfPayment);
        toast({ title: "Request Submitted", description: "Your subscription request has been sent for review." });
        setProofOfPayment(null);
        setSelectedFeatures({});
        setSubscriptionDuration(1);
    } catch(error: any) {
        toast({ title: "Submission Failed", description: error.message, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const sortedWorkshopStages = useMemo(() => {
    return [...workshopStages].sort((a, b) => a.order - b.order);
  }, [workshopStages]);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <PageHeader
          title="Settings"
          description="Configure the features and behavior of your system."
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        <aside className="md:col-span-1">
          <nav className="flex flex-col space-y-1">
            {settingsNav.map((item) => (
              <Button
                key={item.id}
                variant="ghost"
                className={cn(
                    "justify-start",
                    activeSection === item.id && "bg-primary/10 text-primary hover:bg-primary/10"
                )}
                onClick={() => setActiveSection(item.id)}
              >
                {item.icon && <item.icon className="mr-2 h-4 w-4" />}
                {item.label}
              </Button>
            ))}
          </nav>
        </aside>

        <main className="md:col-span-3">
             {activeSection === 'profile' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Business Profile</CardTitle>
                        <CardDescription>Update your company's name, address, and logo for printable documents.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-2">
                            <Label htmlFor="business-name">Business Name</Label>
                            <Input id="business-name" value={editingBusinessName} onChange={(e) => setEditingBusinessName(e.target.value)} />
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="business-slogan">Business Slogan/Motto</Label>
                            <Input id="business-slogan" value={editingBusinessSlogan} onChange={(e) => setEditingBusinessSlogan(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="business-address">Business Address</Label>
                            <Textarea id="business-address" value={editingBusinessAddress} onChange={(e) => setEditingBusinessAddress(e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="business-email">Business Email</Label>
                                <Input id="business-email" type="email" value={editingBusinessEmail} onChange={(e) => setEditingBusinessEmail(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="business-phone">Business Phone</Label>
                                <Input id="business-phone" type="tel" value={editingBusinessPhone} onChange={(e) => setEditingBusinessPhone(e.target.value)} />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="business-reg-no">Business Registration Number (RC/BN)</Label>
                                <Input 
                                    id="business-reg-no" 
                                    placeholder="e.g. RC-38989" 
                                    value={editingRegistrationNumber} 
                                    onChange={(e) => setEditingRegistrationNumber(e.target.value)} 
                                />
                                <p className="text-xs text-muted-foreground">Appears immediately after the header across all printable documents.</p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="business-tin">Business Tax Identification Number (TIN)</Label>
                                <Input 
                                    id="business-tin" 
                                    placeholder="e.g. TIN-119398843894" 
                                    value={editingTaxIdentificationNumber} 
                                    onChange={(e) => setEditingTaxIdentificationNumber(e.target.value)} 
                                />
                                <p className="text-xs text-muted-foreground">Appears immediately after the header on Proforma Invoices and Invoices.</p>
                            </div>
                        </div>
                        <div className="space-y-2 pt-2">
                            <Label htmlFor="default-po-terms">Default Purchase Order Terms &amp; Conditions</Label>
                            <Textarea
                                id="default-po-terms"
                                placeholder={"Enter default PO Terms & Conditions (e.g.\n1. Payment terms: 30 days upon delivery & invoice submission.\n2. Vendor must deliver goods with signed waybill matching exact PO items.\n3. Defective items will be rejected at vendor's cost.)"}
                                rows={4}
                                value={editingDefaultPoTerms}
                                onChange={(e) => setEditingDefaultPoTerms(e.target.value)}
                            />
                            <p className="text-xs text-muted-foreground">
                                Auto-fills the Terms &amp; Conditions box on every Purchase Order (can still be customized per PO before printing).
                            </p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="business-logo">Business Logo (Option 1)</Label>
                            <div className="flex items-center gap-4 flex-wrap">
                            {(logoFile || businessProfile?.logoUrl) && (
                              <div className="relative h-16 w-28 border rounded-md p-1 bg-muted/20 flex items-center justify-center overflow-hidden">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={logoFile ? URL.createObjectURL(logoFile) : businessProfile?.logoUrl!}
                                  alt="Business logo preview"
                                  className="max-h-full max-w-full object-contain"
                                />
                              </div>
                            )}
                            <div className="flex flex-col gap-1">
                              <Input id="business-logo" type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} className="max-w-xs" />
                              {logoFile && (
                                <p className="text-[11px] text-amber-600 font-medium">New logo selected. Click &quot;Save Business Profile&quot; below to apply.</p>
                              )}
                            </div>
                            {businessProfile?.logoUrl && (
                                <Button variant="destructive" size="sm" onClick={() => handleSaveProfile({ removeLogo: true })}>
                                    <Trash2 className="mr-2 h-4 w-4" /> Remove Logo
                                </Button>
                            )}
                            </div>
                        </div>

                        <Separator className="my-6" />

                        {/* Document Header Design: Option 1 vs Option 2 */}
                        <div className="space-y-4">
                            <div>
                                <h3 className="text-base font-semibold">Document Header Style (Option 1 vs Option 2)</h3>
                                <p className="text-sm text-muted-foreground">
                                    Configure how the top header looks across all generated documents (Purchase Requisitions, Quotes, Invoices, Waybills, etc.).
                                </p>
                            </div>

                            {/* Header Options Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div 
                                    onClick={() => setEditingHeaderStyle('standard')}
                                    className={`border rounded-xl p-4 cursor-pointer transition-all flex flex-col justify-between ${
                                        editingHeaderStyle === 'standard' 
                                            ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs' 
                                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                    }`}
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-sm flex items-center gap-2">
                                                <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${editingHeaderStyle === 'standard' ? 'border-emerald-600' : 'border-slate-400'}`}>
                                                    {editingHeaderStyle === 'standard' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                                                </span>
                                                Option 1: Standard Side-by-Side Header
                                            </span>
                                            <Badge variant="outline" className="text-xs">Original Default</Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground leading-relaxed">
                                            Logo & company details on the left; Document Title (Purchase Requisition, Quotation, etc.) & Date/Ref on the right.
                                        </p>
                                    </div>
                                    <div className="mt-3 p-2 bg-slate-100 dark:bg-slate-900 border rounded text-[11px] flex justify-between items-center text-slate-500">
                                        <span className="font-medium">🏢 [Logo] {editingBusinessName || 'Company'}</span>
                                        <span className="font-bold uppercase tracking-wider text-[10px]">PURCHASE REQUISITION</span>
                                    </div>
                                </div>

                                <div 
                                    onClick={() => setEditingHeaderStyle('banner')}
                                    className={`border rounded-xl p-4 cursor-pointer transition-all flex flex-col justify-between ${
                                        editingHeaderStyle === 'banner' 
                                            ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs' 
                                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                    }`}
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-sm flex items-center gap-2">
                                                <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${editingHeaderStyle === 'banner' ? 'border-emerald-600' : 'border-slate-400'}`}>
                                                    {editingHeaderStyle === 'banner' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                                                </span>
                                                Option 2: Full-Width Letterhead Banner
                                            </span>
                                            <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-xs">Official Banner</Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground leading-relaxed">
                                            Uploaded header banner image takes over the top full width; Document Title and details appear cleanly beneath it.
                                        </p>
                                    </div>
                                    <div className="mt-3 p-1.5 bg-slate-100 dark:bg-slate-900 border rounded text-[10px] space-y-1">
                                        <div className="bg-slate-200 dark:bg-slate-800 rounded py-1 text-center font-bold text-slate-600 dark:text-slate-300 text-[10px]">
                                            [ FULL-WIDTH HEADER BANNER IMAGE ]
                                        </div>
                                        <div className="flex justify-between items-center text-slate-500 px-1 pt-0.5">
                                            <span>Initiator: Admin</span>
                                            <span className="font-bold uppercase text-[9px]">PURCHASE REQUISITION</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Header Banner Upload for Option 2 */}
                            <div className="p-4 border rounded-xl bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label htmlFor="header-banner" className="font-semibold text-sm">Upload Header Banner Image (Option 2)</Label>
                                        <p className="text-xs text-muted-foreground">
                                            Upload your company&apos;s wide top-banner / letterhead graphic (PNG, JPG, WEBP).
                                        </p>
                                    </div>
                                    {(headerBannerFile || businessProfile?.headerBannerUrl) && (
                                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-xs">
                                            Banner Uploaded
                                        </Badge>
                                    )}
                                </div>

                                {(headerBannerFile || businessProfile?.headerBannerUrl) && (
                                    <div className="relative border rounded-lg p-2 bg-white dark:bg-slate-950 flex flex-col items-center justify-center overflow-hidden max-h-36">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={headerBannerFile ? URL.createObjectURL(headerBannerFile) : businessProfile?.headerBannerUrl!}
                                            alt="Header Banner Preview"
                                            className="max-h-32 w-auto object-contain"
                                        />
                                    </div>
                                )}

                                <div className="flex items-center gap-4 flex-wrap">
                                    <div className="flex flex-col gap-1">
                                        <Input 
                                            id="header-banner" 
                                            type="file" 
                                            accept="image/*" 
                                            onChange={(e) => {
                                                const file = e.target.files?.[0] || null;
                                                setHeaderBannerFile(file);
                                                if (file) setEditingHeaderStyle('banner');
                                            }} 
                                            className="max-w-xs" 
                                        />
                                        {headerBannerFile && (
                                            <p className="text-[11px] text-amber-600 font-medium">
                                                New header banner selected. Click &quot;Save Business Profile&quot; below to apply.
                                            </p>
                                        )}
                                    </div>
                                    {businessProfile?.headerBannerUrl && (
                                        <Button 
                                            variant="destructive" 
                                            size="sm" 
                                            onClick={() => handleSaveProfile({ removeBanner: true })}
                                        >
                                            <Trash2 className="mr-2 h-4 w-4" /> Remove Header Banner
                                        </Button>
                                    )}
                                </div>
                                <p className="text-[11px] text-slate-500 italic">
                                    * If no header banner is uploaded, all documents will automatically use Option 1 (Standard Header).
                                </p>
                            </div>
                        </div>

                        <Separator className="my-6" />

                        <div className="space-y-4">
                            <h3 className="text-lg font-semibold">Print Theme Colors</h3>
                            <p className="text-sm text-muted-foreground">Select colors to customize your generated PDF documents (Invoices, Quotes, etc.).</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="space-y-2">
                                    <Label>Business Name Color</Label>
                                    <Input type="color" value={editingThemeColors[0]} onChange={e => handleThemeColorChange(0, e.target.value)} className="h-10 p-1" />
                                </div>
                                <div className="space-y-2">
                                    <Label>Table Header Background</Label>
                                    <Input type="color" value={editingThemeColors[1]} onChange={e => handleThemeColorChange(1, e.target.value)} className="h-10 p-1" />
                                </div>
                                <div className="space-y-2">
                                    <Label>Quote Total Background</Label>
                                    <Input type="color" value={editingThemeColors[2]} onChange={e => handleThemeColorChange(2, e.target.value)} className="h-10 p-1" />
                                </div>
                                <div className="space-y-2">
                                    <Label>Invoice Total Background</Label>
                                    <Input type="color" value={editingThemeColors[3]} onChange={e => handleThemeColorChange(3, e.target.value)} className="h-10 p-1" />
                                </div>
                            </div>
                        </div>

                        <Separator className="my-6" />
                        
                        <div className="space-y-4">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-semibold">Bank Accounts</h3>
                                <Button size="sm" variant="outline" onClick={handleAddBankAccount}>
                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Account
                                </Button>
                            </div>
                            <div className="space-y-4">
                                {editingBankAccounts.map((account) => (
                                    <div key={account.id} className="p-4 border rounded-lg bg-secondary/30 relative">
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="absolute top-2 right-2 h-8 w-8 text-destructive"
                                            onClick={() => handleRemoveBankAccount(account.id)}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            <div className="space-y-2">
                                                <Label>Bank Name</Label>
                                                <Input
                                                    placeholder="e.g., First Bank"
                                                    value={account.bankName}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'bankName', e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Account Name</Label>
                                                <Input
                                                    placeholder="e.g., Acme Ltd"
                                                    value={account.accountName}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'accountName', e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Account Number</Label>
                                                <Input
                                                    placeholder="e.g., 1234567890"
                                                    value={account.accountNumber}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'accountNumber', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 pt-3 border-t border-border/50">
                                            <div className="space-y-2">
                                                <Label>Sort Code (Optional)</Label>
                                                <Input
                                                    placeholder="e.g., 011151003"
                                                    value={account.sortCode || ''}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'sortCode', e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Swift Code (Optional)</Label>
                                                <Input
                                                    placeholder="e.g., FBNINGLA"
                                                    value={account.swiftCode || ''}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'swiftCode', e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Corresponding Bank (Optional)</Label>
                                                <Input
                                                    placeholder="e.g., Citibank N.A., New York"
                                                    value={account.correspondingBank || ''}
                                                    onChange={(e) => handleBankAccountChange(account.id, 'correspondingBank', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {editingBankAccounts.length === 0 && (
                                    <p className="text-sm text-muted-foreground text-center py-4">No bank accounts added yet.</p>
                                )}
                            </div>
                        </div>

                         {isSavingProfile && <Progress value={uploadProgress} className="mt-2" />}
                    </CardContent>
                    <CardFooter>
                        <Button onClick={() => handleSaveProfile()} disabled={isSavingProfile}>
                            {isSavingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Save Profile
                        </Button>
                    </CardFooter>
                </Card>
            )}

            {activeSection === 'workshop' && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>WorkFlow Settings</CardTitle>
                            <CardDescription>Customize your WorkFlow and display.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="workshop-title">Page Title</Label>
                                <div className="flex items-center gap-2">
                                    <Input 
                                        id="workshop-title" 
                                        value={workshopPageTitle}
                                        onChange={(e) => setWorkshopPageTitle(e.target.value)}
                                        placeholder="e.g., Production Floor"
                                    />
                                    <Button onClick={handleWorkshopTitleChange}>Save</Button>
                                </div>
                                <p className="text-sm text-muted-foreground">This title will appear in the sidebar and on the WorkFlow page.</p>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-start justify-between">
                            <div>
                                <CardTitle>WorkFlow Stages</CardTitle>
                                <CardDescription>Define the steps in your production process.</CardDescription>
                            </div>
                            <Button onClick={() => handleOpenWorkshopStageDialog(null)}>
                                <PlusCircle className="mr-2 h-4 w-4"/> Add Stage
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Stage Name</TableHead>
                                        <TableHead>Order</TableHead>
                                        <TableHead><span className="sr-only">Actions</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sortedWorkshopStages.map(stage => (
                                        <TableRow key={stage.id}>
                                            <TableCell className="font-medium">{stage.name}</TableCell>
                                            <TableCell>{stage.order}</TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                        <DropdownMenuItem onClick={() => handleOpenWorkshopStageDialog(stage)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onClick={() => handleDeleteWorkshopStage(stage.id)}>
                                                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            )}
            
            {activeSection === 'taxes_currency' && (
                 <div className="space-y-6">
                    <Card>
                        <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4">
                            <div>
                                <CardTitle className="flex items-center gap-2">
                                  <DollarSign className="h-5 w-5 text-primary" />
                                  Multi-Currency & Exchange Rates
                                </CardTitle>
                                <CardDescription>
                                    Configure your organization's base currency and real-time exchange rates for multi-currency transactions, quotations, and invoicing.
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <Button 
                                  size="sm" 
                                  variant="outline" 
                                  onClick={() => handleFetchLiveRates(currency)}
                                  disabled={isSyncingLiveRates}
                                  title="Fetch live market rates for your base currency from open.er-api.com (Free & Real-Time)"
                                >
                                  {isSyncingLiveRates ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
                                  ) : (
                                    <RefreshCw className="mr-2 h-4 w-4 text-primary" />
                                  )}
                                  {isSyncingLiveRates ? "Fetching Rates..." : "Sync Real-Time Rates"}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => setIsAddCurrencyDialogOpen(true)}>
                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Foreign Currency
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="p-4 rounded-lg border bg-muted/30">
                                  <Label htmlFor="base-currency" className="text-sm font-semibold text-foreground">Organization Base Currency</Label>
                                  <p className="text-xs text-muted-foreground mb-3">
                                      When you change base currency, live market exchange rates will automatically be fetched in real time.
                                  </p>
                                  <Select 
                                    value={currency} 
                                    onValueChange={async (value) => { 
                                      setCurrency(value); 
                                      toast({ title: "Base Currency Updated", description: `Base currency switched to ${value}. Fetching live market rates...` });
                                      await handleFetchLiveRates(value);
                                    }}
                                  >
                                      <SelectTrigger id="base-currency" className="bg-background">
                                          <SelectValue placeholder="Select base currency" />
                                      </SelectTrigger>
                                      <SelectContent>
                                          {currencies.map(c => (
                                              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                          ))}
                                      </SelectContent>
                                  </Select>
                              </div>

                              <div className="p-4 rounded-lg border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex flex-col justify-center space-y-1.5">
                                <div className="font-semibold flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                                  <span>🔒 Historical Snapshot Protection</span>
                                  {lastRatesSyncTime && (
                                    <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                      Synced: {lastRatesSyncTime}
                                    </Badge>
                                  )}
                                </div>
                                <p className="leading-relaxed">
                                  Every quotation, invoice, job order, and requisition permanently locks today's exchange rate at the moment of creation. Tomorrow's rate changes will never alter past transactions or sent quotations.
                                </p>
                              </div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div>
                                      <h4 className="text-sm font-semibold text-foreground">Configured Exchange Rates & Equivalents</h4>
                                      <p className="text-xs text-muted-foreground">
                                          Specify how much 1 unit of each foreign currency is worth in your base currency (<strong>{currency}</strong>).
                                          You can edit any rate manually or refresh via the live rate sync.
                                      </p>
                                    </div>
                                    {lastRatesSyncTime && (
                                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Live Market Rates active (open.er-api.com)
                                      </span>
                                    )}
                                </div>
                                <div className="rounded-md border overflow-hidden">
                                  <Table>
                                    <TableHeader className="bg-muted/50">
                                      <TableRow>
                                        <TableHead>Foreign Currency</TableHead>
                                        <TableHead>Code & Symbol</TableHead>
                                        <TableHead>Exchange Rate / Equivalent (1 Foreign Unit = ? {currency})</TableHead>
                                        <TableHead>Conversion Example</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {Object.entries(configuredRates).map(([code, rate]) => {
                                        const currInfo = SUPPORTED_CURRENCIES.find(c => c.code === code);
                                        const isBase = code === currency;
                                        return (
                                          <TableRow key={code} className={isBase ? "bg-primary/5 font-medium" : ""}>
                                            <TableCell>
                                              <div className="flex items-center gap-2">
                                                <Badge variant={isBase ? "default" : "secondary"}>{code}</Badge>
                                                <span>{currInfo?.name || code}</span>
                                                {isBase && <Badge variant="outline" className="text-[10px] text-primary border-primary">Base</Badge>}
                                              </div>
                                            </TableCell>
                                            <TableCell className="font-mono text-sm">
                                              {currInfo?.symbol || code} ({code})
                                            </TableCell>
                                            <TableCell>
                                              {isBase ? (
                                                <span className="text-sm text-muted-foreground">1.00 (Base Currency)</span>
                                              ) : (
                                                <div className="flex items-center gap-2 max-w-[220px]">
                                                  <span className="text-xs text-muted-foreground whitespace-nowrap">1 {code} =</span>
                                                  <Input 
                                                    type="number" 
                                                    step="any"
                                                    min="0.0001"
                                                    defaultValue={rate}
                                                    onBlur={(e) => {
                                                      const val = parseFloat(e.target.value);
                                                      if (!isNaN(val) && val > 0 && val !== rate) {
                                                        handleUpdateRate(code, val);
                                                      }
                                                    }}
                                                    className="h-8 text-sm"
                                                  />
                                                  <span className="text-xs font-semibold">{currency}</span>
                                                </div>
                                              )}
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                              {isBase ? `100 ${currency} = 100 ${currency}` : `100 ${code} ≈ ${(100 * (Number(rate) || 1)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`}
                                            </TableCell>
                                            <TableCell className="text-right">
                                              {!isBase && (
                                                <Button 
                                                  variant="ghost" 
                                                  size="icon" 
                                                  className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                  onClick={() => handleRemoveCurrencyRate(code)}
                                                  title={`Remove ${code}`}
                                                >
                                                  <Trash2 className="h-4 w-4" />
                                                </Button>
                                              )}
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                    </TableBody>
                                  </Table>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-start justify-between">
                            <div>
                                <CardTitle>Taxes</CardTitle>
                                <CardDescription>Manage taxes like VAT, WHT, etc. These can be applied to invoices.</CardDescription>
                            </div>
                            <Button size="sm" onClick={() => handleOpenTaxDialog(null)}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Tax
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Tax Name</TableHead>
                                        <TableHead>Rate (%)</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Default</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {taxes.map((tax) => (
                                        <TableRow key={tax.id}>
                                            <TableCell className="font-medium">{tax.name}</TableCell>
                                            <TableCell>{tax.rate}%</TableCell>
                                            <TableCell><Badge variant="outline">{tax.type}</Badge></TableCell>
                                            <TableCell>{tax.is_default ? <Badge>Default</Badge> : '-'}</TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => handleOpenTaxDialog(tax)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                        <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteTax(tax.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {taxes.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} className="text-center py-4 text-muted-foreground">No taxes defined.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                 </div>
            )}

            {activeSection === 'payment_types' && (
                <Card>
                    <CardHeader className="flex flex-row items-start justify-between">
                        <div>
                        <CardTitle>Payment Types</CardTitle>
                        <CardDescription>Manage the payment methods available for transactions.</CardDescription>
                        </div>
                        <Button onClick={() => handleOpenPaymentTypeDialog(null)}>
                        <PlusCircle className="mr-2 h-4" /> Add Payment Type
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <Table>
                        <TableHeader>
                            <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paymentTypes.map(pt => (
                            <TableRow key={pt.id}>
                                <TableCell className="font-medium">{pt.name}</TableCell>
                                <TableCell><Badge variant="outline">{pt.type}</Badge></TableCell>
                                <TableCell className="text-right">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                    <DropdownMenuItem onClick={() => handleOpenPaymentTypeDialog(pt)}>
                                        <Edit className="mr-2 h-4 w-4" /> Edit
                                    </DropdownMenuItem>
                                    <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onClick={() => handleDeletePaymentType(pt.id)}>
                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                    </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                </TableCell>
                            </TableRow>
                            ))}
                        </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            )}

            {activeSection === 'api_integrations' && (
              <ApiIntegrationsCard businessId={businessProfile?.id || loggedInUser?.businessId || ""} />
            )}

            {activeSection === 'subscription' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Subscription Management</CardTitle>
                        <CardDescription>Request a new subscription or modify your existing one.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <Alert className="border-blue-500/50 bg-blue-500/5 text-blue-700 dark:text-blue-300">
                            <Banknote className="h-5 w-5 text-blue-500" />
                            <AlertTitle className="text-blue-600 dark:text-blue-400">Payment Information</AlertTitle>
                            <AlertDescription className="text-blue-700/90 dark:text-blue-300/90">
                                <p><span className="font-semibold">Bank:</span> {platformSettings?.bankName || 'Not available'}</p>
                                <p><span className="font-semibold">Account Name:</span> {platformSettings?.accountName || 'Not available'}</p>
                                <p><span className="font-semibold">Account Number:</span> {platformSettings?.accountNumber || 'Not available'}</p>
                            </AlertDescription>
                        </Alert>
                        <Card>
                            <CardContent className="pt-6">
                                <Label>Subscription Duration: {subscriptionDuration} Month(s)</Label>
                                <Slider
                                    value={[subscriptionDuration]}
                                    onValueChange={(value) => setSubscriptionDuration(value[0])}
                                    min={1}
                                    max={12}
                                    step={1}
                                    className="mt-2"
                                />
                            </CardContent>
                        </Card>
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Select Features</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {allFeatures.map(feature => (
                                    <Card key={feature.id} className="flex flex-row items-center p-4 gap-4 border-green-200 bg-green-50/30">
                                        <Switch
                                            id={`feature-${feature.id}`}
                                            checked={!!selectedFeatures[feature.id]}
                                            onCheckedChange={() => handleFeatureToggle(feature.id)}
                                        />
                                        <div className="space-y-0.5 flex-1">
                                            <Label htmlFor={`feature-${feature.id}`} className="text-base font-semibold">{feature.label}</Label>
                                            <p className="text-sm text-muted-foreground">{feature.description}</p>
                                            <p className="text-sm font-medium">{new Intl.NumberFormat('en-US', { style: 'currency', currency: currency }).format((featurePrices[feature.id] || 0) * conversionRate)}/month</p>
                                        </div>
                                    </Card>
                                ))}
                            </div>
                        </div>

                        <Card>
                            <CardContent className="pt-6 space-y-4">
                                <div className="text-center">
                                    <p className="text-muted-foreground">Total Cost</p>
                                    <p className="text-3xl font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: currency }).format(totalCost)}</p>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="proof">Upload Proof of Payment</Label>
                                    <Input
                                        id="proof"
                                        type="file"
                                        multiple
                                        onChange={async (e) => {
                                            const combined = await combineUploadedFiles(e.target.files, 'payment_proof');
                                            setProofOfPayment(combined);
                                        }}
                                    />
                                    {proofOfPayment && (
                                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-1">
                                            <span className="truncate font-medium text-foreground">{proofOfPayment.name}</span>
                                            <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px] shrink-0" onClick={() => openLocalFileInNewTab(proofOfPayment)}>
                                                Preview
                                            </Button>
                                        </div>
                                    )}
                                    <p className="text-xs text-muted-foreground">Please make a payment for the total amount and upload the proof of payment above.</p>
                                </div>
                                <Button onClick={handleSubmitSubscriptionRequest} disabled={!proofOfPayment || isSubmitting} className="w-full bg-green-600 hover:bg-green-700">
                                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                                    Submit Subscription Request
                                </Button>
                            </CardContent>
                        </Card>
                    </CardContent>
                </Card>
            )}
        </main>
      </div>

      {/* Dialogs */}
      <Dialog open={isTaxDialogOpen} onOpenChange={setIsTaxDialogOpen}>
        <DialogContent>
            <form onSubmit={handleTaxFormSubmit}>
                <DialogHeader>
                    <DialogTitle>{editingTax?.id ? 'Edit Tax' : 'Add Tax'}</DialogTitle>
                </DialogHeader>
                <div className="py-4 grid gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Tax Name</Label>
                        <Input id="name" name="name" defaultValue={editingTax?.name} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="rate">Rate (%)</Label>
                        <Input id="rate" name="rate" type="number" step="0.01" defaultValue={editingTax?.rate} required />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="type">Tax Type</Label>
                        <Select name="type" required defaultValue={editingTax?.type}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Added">Added to price</SelectItem>
                                <SelectItem value="Included">Included in price</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex items-center space-x-2">
                        <Switch id="is_default" name="is_default" defaultChecked={editingTax?.is_default} />
                        <Label htmlFor="is_default">Set as default tax</Label>
                    </div>
                </div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isPaymentTypeDialogOpen} onOpenChange={setIsPaymentTypeDialogOpen}>
        <DialogContent>
          <form onSubmit={handlePaymentTypeFormSubmit}>
            <DialogHeader>
              <DialogTitle>{editingPaymentType?.id ? 'Edit Payment Type' : 'Add Payment Type'}</DialogTitle>
            </DialogHeader>
            <div className="py-4 grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" defaultValue={editingPaymentType?.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Type</Label>
                <Select name="type" required defaultValue={editingPaymentType?.type}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="Credit">Credit</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter><Button type="submit">Save</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isWorkshopStageDialogOpen} onOpenChange={setIsWorkshopStageDialogOpen}>
        <DialogContent>
            <form onSubmit={handleWorkshopStageFormSubmit}>
                <DialogHeader>
                    <DialogTitle>{editingWorkshopStage?.id ? 'Edit Stage' : 'Add Stage'}</DialogTitle>
                </DialogHeader>
                <div className="py-4 grid gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Stage Name</Label>
                        <Input id="name" name="name" defaultValue={editingWorkshopStage?.name} required />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="order">Order</Label>
                        <Input id="order" name="order" type="number" defaultValue={editingWorkshopStage?.order} required />
                    </div>
                </div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isCertificateStatusDialogOpen} onOpenChange={setIsCertificateStatusDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{editingCertificateStatus?.id ? 'Edit Status Option' : 'Add New Status Option'}</DialogTitle>
            </DialogHeader>
            <div className="py-4 space-y-2">
                <Label htmlFor="status-name">Option Name</Label>
                <Input 
                    id="status-name" 
                    value={editingCertificateStatus?.name || ''} 
                    onChange={(e) => setEditingCertificateStatus(prev => ({...prev, name: e.target.value}))}
                    placeholder="e.g., AS, NS, REPAIR"
                />
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsCertificateStatusDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveCertificateStatus}>Save</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddCurrencyDialogOpen} onOpenChange={setIsAddCurrencyDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Foreign Currency Rate</DialogTitle>
            <DialogDescription>
              Select a currency and set its conversion rate relative to your base currency ({currency}).
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currency-select">Currency</Label>
              <Select value={newCurrencyCode} onValueChange={(val) => {
                setNewCurrencyCode(val);
                if (!newCurrencyRate) {
                  setNewCurrencyRate(String(DEFAULT_EXCHANGE_RATES[val] || 1));
                }
              }}>
                <SelectTrigger id="currency-select">
                  <SelectValue placeholder="Select currency to add" />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_CURRENCIES.filter(c => c.code !== currency && !configuredRates[c.code]).map(c => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) - {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {newCurrencyCode && (
              <div className="space-y-2">
                <Label htmlFor="currency-rate">
                  Exchange Rate (1 {newCurrencyCode} in {currency})
                </Label>
                <Input 
                  id="currency-rate"
                  type="number"
                  step="any"
                  min="0.0001"
                  placeholder={`e.g. ${DEFAULT_EXCHANGE_RATES[newCurrencyCode] || 1}`}
                  value={newCurrencyRate}
                  onChange={(e) => setNewCurrencyRate(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Estimate: 1 {newCurrencyCode} = {(Number(newCurrencyRate) || DEFAULT_EXCHANGE_RATES[newCurrencyCode] || 1).toLocaleString()} {currency}
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddCurrencyDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAddCurrencyRate} disabled={!newCurrencyCode || !newCurrencyRate}>Save Currency</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
