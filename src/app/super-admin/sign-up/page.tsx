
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
import { doc, setDoc } from "firebase/firestore";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AnyPermission, pageAccessPermissions, fileManagementPermissions, teamManagementPermissions, settingsPermissions } from "@/lib/permissions";

export default function SuperAdminSignUpPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
      <Card className="w-full max-w-sm">
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle className="text-2xl">Create Super Admin</CardTitle>
            <CardDescription>
              Create an administrative account for the platform.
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
