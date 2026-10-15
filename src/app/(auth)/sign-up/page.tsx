
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { auth, db } from "@/lib/firebase";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, writeBatch, collection, getDoc } from "firebase/firestore";
import { seedDatabaseWithMockData } from "@/lib/mock-data";
import { ArrowLeft, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import type { AnyPermission } from "@/lib/permissions";
import { teamManagementPermissions, pageAccessPermissions, fileManagementPermissions, settingsPermissions, inventoryPermissions } from "@/lib/permissions";

export default function SignUpPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email") as string;
    const ownerName = formData.get("owner_name") as string;
    const password = formData.get("password") as string;
    const businessName = formData.get("business_name") as string;

    try {
        // 1. Create user in Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        const batch = writeBatch(db);

        // 2. Create a new business document
        const businessDocRef = doc(collection(db, "businesses"));
        const now = new Date();
        
        // Fetch trial period from global settings
        const settingsDocRef = doc(db, 'global_settings', 'platform');
        const settingsSnap = await getDoc(settingsDocRef);
        const trialPeriodDays = settingsSnap.exists() ? settingsSnap.data().trialPeriod || 0 : 0;
        
        const subscriptionEndDate = new Date(now);
        if (trialPeriodDays > 0) {
            subscriptionEndDate.setDate(subscriptionEndDate.getDate() + trialPeriodDays);
        }

        const businessData = { 
            name: businessName, 
            owner_id: user.uid, 
            created_at: now.toISOString(),
            subscriptionEndDate: subscriptionEndDate.toISOString(),
        };
        batch.set(businessDocRef, businessData);
        const businessId = businessDocRef.id;

        // 3. Seed initial data for this new business
        seedDatabaseWithMockData(batch, businessId, user.uid);
        
        const ownerRolePermissions: AnyPermission[] = [
            ...Object.keys(pageAccessPermissions),
            ...Object.keys(fileManagementPermissions),
            ...Object.keys(teamManagementPermissions),
            ...Object.keys(settingsPermissions),
            ...Object.keys(inventoryPermissions),
        ];

        const newUserProfile = {
          name: ownerName,
          email: email,
          password: password, // For re-auth purposes if needed by an action
          department: 'Owner',
          avatar_url: `https://placehold.co/100x100.png?text=${ownerName.charAt(0)}`,
          permissions: ownerRolePermissions,
          created_at: new Date().toISOString(),
          businessId: businessId,
          isSuperAdmin: false, 
        };

        const userDocRef = doc(db, "users", user.uid);
        batch.set(userDocRef, newUserProfile);
        
        await batch.commit();
        
        toast({
            title: "Account Created!",
            description: "Your business has been registered successfully. Please sign in.",
        });

        router.push("/sign-in");

    } catch (error: any) {
          console.error("Application error:", error);
         toast({
            title: "Sign Up Failed",
            description: error.message,
            variant: "destructive",
        });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative">
      <div className="absolute -top-16 left-0 flex gap-2">
            <Button variant="outline" size="sm" asChild>
                <Link href="/">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Home
                </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
            </Button>
        </div>
      <Card className="w-full max-w-sm">
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle className="text-2xl">Register Your Business</CardTitle>
            <CardDescription>
              Create your owner account to get started with the system.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="business-name">Business Name</Label>
              <Input id="business-name" name="business_name" placeholder="Acme Inc." required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="owner-name">Owner's Name</Label>
              <Input id="owner-name" name="owner_name" placeholder="John Doe" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="m@example.com" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
               <div className="relative">
                <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 left-2 -translate-y-1/2 h-7 w-7" onClick={() => setPasswordVisible(!passwordVisible)}>
                  {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Input id="password" name="password" type={passwordVisible ? "text" : "password"} required className="pl-10" />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button className="w-full" type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sign Up
            </Button>
            <div className="text-center text-sm">
                Already have an account?{" "}
                <Link href="/sign-in" className="underline">
                    Sign in
                </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
