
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
import { doc, setDoc, collection, getDocs, query, where, limit } from "firebase/firestore";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";

export default function SuperAdminSignUpPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [adminExists, setAdminExists] = useState(true);

  useEffect(() => {
    const checkAdminExists = async () => {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("isSuperAdmin", "==", true), limit(1));
      const querySnapshot = await getDocs(q);
      setAdminExists(!querySnapshot.empty);
      setIsLoading(false);
    };
    checkAdminExists();
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    const formData = new FormData(event.currentTarget);
    const email = formData.get("email") as string;
    const name = formData.get("name") as string;
    const password = formData.get("password") as string;

    try {
      // 1. Create user in Firebase Auth
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // 2. Create user profile in Firestore
      const userDocRef = doc(db, "users", user.uid);
      await setDoc(userDocRef, {
        name,
        email,
        password, // Storing for potential re-auth needs
        department: 'Owner',
        permissions: [], // Super admin doesn't rely on role permissions
        isSuperAdmin: true,
        businessId: 'super-admin-business', // Assign a special businessId
        created_at: new Date().toISOString(),
      });
      
      toast({
          title: "Super Admin Account Created",
          description: "Please sign in to access the dashboard.",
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
        <div className="flex h-screen w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <CardTitle className="text-2xl">Create Super Admin</CardTitle>
          <CardDescription>
            Create the primary administrator account for the platform. This can only be done once.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {adminExists ? (
            <p className="text-center text-destructive">A Super Admin account already exists. Registration is disabled.</p>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" name="name" placeholder="Platform Owner" required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" placeholder="admin@platform.com" required />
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
            </>
          )}
        </CardContent>
        <CardFooter className="flex-col gap-4">
          <Button className="w-full" type="submit" disabled={adminExists || isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create Account
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/super-admin/sign-in" className="underline text-primary">
              Sign In
            </Link>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
