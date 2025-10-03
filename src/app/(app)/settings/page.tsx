

"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Users, Percent, Store, PlusCircle, MoreHorizontal, Edit, Trash2, CreditCard, KeyRound, RefreshCw, Loader2, DollarSign, Wrench, Building, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useSettings, type BranchType, type PaymentType, type Tax, type AccessCode, User, type WorkshopStage } from "@/hooks/use-settings";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";


const settingsNav = [
  { id: "profile", label: "Business Profile", icon: Building },
  { id: "branches", label: "Branches", icon: Store },
  { id: "workshop", label: "Workshop", icon: Wrench },
  { id: "taxes_currency", label: "Taxes & Currency", icon: DollarSign },
  { id: "payment_types", label: "Payment Types", icon: CreditCard },
  { id: "security", label: "Security", icon: KeyRound },
];

const currencies = [
    { value: '$', label: 'USD ($) - United States Dollar' },
    { value: '€', label: 'EUR (€) - Euro' },
    { value: '£', label: 'GBP (£) - British Pound Sterling' },
    { value: '¥', label: 'JPY (¥) - Japanese Yen' },
    { value: 'A$', label: 'AUD (A$) - Australian Dollar' },
    { value: 'C$', label: 'CAD (C$) - Canadian Dollar' },
    { value: 'Fr', label: 'CHF (Fr) - Swiss Franc' },
    { value: '元', label: 'CNY (元) - Chinese Yuan' },
    { value: 'kr', label: 'SEK (kr) - Swedish Krona' },
    { value: 'NZ$', label: 'NZD (NZ$) - New Zealand Dollar' },
    { value: '₦', label: 'NGN (₦) - Nigerian Naira' },
];

const EMPTY_BRANCH: Partial<BranchType> = { name: '', address: '' };
const EMPTY_TAX: Partial<Tax> = { name: '', rate: 0, type: 'Added', is_default: false };
const EMPTY_PAYMENT_TYPE: Partial<PaymentType> = { name: '', type: 'Other' };
const EMPTY_WORKSHOP_STAGE: Partial<WorkshopStage> = { name: '', order: 1 };

export default function SettingsPage() {
  const { 
    businessProfile,
    updateBusinessProfile,
    loggedInUser,
    branches,
    workshopStages,
    workshopSettings,
    setWorkshopSettings,
    taxes,
    currency,
    paymentTypes,
    users,
    generateAccessCode,
    addBranch,
    updateBranch,
    deleteBranch,
    addWorkshopStage,
    updateWorkshopStage,
    deleteWorkshopStage,
    addTax,
    updateTax,
    deleteTax,
    setCurrency,
    addPaymentType,
    updatePaymentType,
    deletePaymentType,
  } = useSettings();
  
  const [activeSection, setActiveSection] = useState("profile");
  
  const { toast } = useToast();

  const [isBranchDialogOpen, setIsBranchDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Partial<BranchType> | null>(null);
  
  const [isTaxDialogOpen, setIsTaxDialogOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<Partial<Tax> | null>(null);

  const [isPaymentTypeDialogOpen, setIsPaymentTypeDialogOpen] = useState(false);
  const [editingPaymentType, setEditingPaymentType] = useState<Partial<PaymentType> | null>(null);
  
  const [isWorkshopStageDialogOpen, setIsWorkshopStageDialogOpen] = useState(false);
  const [editingWorkshopStage, setEditingWorkshopStage] = useState<Partial<WorkshopStage> | null>(null);

  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<AccessCode | null>(null);

  const [workshopPageTitle, setWorkshopPageTitle] = useState(workshopSettings?.pageTitle || 'Workshop');
  
  const [editingBusinessName, setEditingBusinessName] = useState('');
  const [editingBusinessAddress, setEditingBusinessAddress] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    setWorkshopPageTitle(workshopSettings?.pageTitle || 'Workshop');
  }, [workshopSettings]);
  
  useEffect(() => {
    if (businessProfile) {
      setEditingBusinessName(businessProfile.name || '');
      setEditingBusinessAddress(businessProfile.address || '');
    }
  }, [businessProfile]);


  const handleWorkshopTitleChange = () => {
    setWorkshopSettings({ ...workshopSettings, pageTitle: workshopPageTitle });
    toast({ title: 'Workshop title updated' });
  };
  
  const handleSaveProfile = async () => {
    if (!loggedInUser?.businessId || !businessProfile) return;
    
    setIsSavingProfile(true);
    let logoUrl = businessProfile.logoUrl;

    try {
      if (logoFile) {
        setUploadProgress(0);
        const filePath = `business_logos/${loggedInUser.businessId}/${logoFile.name}`;
        await uploadFile(loggedInUser.businessId, `business_logos/${loggedInUser.businessId}`, logoFile, setUploadProgress);
        logoUrl = await getPublicUrl(loggedInUser.businessId, filePath);
      }

      const profileData = {
        name: editingBusinessName,
        address: editingBusinessAddress,
        logoUrl: logoUrl
      };

      await updateBusinessProfile(profileData);
      toast({ title: "Business Profile Updated" });
      setLogoFile(null);

    } catch (error: any) {
      toast({ title: "Error saving profile", description: error.message, variant: "destructive" });
    } finally {
      setIsSavingProfile(false);
    }
  };


  // Branch Handlers
  const handleOpenBranchDialog = (branch: Partial<BranchType> | null) => {
      setEditingBranch(branch ? { ...branch } : EMPTY_BRANCH);
      setIsBranchDialogOpen(true);
  }

  const handleDeleteBranch = (branchId: string) => {
      deleteBranch(branchId);
      toast({ title: "Branch Deleted" });
  }

  const handleBranchFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const branchData = {
          name: formData.get('name') as string,
          address: formData.get('address') as string,
      };

      if (editingBranch?.id) {
          updateBranch(editingBranch.id, branchData);
          toast({ title: "Branch Updated" });
      } else {
          addBranch(branchData);
          toast({ title: "Branch Added" });
      }
      setIsBranchDialogOpen(false);
  }
  
  // Workshop Stage Handlers
  const handleOpenWorkshopStageDialog = (stage: Partial<WorkshopStage> | null) => {
    const nextOrder = workshopStages.length > 0 ? Math.max(...workshopStages.map(s => s.order)) + 1 : 1;
    setEditingWorkshopStage(stage ? { ...stage } : { ...EMPTY_WORKSHOP_STAGE, order: nextOrder });
    setIsWorkshopStageDialogOpen(true);
  };

  const handleDeleteWorkshopStage = async (stageId: string) => {
    const success = await deleteWorkshopStage(stageId);
    if (success) {
      toast({ title: "Workshop Stage Deleted" });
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
      toast({ title: "Workshop Stage Updated" });
    } else {
      addWorkshopStage(stageData);
      toast({ title: "Workshop Stage Added" });
    }
    setIsWorkshopStageDialogOpen(false);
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
                    activeSection === item.id && "bg-accent text-accent-foreground"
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
                            <Label htmlFor="business-address">Business Address</Label>
                            <Textarea id="business-address" value={editingBusinessAddress} onChange={(e) => setEditingBusinessAddress(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="business-logo">Business Logo</Label>
                          <div className="flex items-center gap-4">
                            {businessProfile?.logoUrl && <Image src={businessProfile.logoUrl} alt="Current logo" width={64} height={64} className="rounded-md object-contain border p-1" />}
                            <Input id="business-logo" type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} className="max-w-xs" />
                          </div>
                           {isSavingProfile && logoFile && <Progress value={uploadProgress} className="mt-2" />}
                        </div>
                    </CardContent>
                    <CardHeader>
                        <Button onClick={handleSaveProfile} disabled={isSavingProfile}>
                            {isSavingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Save Profile
                        </Button>
                    </CardHeader>
                </Card>
            )}

            {activeSection === 'branches' && (
                <Card>
                    <CardHeader className="flex flex-row items-start justify-between">
                        <div>
                            <CardTitle>Branches</CardTitle>
                            <CardDescription>Manage your physical branch locations.</CardDescription>
                        </div>
                        <Button onClick={() => handleOpenBranchDialog(null)}>
                            <PlusCircle className="mr-2 h-4 w-4"/> Add Branch
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Branch Name</TableHead>
                                    <TableHead>Address</TableHead>
                                    <TableHead><span className="sr-only">Actions</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {branches.map(branch => (
                                    <TableRow key={branch.id}>
                                        <TableCell className="font-medium">{branch.name}</TableCell>
                                        <TableCell>{branch.address}</TableCell>
                                        <TableCell className="text-right">
                                             <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                <Button aria-haspopup="true" size="icon" variant="ghost">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                    <DropdownMenuItem onClick={() => handleOpenBranchDialog(branch)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Edit
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onClick={() => handleDeleteBranch(branch.id)}>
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

            {activeSection === 'workshop' && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Workshop Settings</CardTitle>
                            <CardDescription>Customize your workshop workflow and display.</CardDescription>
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
                                <p className="text-sm text-muted-foreground">This title will appear in the sidebar and on the workshop page.</p>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-start justify-between">
                            <div>
                                <CardTitle>Workflow Stages</CardTitle>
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
                        <CardHeader className="flex flex-row items-start justify-between">
                            <div>
                                <CardTitle>Taxes</CardTitle>
                                <CardDescription>Manage taxes applied to sales or transactions.</CardDescription>
                            </div>
                            <Button onClick={() => handleOpenTaxDialog(null)}>
                                <PlusCircle className="mr-2 h-4 w-4"/> Add Tax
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
                                        <TableHead><span className="sr-only">Actions</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {taxes.map(tax => (
                                        <TableRow key={tax.id}>
                                            <TableCell className="font-medium">{tax.name}</TableCell>
                                            <TableCell>{tax.rate.toFixed(2)}%</TableCell>
                                            <TableCell><Badge variant="outline">{tax.type}</Badge></TableCell>
                                            <TableCell>{tax.is_default ? 'Yes' : 'No'}</TableCell>
                                            <TableCell className="text-right">
                                                 <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                        <DropdownMenuItem onClick={() => handleOpenTaxDialog(tax)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive focus:bg-destructive/10" onClick={() => handleDeleteTax(tax.id)}>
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
                    <Card>
                        <CardHeader>
                            <CardTitle>Currency</CardTitle>
                            <CardDescription>Set the default currency for your system.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="max-w-xs space-y-2">
                                <Label htmlFor="currency">Currency</Label>
                                <Select value={currency} onValueChange={(value) => { setCurrency(value); toast({title: "Settings Saved"}); }}>
                                    <SelectTrigger id="currency">
                                        <SelectValue placeholder="Select a currency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {currencies.map(c => (
                                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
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
            
            {activeSection === 'security' && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Security</CardTitle>
                            <CardDescription>Manage security settings for your staff.</CardDescription>
                        </CardHeader>
                    </Card>
                </div>
            )}
        </main>
      </div>

      {/* Dialogs */}
      <Dialog open={isBranchDialogOpen} onOpenChange={setIsBranchDialogOpen}>
        <DialogContent>
            <form onSubmit={handleBranchFormSubmit}>
                <DialogHeader>
                    <DialogTitle>{editingBranch?.id ? 'Edit Branch' : 'Add Branch'}</DialogTitle>
                    <DialogDescription>Enter the details for the branch.</DialogDescription>
                </DialogHeader>
                <div className="py-4 grid gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Branch Name</Label>
                        <Input id="name" name="name" defaultValue={editingBranch?.name} required />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="address">Address</Label>
                        <Input id="address" name="address" defaultValue={editingBranch?.address} required />
                    </div>
                </div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>
      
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
                     <div className="spacey-2">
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
    </div>
  );
}
