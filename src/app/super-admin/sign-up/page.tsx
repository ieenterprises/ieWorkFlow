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
import { doc, setDoc, getDocs, collection, query, where, limit } from "firebase/firestore";
import { Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import { AnyPermission, pageAccessPermissions, fileManagementPermissions, teamManagementPermissions, settingsPermissions } from "@/lib/permissions";

export default function SuperAdminSignUpPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [superAdminExists, setSuperAdminExists] = useState(false);

  useEffect(() => {
    const checkSuperAdmin = async () => {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("isSuperAdmin", "==", true), limit(1));
      const querySnapshot = await getDocs(q);
      setSuperAdminExists(!querySnapshot.empty);
      setIsLoading(false);
    };
    checkSuperAdmin();
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (superAdminExists) return;

    setIsLoading(true);

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        const allPermissions: AnyPermission[] = [
          ...Object.keys(pageAccessPermissions) as AnyPermission[],
          ...Object.keys(fileManagementPermissions) as AnyPermission[],
          ...Object.keys(teamManagementPermissions) as AnyPermission[],
          ...Object.keys(settingsPermissions) as AnyPermission[],
        ];

        const newUserProfile = {
          name: "Super Admin",
          email: email,
          password: password, // For re-auth purposes if needed by an action
          department: 'Owner',
          avatar_url: `https://placehold.co/100x100.png?text=SA`,
          permissions: allPermissions,
          created_at: new Date().toISOString(),
          isSuperAdmin: true,
          businessId: "SUPER_ADMIN_BUSINESS", // A special identifier
        };

        await setDoc(doc(db, "users", user.uid), newUserProfile);
        
        toast({
            title: "Super Admin Account Created",
            description: "You can now sign in to the management dashboard.",
        });

        router.push("/super-admin/sign-in");

    } catch (error: any) {
         toast({
            title: "Sign Up Failed",
            description: error.message,
            variant: "destructive",
        });
    } finally {
        setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
        <Card className="flex items-center justify-center p-8">
            <Loader2 className="mr-2 h-8 w-8 animate-spin" />
            <p>Checking system status...</p>
        </Card>
    );
  }

  if (superAdminExists) {
    return (
        <Card>
            <CardHeader className="items-center text-center">
                 <ShieldAlert className="h-12 w-12 text-destructive" />
                <CardTitle className="text-2xl">Registration Closed</CardTitle>
                <CardDescription>
                   A Super Admin account already exists. Only one is permitted.
                </CardDescription>
            </CardHeader>
            <CardFooter>
                 <Button className="w-full" asChild>
                    <Link href="/super-admin/sign-in">Go to Sign In</Link>
                </Button>
            </CardFooter>
        </Card>
    );
  }

  return (
      <Card className="w-full max-w-sm">
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle className="text-2xl">Create Super Admin</CardTitle>
            <CardDescription>
              Create the single administrative account for the platform.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="super@admin.com" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
               <div className="relative">
                <Input id="password" name="password" type={passwordVisible ? "text" : "password"} required />
                <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-2 -translate-y-1/2 h-7 w-7" onClick={() => setPasswordVisible(!passwordVisible)}>
                  {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button className="w-full" type="submit" disabled={isLoading} style={{ backgroundColor: '#28a745', borderColor: '#28a745' }}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Super Admin Account
            </Button>
            <div className="text-center text-sm">
                Already have an account?{" "}
                <Link href="/super-admin/sign-in" className="underline">
                    Sign in
                </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
  );
}
