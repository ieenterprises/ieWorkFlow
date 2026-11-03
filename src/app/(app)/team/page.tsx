"use client";

import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { type User, type Department as Role } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  MoreHorizontal,
  PlusCircle,
  Edit,
  Trash2,
  Folder,
  Download,
  Eye,
  EyeOff,
  Search,
  Settings,
  Users as UsersIcon,
  Building,
  DollarSign,
  TrendingUp,
  Contact,
  Warehouse,
  ShieldCheck,
  Check,
  X,
  Lock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Wrench,
  Loader2,
  Upload,
  FileSignature,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  ACTION_PERMISSION_CATEGORIES,
  ALL_ACTION_PERMISSIONS,
  FINANCIAL_ACTION_PERMISSIONS,
  INVENTORY_ACTION_PERMISSIONS,
  WORKSHOP_ACTION_PERMISSIONS,
  FILE_ACTION_PERMISSIONS,
  TEAM_ACTION_PERMISSIONS,
  SETTINGS_ACTION_PERMISSIONS,
  type ActionPermissionDef,
  type ActionPermissionCategory,
  type AnyPermission,
  APP_PAGE_DEFINITIONS,
  DEFAULT_ROLE_PAGES,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_BUSINESS_ROLES,
  getRolePageDefault,
  getRoleCanViewAmountsDefault,
  isPageAllowedForUser,
  hasActionPermission,
} from "@/lib/permissions";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSettings } from "@/hooks/use-settings";
import Papa from "papaparse";
import { db, auth } from "@/lib/firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, setDoc, updateDoc, deleteDoc, writeBatch, query, where, getDocs, addDoc } from "firebase/firestore";
import { updateUserPassword, updateUserEmail, deleteUserAuth } from './actions';

const EMPTY_USER: Partial<User> = {
  name: "",
  email: "",
  department: "Staff",
  portfolio: "",
  signatureUrl: "",
  password: "",
  avatar_url: "https://placehold.co/100x100.png",
  permissions: [],
  temp_access_given: false,
};

const EMPTY_ROLE: Partial<Role> = {
  name: "",
  permissions: [],
  allowedPages: [],
  canViewAmounts: false,
};

const allActionPermissionIds = ALL_ACTION_PERMISSIONS.map(p => p.id);

const systemRoles = ["Owner"];

export default function TeamPage() {
  const { users, departments: roles, getPermissionsForDepartment, loggedInUser, featureSettings } = useSettings();
  const [loading, setLoading] = useState(true);

  // User Dialog State
  const [isUserDialogOpen, setIsUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Partial<User> | null>(null);
  const [userFormState, setUserFormState] = useState({
    name: "",
    email: "",
    password: "",
    department: "Manager",
    portfolio: "",
    signatureUrl: "",
    temp_access_given: false,
  });

  // Role Dialog State
  const [isRoleDialogOpen, setIsRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Partial<Role> | null>(null);
  const [roleFormName, setRoleFormName] = useState("");
  const [selectedRoleCanViewAmounts, setSelectedRoleCanViewAmounts] = useState<boolean>(true);
  const [selectedRolePermissions, setSelectedRolePermissions] = useState<AnyPermission[]>([]);
  const [selectedRolePages, setSelectedRolePages] = useState<string[]>([]);
  const [permissionSearchTerm, setPermissionSearchTerm] = useState("");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (sectionId: string) => {
    setCollapsedSections(prev => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const [passwordVisible, setPasswordVisible] = useState(false);

  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [roleSearchTerm, setRoleSearchTerm] = useState("");

  const { toast } = useToast();

  const currentUserRole = useMemo(() => {
    return roles.find(r => r.name === loggedInUser?.department);
  }, [roles, loggedInUser]);

  const canManageUsers = useMemo(() => {
    return hasActionPermission(loggedInUser, "MANAGE_USERS", currentUserRole);
  }, [loggedInUser, currentUserRole]);

  const canViewRoles = useMemo(() => {
    return hasActionPermission(loggedInUser, "VIEW_DEPARTMENTS", currentUserRole);
  }, [loggedInUser, currentUserRole]);

  const canManageRoles = useMemo(() => {
    return hasActionPermission(loggedInUser, "MANAGE_DEPARTMENTS", currentUserRole);
  }, [loggedInUser, currentUserRole]);

  useEffect(() => {
    setLoading(false);
  }, []);

  const [isRestoringRoles, setIsRestoringRoles] = useState(false);

  // Auto-seed and repair default roles (Owner, Administrator, Accountant, Storekeeper, Workshop Manager, Staff)
  useEffect(() => {
    if (!loggedInUser?.businessId || roles.length === 0 || isRestoringRoles) return;

    // Check if Accountant, Administrator, Staff, or Manager require synchronization
    const accountantRole = roles.find(r => r.name.toLowerCase() === "accountant");
    const managerRole = roles.find(r => r.name.toLowerCase() === "manager");
    const staffRole = roles.find(r => r.name.toLowerCase() === "staff");

    const needsAutoRepair =
      (accountantRole && (accountantRole.allowedPages?.length ?? 0) < APP_PAGE_DEFINITIONS.length) ||
      (managerRole && (managerRole.allowedPages?.length ?? 0) > 14) ||
      (staffRole && ((staffRole.allowedPages?.length ?? 0) > 7 || staffRole.allowedPages?.includes("/stockmovement")));

    if (needsAutoRepair) {
      handleSyncDefaultRoles();
      return;
    }

    // Only auto-create missing roles on first-time business setup (when <= 1 role exists)
    if (roles.length <= 1) {
      DEFAULT_BUSINESS_ROLES.forEach(defaultRole => {
        const exists = roles.some(r => r.name.toLowerCase() === defaultRole.name.toLowerCase());
        if (!exists) {
          addDoc(collection(db, 'departments'), {
            name: defaultRole.name,
            permissions: defaultRole.permissions,
            allowedPages: defaultRole.allowedPages,
            canViewAmounts: defaultRole.canViewAmounts,
            businessId: loggedInUser.businessId,
            created_at: new Date().toISOString()
          }).catch(err => console.error(`Error auto-creating ${defaultRole.name} role:`, err));
        }
      });
    }
  }, [roles, loggedInUser?.businessId]);

  const handleSyncDefaultRoles = async () => {
    if (!loggedInUser?.businessId) return;
    if (!canManageRoles) {
      toast({ title: "Permission Denied", description: "You do not have permission to configure roles.", variant: "destructive" });
      return;
    }
    setIsRestoringRoles(true);
    try {
      const batch = writeBatch(db);
      let createdCount = 0;
      let updatedCount = 0;

      // 1. Synchronize all 6 standard business roles to canonical definitions
      for (const defaultRole of DEFAULT_BUSINESS_ROLES) {
        const existingRole = roles.find(r => r.name.toLowerCase() === defaultRole.name.toLowerCase());
        if (existingRole?.id) {
          batch.update(doc(db, 'departments', existingRole.id), {
            name: defaultRole.name,
            allowedPages: defaultRole.allowedPages,
            permissions: defaultRole.permissions,
            canViewAmounts: defaultRole.canViewAmounts,
          });
          updatedCount++;
        } else {
          const newDocRef = doc(collection(db, 'departments'));
          batch.set(newDocRef, {
            name: defaultRole.name,
            permissions: defaultRole.permissions,
            allowedPages: defaultRole.allowedPages,
            canViewAmounts: defaultRole.canViewAmounts,
            businessId: loggedInUser.businessId,
            created_at: new Date().toISOString(),
          });
          createdCount++;
        }
      }

      // 2. Resolve legacy/redundant "Manager" role if present
      const managerRole = roles.find(r => r.name.toLowerCase() === "manager");
      if (managerRole?.id) {
        // Reassign any users with "Manager" to "Workshop Manager"
        const usersToMigrate = users.filter(u => u.department === "Manager");
        for (const userToMigrate of usersToMigrate) {
          if (userToMigrate.id) {
            batch.update(doc(db, 'users', userToMigrate.id), {
              department: "Workshop Manager",
            });
          }
        }

        // Delete duplicate Manager document or convert it to Workshop Manager
        const hasWorkshopManager = roles.some(r => r.name.toLowerCase() === "workshop manager") || createdCount > 0;
        if (hasWorkshopManager) {
          batch.delete(doc(db, 'departments', managerRole.id));
        } else {
          batch.update(doc(db, 'departments', managerRole.id), {
            name: "Workshop Manager",
            allowedPages: DEFAULT_ROLE_PAGES["Workshop Manager"],
            permissions: DEFAULT_ROLE_PERMISSIONS["Workshop Manager"],
            canViewAmounts: false,
          });
        }
      }

      await batch.commit();
      toast({
        title: "Default Roles Synchronized",
        description: `Owner, Administrator, and Accountant are set with equal executive access (24 pages, all actions). Workshop Manager, Storekeeper, and Staff are set to their respective operational baselines.`,
      });
    } catch (err: any) {
      console.error("Error syncing roles:", err);
      toast({ title: "Sync Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsRestoringRoles(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!userSearchTerm) return users;
    const lowercasedTerm = userSearchTerm.toLowerCase();
    return users.filter(user => 
      user.name.toLowerCase().includes(lowercasedTerm) ||
      user.email.toLowerCase().includes(lowercasedTerm) ||
      (user.department && user.department.toLowerCase().includes(lowercasedTerm))
    );
  }, [users, userSearchTerm]);

  const filteredRoles = useMemo(() => {
    if (!roleSearchTerm) return roles;
    return roles.filter(role => role.name.toLowerCase().includes(roleSearchTerm.toLowerCase()));
  }, [roles, roleSearchTerm]);

  // -------------------------------------------------------------------------
  // USER HANDLERS (Role-Based)
  // -------------------------------------------------------------------------
  const optimizeSignatureFile = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const rawResult = e.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const maxW = 500;
          const maxH = 180;
          let width = img.width;
          let height = img.height;
          if (width > maxW || height > maxH) {
            const ratio = Math.min(maxW / width, maxH / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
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
          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => resolve(rawResult);
        img.src = rawResult;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSignatureFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: "Invalid File", description: "Please upload an image file (PNG, JPG, etc.).", variant: "destructive" });
      return;
    }
    try {
      const dataUrl = await optimizeSignatureFile(file);
      setUserFormState(prev => ({ ...prev, signatureUrl: dataUrl }));
      toast({ title: "Signature Loaded", description: "Digital signature ready to save." });
    } catch {
      toast({ title: "Error", description: "Failed to read signature image.", variant: "destructive" });
    }
  };

  const handleOpenUserDialog = (user: Partial<User> | null) => {
    if (!canManageUsers) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to manage team members.",
        variant: "destructive"
      });
      return;
    }
    const targetUser = user ? { ...user } : { ...EMPTY_USER };
    const initialRole = targetUser.department || (roles[0]?.name || "Manager");
    if (!user) {
      const defaultRole = roles.find(d => d.name === initialRole);
      targetUser.permissions = defaultRole?.permissions || [];
    }
    setEditingUser(targetUser);
    setUserFormState({
      name: targetUser.name || "",
      email: targetUser.email || "",
      password: targetUser.password || "",
      department: initialRole,
      portfolio: targetUser.portfolio || "",
      signatureUrl: targetUser.signatureUrl || "",
      temp_access_given: targetUser.temp_access_given || false,
    });
    setPasswordVisible(false);
    setIsUserDialogOpen(true);
  };

  const handleUserDialogClose = (open: boolean) => {
    if (!open) {
      setEditingUser(null);
    }
    setIsUserDialogOpen(open);
  };

  const handleSaveUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!loggedInUser?.businessId) return;
    if (!canManageUsers) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to manage team members.",
        variant: "destructive"
      });
      return;
    }

    const newPassword = userFormState.password.trim();
    const roleName = userFormState.department;
    const newEmail = userFormState.email.trim();
    const newName = userFormState.name.trim();
    const newPortfolio = (userFormState.portfolio || "").trim();

    if (!newName || !newEmail) {
      toast({ title: "Validation Error", description: "Name and email are required.", variant: "destructive" });
      return;
    }

    // Inherit permissions, allowed pages, and amount visibility strictly from Role
    const currentRoleObj = roles.find(r => r.name === roleName);
    const permissionsForRole = currentRoleObj?.permissions || getPermissionsForDepartment(roleName);
    const roleAllowedPages = (currentRoleObj?.allowedPages && currentRoleObj.allowedPages.length > 0)
      ? currentRoleObj.allowedPages
      : (DEFAULT_ROLE_PAGES[roleName] || DEFAULT_ROLE_PAGES["Staff"] || []);
    const roleCanViewAmounts = getRoleCanViewAmountsDefault(currentRoleObj, roleName);

    const userData: Partial<User> = {
      name: newName,
      email: newEmail,
      department: roleName,
      portfolio: newPortfolio || null,
      signatureUrl: userFormState.signatureUrl || null,
      permissions: permissionsForRole,
      allowedPages: roleAllowedPages,
      canViewAmounts: roleCanViewAmounts,
      avatar_url: editingUser?.avatar_url || EMPTY_USER.avatar_url!,
      businessId: loggedInUser.businessId,
      temp_access_given: userFormState.temp_access_given || false,
    };

    try {
      if (editingUser?.id) {
        const userId = editingUser.id;
        const firestoreData: any = { ...userData };

        if (newEmail !== editingUser.email) {
          const emailUpdateResult = await updateUserEmail(userId, newEmail);
          if (!emailUpdateResult.success) {
            throw new Error(emailUpdateResult.error);
          }
          toast({ title: "Email Updated", description: "The user's sign-in email has been changed." });
        }

        if (newPassword && newPassword !== editingUser.password) {
          const result = await updateUserPassword(userId, newPassword);
          if (!result.success) {
            throw new Error(result.error);
          }
          firestoreData.password = newPassword;
          toast({ title: "Password Updated", description: "The user's password has been successfully changed." });
        } else {
          firestoreData.password = editingUser.password;
        }

        await updateDoc(doc(db, 'users', userId), firestoreData);
        toast({
          title: "User Updated",
          description: `${userData.name} is now assigned to the '${roleName}' role.`
        });
      } else {
        if (!newPassword) {
          toast({ title: "Password Required", description: "A password is required for new users.", variant: "destructive" });
          return;
        }
        const userCredential = await createUserWithEmailAndPassword(auth, userData.email!, newPassword);
        const newAuthUser = userCredential.user;

        const userDocRef = doc(db, "users", newAuthUser.uid);
        await setDoc(userDocRef, {
          ...userData,
          password: newPassword,
          created_at: new Date().toISOString(),
        });

        if (loggedInUser && loggedInUser.email && loggedInUser.password) {
          try {
            await signInWithEmailAndPassword(auth, loggedInUser.email, loggedInUser.password);
          } catch (reauthError) {
            console.error("Application error:", reauthError);
            toast({
              title: "Session Warning",
              description: "Could not re-authenticate. You may need to sign in again.",
              variant: "destructive",
            });
          }
        }

        toast({ title: "User Created", description: `User ${userData.name} has been created and assigned to ${roleName}.` });
      }
      handleUserDialogClose(false);
    } catch (error: any) {
      console.error("Error saving user:", error);
      let errorMessage = "An unknown error occurred.";
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = "This email is already registered. Please use a different email.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      toast({ title: "Error saving user", description: errorMessage, variant: "destructive" });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!canManageUsers) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to manage team members.",
        variant: "destructive"
      });
      return;
    }
    try {
      const authDeleteResult = await deleteUserAuth(userId);
      if (!authDeleteResult.success) {
        throw new Error(authDeleteResult.error || "Failed to delete user's authentication record.");
      }
      await deleteDoc(doc(db, 'users', userId));
      toast({
        title: "User Deleted",
        description: "The user has been permanently removed from the system.",
        variant: "destructive"
      });
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error Deleting User", description: error.message, variant: "destructive" });
    }
  };

  // -------------------------------------------------------------------------
  // ROLE HANDLERS (Actions Permission + Amount Toggle on Role)
  // -------------------------------------------------------------------------
  const handleOpenRoleDialog = (role: Partial<Role> | null) => {
    if (!canManageRoles) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to configure roles and permissions.",
        variant: "destructive"
      });
      return;
    }
    const targetRole = role ? { ...role } : { ...EMPTY_ROLE };
    setEditingRole(targetRole);
    setRoleFormName(targetRole.name || "");

    const initialCanViewAmounts = getRoleCanViewAmountsDefault(targetRole, targetRole.name);
    setSelectedRoleCanViewAmounts(initialCanViewAmounts);

    const isTargetExecutive = targetRole.name === "Owner" || targetRole.name === "Administrator" || targetRole.name === "Accountant";

    const defaultPerms = isTargetExecutive
      ? ALL_ACTION_PERMISSIONS.map(p => p.id)
      : (targetRole.name && DEFAULT_ROLE_PERMISSIONS[targetRole.name]
          ? DEFAULT_ROLE_PERMISSIONS[targetRole.name]
          : (Array.isArray(targetRole.permissions) ? targetRole.permissions : (DEFAULT_ROLE_PERMISSIONS["Staff"] || [])));

    const initialPerms = isTargetExecutive
      ? ALL_ACTION_PERMISSIONS.map(p => p.id)
      : (Array.isArray(targetRole.permissions)
          ? [...targetRole.permissions]
          : [...defaultPerms]);

    const syncedPerms = (isTargetExecutive || initialCanViewAmounts)
      ? Array.from(new Set([...initialPerms, "CAN_VIEW_AMOUNTS"]))
      : initialPerms.filter(p => p !== "CAN_VIEW_AMOUNTS");
    setSelectedRolePermissions(syncedPerms);

    const defaultPages = isTargetExecutive
      ? APP_PAGE_DEFINITIONS.map(p => p.href)
      : (targetRole.name && DEFAULT_ROLE_PAGES[targetRole.name]
          ? DEFAULT_ROLE_PAGES[targetRole.name]
          : DEFAULT_ROLE_PAGES["Staff"] || []);

    const initialPages = isTargetExecutive
      ? APP_PAGE_DEFINITIONS.map(p => p.href)
      : (Array.isArray(targetRole.allowedPages)
          ? [...targetRole.allowedPages]
          : [...defaultPages]);

    setSelectedRolePages(initialPages);
    setPermissionSearchTerm("");
    setCollapsedSections({});
    setIsRoleDialogOpen(true);
  };

  const handleRoleDialogClose = (open: boolean) => {
    if (!open) setEditingRole(null);
    setIsRoleDialogOpen(open);
  };

  // Toggle page within Specialized Page Access
  const handleToggleRolePage = (pageHref: string, checked: boolean) => {
    setSelectedRolePages(prev =>
      checked ? (prev.includes(pageHref) ? prev : [...prev, pageHref]) : prev.filter(p => p !== pageHref)
    );
    // Sync linked action permission if defined
    const pageDef = APP_PAGE_DEFINITIONS.find(p => p.href === pageHref);
    if (pageDef?.permission) {
      setSelectedRolePermissions(prev =>
        checked ? (prev.includes(pageDef.permission!) ? prev : [...prev, pageDef.permission!]) : prev.filter(p => p !== pageDef.permission)
      );
    }
  };

  // Toggle action permission (two-way syncs CAN_VIEW_AMOUNTS with selectedRoleCanViewAmounts)
  const handleToggleRolePermission = (permission: string, checked: boolean) => {
    if (permission === "CAN_VIEW_AMOUNTS") {
      setSelectedRoleCanViewAmounts(checked);
    }
    setSelectedRolePermissions(prev =>
      checked ? (prev.includes(permission) ? prev : [...prev, permission]) : prev.filter(p => p !== permission)
    );
  };

  const handleApplyRolePreset = (presetName: string) => {
    if (presetName === "ALL" || presetName === "Owner" || presetName === "Administrator" || presetName === "Accountant") {
      setSelectedRolePages(APP_PAGE_DEFINITIONS.map(p => p.href));
      setSelectedRoleCanViewAmounts(true);
      setSelectedRolePermissions(ALL_ACTION_PERMISSIONS.map(p => p.id));
      toast({ 
        title: `${presetName === "ALL" ? "All Pages & Permissions" : presetName} Preset Applied`, 
        description: `Granted full executive privileges across all 24 pages and all action permissions with complete financial visibility.` 
      });
    } else if (presetName === "CLEAR") {
      setSelectedRolePages([]);
      setSelectedRoleCanViewAmounts(false);
      setSelectedRolePermissions([]);
      toast({ title: "Cleared", description: "All specialized pages and action permissions removed." });
    } else if (presetName === "Storekeeper") {
      setSelectedRolePages([...(DEFAULT_ROLE_PAGES["Storekeeper"] || [])]);
      setSelectedRoleCanViewAmounts(false);
      setSelectedRolePermissions([...(DEFAULT_ROLE_PERMISSIONS["Storekeeper"] || [])]);
      toast({ title: "Storekeeper Preset Applied", description: "Loaded inventory, warehouse, stock movements, and usage audit. Amounts are restricted (hidden)." });
    } else if (presetName === "Workshop Manager" || presetName === "Manager") {
      setSelectedRolePages([...(DEFAULT_ROLE_PAGES["Workshop Manager"] || DEFAULT_ROLE_PAGES["Manager"] || [])]);
      setSelectedRoleCanViewAmounts(false);
      setSelectedRolePermissions([...(DEFAULT_ROLE_PERMISSIONS["Workshop Manager"] || DEFAULT_ROLE_PERMISSIONS["Manager"] || [])]);
      toast({ title: "Workshop Manager Preset Applied", description: "Loaded job orders, workflow stages, certificates, and technical tasks. Amounts restricted by default." });
    } else if (presetName === "Staff") {
      setSelectedRolePages([...(DEFAULT_ROLE_PAGES["Staff"] || [])]);
      setSelectedRoleCanViewAmounts(false);
      setSelectedRolePermissions([...(DEFAULT_ROLE_PERMISSIONS["Staff"] || [])]);
      toast({ title: "Staff Preset Applied", description: "Loaded staff operational pages and actions. Amounts and costs are restricted (hidden)." });
    }
  };

  const handleSaveRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!loggedInUser?.businessId) return;
    if (!canManageRoles) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to configure roles and permissions.",
        variant: "destructive"
      });
      return;
    }
    const roleName = roleFormName.trim();
    if (!roleName) {
      toast({ title: "Name Required", description: "Role name cannot be empty.", variant: "destructive" });
      return;
    }

    const updatedPermissions: AnyPermission[] = selectedRoleCanViewAmounts
      ? Array.from(new Set([...selectedRolePermissions, "CAN_VIEW_AMOUNTS" as AnyPermission]))
      : selectedRolePermissions.filter(p => p !== "CAN_VIEW_AMOUNTS");

    const roleData = {
      name: roleName,
      permissions: updatedPermissions,
      allowedPages: selectedRolePages,
      canViewAmounts: selectedRoleCanViewAmounts,
      businessId: loggedInUser.businessId,
    };

    try {
      if (editingRole?.id) {
        const batch = writeBatch(db);
        const roleDocRef = doc(db, 'departments', editingRole.id);
        batch.update(roleDocRef, roleData);

        // Update all users belonging to this role immediately
        const usersQuery = query(
          collection(db, 'users'),
          where('department', '==', editingRole.name),
          where('businessId', '==', loggedInUser.businessId)
        );
        const usersSnapshot = await getDocs(usersQuery);
        usersSnapshot.forEach(userDoc => {
          batch.update(doc(db, 'users', userDoc.id), {
            permissions: updatedPermissions,
            department: roleName,
            allowedPages: selectedRolePages,
            canViewAmounts: selectedRoleCanViewAmounts,
          });
        });

        await batch.commit();
        toast({
          title: "Role Updated",
          description: `'${roleName}' saved. ${selectedRolePages.length} specialized pages configured. ${selectedRoleCanViewAmounts ? "Amounts are visible." : "Amounts are restricted (hidden)."}`
        });
      } else {
        await addDoc(collection(db, 'departments'), {
          ...roleData,
          created_at: new Date().toISOString()
        });
        toast({
          title: "Role Added",
          description: `Role '${roleName}' created with ${selectedRolePages.length} specialized pages.`
        });
      }
      handleRoleDialogClose(false);
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error Saving Role", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!canManageRoles) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to configure roles and permissions.",
        variant: "destructive"
      });
      return;
    }
    const roleToDelete = roles.find(d => d.id === roleId);
    if (!roleToDelete) return;
    if (roleToDelete.name === "Owner") {
      toast({ title: "Cannot Delete Owner", description: "The Owner role is the root business authority and cannot be deleted.", variant: "destructive" });
      return;
    }
    if (users.some(user => user.department === roleToDelete.name)) {
      toast({ title: "Cannot Delete Role", description: `This role is currently assigned to active team members. Please reassign those members before deleting '${roleToDelete.name}'.`, variant: "destructive" });
      return;
    }
    try {
      await deleteDoc(doc(db, 'departments', roleId));
      toast({ title: "Role Deleted" });
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error deleting role", description: error.message, variant: "destructive" });
    }
  };

  const isRoleNameLocked = systemRoles.includes(editingRole?.name || "");

  const handleExport = () => {
    const dataToExport = filteredUsers.map(u => {
      const uRole = roles.find(r => r.name === u.department);
      return {
        "Name": u.name,
        "Email": u.email,
        "Role": u.department,
        "Can View Amounts": canUserViewFinancials(u, uRole) ? "Yes" : "No",
        "Accessible Pages Count": (uRole?.allowedPages?.length ?? DEFAULT_ROLE_PAGES[u.department]?.length ?? 0),
      };
    });
    const filename = `team_members_${new Date().toISOString().split('T')[0]}.csv`;

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: "Export Complete", description: `Team list has been downloaded.` });
  };

  // Helper to render role badge with distinctive styling
  const renderRoleBadge = (roleName: string) => {
    switch (roleName) {
      case "Owner":
        return <Badge variant="destructive" className="font-semibold">Owner</Badge>;
      case "Administrator":
        return <Badge variant="default" className="font-semibold">Administrator</Badge>;
      case "Accountant":
        return (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold inline-flex items-center gap-1.5 shadow-sm">
            <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
            Accountant
          </Badge>
        );
      case "Workshop Manager":
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 font-semibold inline-flex items-center gap-1.5 shadow-sm">
            <Wrench className="h-3.5 w-3.5 text-blue-600" />
            Workshop Manager
          </Badge>
        );
      case "Manager":
        return <Badge variant="secondary" className="font-semibold">Manager</Badge>;
      case "Storekeeper":
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-semibold inline-flex items-center gap-1.5 shadow-sm">
            <Warehouse className="h-3.5 w-3.5 text-amber-600" />
            Storekeeper
          </Badge>
        );
      case "Staff":
        return (
          <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-300 font-semibold">
            Staff
          </Badge>
        );
      default:
        return <Badge variant="outline">{roleName}</Badge>;
    }
  };

  // Filter helper for search term
  const searchLower = permissionSearchTerm.toLowerCase();

  const filteredPages = useMemo(() => {
    if (!searchLower) return APP_PAGE_DEFINITIONS;
    return APP_PAGE_DEFINITIONS.filter(p =>
      p.label.toLowerCase().includes(searchLower) ||
      p.description.toLowerCase().includes(searchLower) ||
      p.href.toLowerCase().includes(searchLower)
    );
  }, [searchLower]);

  const filteredCategories = useMemo(() => {
    if (!searchLower) return ACTION_PERMISSION_CATEGORIES;
    return ACTION_PERMISSION_CATEGORIES.map(cat => ({
      ...cat,
      permissions: cat.permissions.filter(p =>
        p.label.toLowerCase().includes(searchLower) ||
        p.description.toLowerCase().includes(searchLower) ||
        p.tag.toLowerCase().includes(searchLower) ||
        cat.title.toLowerCase().includes(searchLower)
      )
    })).filter(cat => cat.permissions.length > 0);
  }, [searchLower]);

  const getCategoryThemeStyles = (color: string) => {
    switch (color) {
      case "emerald":
        return {
          iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
          cardActiveBg: "bg-emerald-50/20 dark:bg-emerald-950/20 border-emerald-500/30",
        };
      case "amber":
        return {
          iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
          cardActiveBg: "bg-amber-50/20 dark:bg-amber-950/20 border-amber-500/30",
        };
      case "blue":
        return {
          iconBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
          cardActiveBg: "bg-blue-50/20 dark:bg-blue-950/20 border-blue-500/30",
        };
      case "sky":
        return {
          iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
          cardActiveBg: "bg-sky-50/20 dark:bg-sky-950/20 border-sky-500/30",
        };
      case "purple":
        return {
          iconBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
          cardActiveBg: "bg-purple-50/20 dark:bg-purple-950/20 border-purple-500/30",
        };
      default:
        return {
          iconBg: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
          cardActiveBg: "bg-slate-50/20 dark:bg-slate-950/20 border-slate-500/30",
        };
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Team & Access Control"
        description="Manage your team members and configure role-based permissions, specialized page access, and financial amount visibility."
      />

      <Tabs defaultValue="users">
        <TabsList className="mb-4 grid w-full grid-cols-2">
          <TabsTrigger value="users" className="flex items-center gap-2">
            <UsersIcon className="h-4 w-4" /> Team Members
          </TabsTrigger>
          <TabsTrigger value="roles" className="flex items-center gap-2" disabled={!canViewRoles}>
            <ShieldCheck className="h-4 w-4" /> Roles & Permissions {!canViewRoles && "(Restricted)"}
          </TabsTrigger>
        </TabsList>

        {/* ================================================================= */}
        {/* USERS TAB (Simple Role Assignment)                                */}
        {/* ================================================================= */}
        <TabsContent value="users">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <CardTitle>Team Members</CardTitle>
                  <CardDescription>
                    All users in your system. Each member inherits page access, action permissions, and financial amount visibility strictly from their assigned Role.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 self-end">
                  <Button onClick={handleExport} variant="outline" size="sm" title="Export">
                    <Download className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Export</span>
                  </Button>
                  {featureSettings.team !== false && (
                    <Button onClick={() => handleOpenUserDialog(null)} size="sm" title="Add User">
                      <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
                      <span className="hidden lg:inline">Add User</span>
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <div className="relative w-full max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, email, or role..."
                    className="pl-9"
                    value={userSearchTerm}
                    onChange={(e) => setUserSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Accessible Pages</TableHead>
                      <TableHead>Amounts & Financial Values</TableHead>
                      <TableHead className="hidden md:table-cell">Email</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={6} className="h-24 text-center">Loading team members...</TableCell></TableRow>
                    ) : filteredUsers.length > 0 ? (
                      filteredUsers.map((user) => {
                        const userRole = roles.find(r => r.name === user.department);
                        const canViewAmounts = canUserViewFinancials(user, userRole);
                        const allowedPagesCount = user.department === "Owner" || user.temp_access_given
                          ? APP_PAGE_DEFINITIONS.length
                          : (userRole?.allowedPages?.length ?? DEFAULT_ROLE_PAGES[user.department]?.length ?? DEFAULT_ROLE_PAGES["Staff"]?.length ?? 0);

                        return (
                          <TableRow key={user.id}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar>
                                  <AvatarImage src={user.avatar_url || ''} alt={user.name} />
                                  <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div>
                                  <span className="font-medium text-slate-900 dark:text-slate-100">{user.name}</span>
                                  {user.portfolio && (
                                    <div className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold tracking-tight uppercase">
                                      {user.portfolio}
                                    </div>
                                  )}
                                  {user.signatureUrl && (
                                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 mt-0.5">
                                      <FileSignature className="h-3 w-3" /> Signature on file
                                    </div>
                                  )}
                                  {user.temp_access_given && (
                                    <div className="text-[11px] text-amber-600 font-medium">Temporary Master Access</div>
                                  )}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell>{renderRoleBadge(user.department as string)}</TableCell>

                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {allowedPagesCount} / {APP_PAGE_DEFINITIONS.length} pages
                                </Badge>
                              </div>
                            </TableCell>

                            {/* AMOUNT & VALUE RESTRICTION STATUS */}
                            <TableCell>
                              {canViewAmounts ? (
                                <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center gap-1.5 w-fit">
                                  <Eye className="h-3.5 w-3.5 text-emerald-600" /> Amounts Visible
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300 flex items-center gap-1.5 w-fit font-medium">
                                  <EyeOff className="h-3.5 w-3.5 text-amber-600" /> Amounts Hidden (Restricted)
                                </Badge>
                              )}
                            </TableCell>

                            <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                              {user.email}
                            </TableCell>

                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button size="icon" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Toggle menu</span>
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Member Actions</DropdownMenuLabel>
                                  <DropdownMenuItem onClick={() => handleOpenUserDialog(user)}>
                                    <Edit className="mr-2 h-4 w-4" /> Edit Profile & Role
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                                    onClick={() => handleDeleteUser(user.id)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" /> Delete Member
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow><TableCell colSpan={6} className="h-24 text-center">No users found matching your search.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================= */}
        {/* ROLES TAB (All Permissions & Amount Visibility Configured Here)  */}
        {/* ================================================================= */}
        <TabsContent value="roles">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <CardTitle>Roles & Access Controls</CardTitle>
                  <CardDescription>
                    Configure default business roles (Owner, Administrator, Accountant, Storekeeper, Workshop Manager, Staff). Customize specialized page access, amount/price visibility, and operational permissions.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                  <Button
                    onClick={handleSyncDefaultRoles}
                    variant="outline"
                    size="sm"
                    disabled={isRestoringRoles || !canManageRoles}
                    className="gap-1.5"
                    title="Ensure all 6 standard roles exist with recommended defaults"
                  >
                    {isRestoringRoles ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4 text-primary" />}
                    <span>Sync Default Roles</span>
                  </Button>
                  <Button
                    onClick={() => handleOpenRoleDialog(null)}
                    size="sm"
                    className={cn(!canManageRoles && "opacity-60 cursor-not-allowed")}
                    disabled={!canManageRoles}
                    title="Add Custom Role"
                  >
                    <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
                    <span className="hidden lg:inline">Add Role</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <div className="relative w-full max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search roles..."
                    className="pl-9"
                    value={roleSearchTerm}
                    onChange={(e) => setRoleSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Role Name</TableHead>
                      <TableHead>Specialized Page Access</TableHead>
                      <TableHead>Amount/Value Visibility</TableHead>
                      <TableHead>Action Permissions</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRoles.length > 0 ? (
                      filteredRoles.map((role) => {
                        const isExecutiveRole = role.name === "Owner" || role.name === "Administrator" || role.name === "Accountant";
                        const isLegacyManager = role.name === "Manager";

                        const pageCount = isExecutiveRole
                          ? APP_PAGE_DEFINITIONS.length
                          : isLegacyManager
                            ? (DEFAULT_ROLE_PAGES["Workshop Manager"]?.length ?? 14)
                            : (Array.isArray(role.allowedPages)
                                ? role.allowedPages.length
                                : (DEFAULT_ROLE_PAGES[role.name]?.length ?? DEFAULT_ROLE_PAGES["Staff"]?.length ?? 8));

                        const canViewAmounts = isExecutiveRole
                          ? true
                          : isLegacyManager
                            ? false
                            : (role.canViewAmounts !== undefined
                                ? Boolean(role.canViewAmounts)
                                : getRoleCanViewAmountsDefault(role, role.name));

                        const roleActionPerms = isExecutiveRole
                          ? ALL_ACTION_PERMISSIONS.map(p => p.id)
                          : isLegacyManager
                            ? (DEFAULT_ROLE_PERMISSIONS["Workshop Manager"] || [])
                            : (Array.isArray(role.permissions)
                                ? role.permissions
                                : (DEFAULT_ROLE_PERMISSIONS[role.name] || DEFAULT_ROLE_PERMISSIONS["Staff"] || []));

                        const actionPermsCount = isExecutiveRole
                          ? ALL_ACTION_PERMISSIONS.length
                          : (roleActionPerms.filter(p => p !== "CAN_VIEW_AMOUNTS").length + (canViewAmounts ? 1 : 0));

                        const totalConfiguredActions = isExecutiveRole
                          ? (APP_PAGE_DEFINITIONS.length + ALL_ACTION_PERMISSIONS.length)
                          : (pageCount + actionPermsCount);

                        return (
                          <TableRow key={role.id}>
                            <TableCell>{renderRoleBadge(role.name as string)}</TableCell>

                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {pageCount} / {APP_PAGE_DEFINITIONS.length} pages
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {role.name === "Storekeeper" 
                                    ? "Inventory & stock focused" 
                                    : isExecutiveRole 
                                      ? "Full executive access" 
                                      : role.name === "Workshop Manager" || role.name === "Manager"
                                        ? "Workshop & workflow focused"
                                        : "Role baseline"}
                                </span>
                              </div>
                            </TableCell>

                            {/* ROLE AMOUNT VISIBILITY STATUS */}
                            <TableCell>
                              {canViewAmounts ? (
                                <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center gap-1.5 w-fit font-medium">
                                  <Eye className="h-3.5 w-3.5 text-emerald-600" /> Amounts Visible
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300 flex items-center gap-1.5 w-fit font-semibold">
                                  <EyeOff className="h-3.5 w-3.5 text-amber-600" /> Amounts Hidden (Restricted)
                                </Badge>
                              )}
                            </TableCell>

                            <TableCell className="text-sm text-muted-foreground">
                              {totalConfiguredActions} actions configured
                            </TableCell>

                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenRoleDialog(role)}
                                className="mr-1"
                              >
                                <Edit className="h-4 w-4 mr-1 text-primary" /> Edit Permissions
                              </Button>
                              {!systemRoles.includes(role.name) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDeleteRole(role.id)}
                                  className="text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow><TableCell colSpan={5} className="h-24 text-center">No roles found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ================================================================= */}
      {/* USER DIALOG (CLEAN & SIMPLE ROLE ASSIGNMENT)                      */}
      {/* ================================================================= */}
      <Dialog open={isUserDialogOpen} onOpenChange={handleUserDialogClose}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveUser}>
            <DialogHeader>
              <DialogTitle>
                {editingUser?.id ? `Edit Member: ${editingUser.name || 'User'}` : 'Add New Team Member'}
              </DialogTitle>
              <DialogDescription>
                Assign this team member to a role. All page permissions and amount restrictions are managed directly on the Role.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="user-name">Full Name</Label>
                <Input
                  id="user-name"
                  value={userFormState.name}
                  onChange={(e) => setUserFormState(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. John Doe"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-email">Email Address</Label>
                <Input
                  id="user-email"
                  type="email"
                  value={userFormState.email}
                  onChange={(e) => setUserFormState(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="e.g. john@company.com"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-password">Password</Label>
                <div className="relative">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-1/2 left-2 -translate-y-1/2 h-7 w-7 text-muted-foreground"
                    onClick={() => setPasswordVisible(!passwordVisible)}
                  >
                    {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Input
                    id="user-password"
                    type={passwordVisible ? "text" : "password"}
                    placeholder={editingUser?.id ? "Leave blank to keep current password" : "Enter password"}
                    value={userFormState.password}
                    onChange={(e) => setUserFormState(prev => ({ ...prev, password: e.target.value }))}
                    required={!editingUser?.id}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-role">Assigned Role</Label>
                <Select
                  value={userFormState.department}
                  onValueChange={(val) => setUserFormState(prev => ({ ...prev, department: val }))}
                >
                  <SelectTrigger id="user-role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map(role => (
                      <SelectItem key={role.id} value={role.name}>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{role.name}</span>
                          {role.name === "Accountant" && (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">(Finance & Ledgers)</span>
                          )}
                          {role.name === "Storekeeper" && (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">(Store & Inventory)</span>
                          )}
                          {(role.name === "Workshop Manager" || role.name === "Manager") && (
                            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">(Shop & WorkFlow)</span>
                          )}
                          {role.name === "Staff" && (
                            <span className="text-[11px] text-muted-foreground font-medium">(Workshop Execution)</span>
                          )}
                          {role.name === "Administrator" && (
                            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium">(Full Admin Access)</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-portfolio">User Portfolio / Designation</Label>
                <Input
                  id="user-portfolio"
                  value={userFormState.portfolio}
                  onChange={(e) => setUserFormState(prev => ({ ...prev, portfolio: e.target.value }))}
                  placeholder="e.g. HEAD OPERATIONS / COMMERCIALS"
                />
                <p className="text-[11px] text-muted-foreground">
                  Official designation/title displayed on business documents (Quotes, Invoices, Waybills) instead of the system role.
                </p>
              </div>

              {/* Digital Signature Upload */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">User Signature</Label>
                {userFormState.signatureUrl ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg border bg-slate-50 dark:bg-slate-900/40">
                    <div className="p-1 bg-white rounded border flex items-center justify-center">
                      <img
                        src={userFormState.signatureUrl}
                        alt="Signature Preview"
                        className="h-10 max-w-[150px] object-contain"
                      />
                    </div>
                    <div className="flex flex-col gap-1 text-xs">
                      <span className="font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" /> Signature Uploaded
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] text-primary hover:underline cursor-pointer font-medium">
                          Change
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleSignatureFileChange}
                          />
                        </label>
                        <span className="text-muted-foreground">•</span>
                        <button
                          type="button"
                          onClick={() => setUserFormState(prev => ({ ...prev, signatureUrl: "" }))}
                          className="text-[11px] text-destructive hover:underline font-medium"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Upload className="h-4 w-4 text-muted-foreground" />
                      <span>Upload Signature Image</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground mt-0.5">
                      PNG or JPG of hand-written signature
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleSignatureFileChange}
                    />
                  </label>
                )}
                <p className="text-[11px] text-muted-foreground">
                  Used when signing documents. If another user signs for this member, &quot;For:&quot; will appear beside the signature.
                </p>
              </div>

              <div className="p-3 bg-muted/40 rounded-lg border text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-200">Role-Based Access:</p>
                <p>
                  This member will automatically inherit all allowed pages, permissions, and amount visibility configured for the <strong>{userFormState.department}</strong> role.
                </p>
              </div>

              <div className="flex items-center space-x-2 pt-2 border-t">
                <Switch
                  id="temp-access"
                  checked={userFormState.temp_access_given}
                  onCheckedChange={(checked) => setUserFormState(prev => ({ ...prev, temp_access_given: checked }))}
                />
                <div>
                  <Label htmlFor="temp-access" className="cursor-pointer text-sm">Grant Temporary Master Access</Label>
                  <p className="text-xs text-muted-foreground">Grants full admin access across all pages while active.</p>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => handleUserDialogClose(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {editingUser?.id ? 'Save Changes' : 'Create Member'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* ROLE DIALOG (SMOOTHLY SCROLLABLE WITH PINNED HEADER & FOOTER)     */}
      {/* ================================================================= */}
      <Dialog open={isRoleDialogOpen} onOpenChange={handleRoleDialogClose}>
        <DialogContent className="sm:max-w-3xl w-[96vw] h-[90vh] max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden shadow-2xl">
          {/* Pinned Header */}
          <DialogHeader className="p-5 sm:p-6 pb-4 border-b shrink-0 bg-background z-10">
            <DialogTitle className="text-xl">
              {editingRole?.id ? `Edit Role: ${editingRole.name}` : 'Create New Role'}
            </DialogTitle>
            <DialogDescription>
              Configure role name, commercial amount/value restrictions, specialized page access, and system action permissions.
            </DialogDescription>
          </DialogHeader>

          {/* Smoothly Scrollable Body with Native Scrollbar */}
          <form
            id="role-edit-form"
            onSubmit={handleSaveRole}
            className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6 overscroll-contain"
          >
            {/* Role Name */}
            <div>
              <Label htmlFor="role-name" className="text-sm font-medium">Role Name</Label>
              <Input
                id="role-name"
                value={roleFormName}
                onChange={(e) => setRoleFormName(e.target.value)}
                placeholder="e.g. Storekeeper, Inventory Officer"
                required
                disabled={isRoleNameLocked}
                className="mt-1"
              />
            </div>

            {/* Actions Permission Container */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">Actions Permission</h3>
                  <Badge variant="secondary" className="ml-1 text-xs font-mono">
                    {selectedRolePages.length + (selectedRoleCanViewAmounts ? 1 : 0) + selectedRolePermissions.filter(p => p !== "CAN_VIEW_AMOUNTS").length} enabled
                  </Badge>
                </div>

                {/* Search input */}
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search permissions & pages..."
                    className="h-8 pl-8 text-xs"
                    value={permissionSearchTerm}
                    onChange={(e) => setPermissionSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              {/* Quick Presets Toolbar */}
              <div className="p-2.5 bg-slate-50 dark:bg-slate-900 border rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-muted-foreground mr-1">Quick Presets:</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2 bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                    onClick={() => handleApplyRolePreset("Accountant")}
                  >
                    <DollarSign className="h-3 w-3 mr-1 text-emerald-600" /> Accountant
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2 bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
                    onClick={() => handleApplyRolePreset("Storekeeper")}
                  >
                    <Warehouse className="h-3 w-3 mr-1 text-amber-600" /> Storekeeper
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2 bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300"
                    onClick={() => handleApplyRolePreset("Workshop Manager")}
                  >
                    <Wrench className="h-3 w-3 mr-1 text-blue-600" /> Workshop Manager
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => handleApplyRolePreset("Staff")}
                  >
                    Staff
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => handleApplyRolePreset("Administrator")}
                  >
                    Administrator
                  </Button>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => handleApplyRolePreset("ALL")}
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => handleApplyRolePreset("CLEAR")}
                  >
                    Clear All
                  </Button>
                </div>
              </div>

              {/* Quick Jump Section Bar */}
              <div className="flex items-center gap-1.5 flex-wrap p-2 bg-muted/30 rounded-lg border text-xs">
                <span className="text-muted-foreground font-semibold text-[11px] mr-1">Quick Jump:</span>
                <button
                  type="button"
                  onClick={() => document.getElementById("section-pages")?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                  className="px-2.5 py-1 rounded-md bg-background border hover:bg-muted text-slate-800 dark:text-slate-200 text-[11px] font-medium transition-colors inline-flex items-center gap-1"
                >
                  <Building className="h-3 w-3 text-primary" />
                  Specialized Pages ({selectedRolePages.length}/{APP_PAGE_DEFINITIONS.length})
                </button>
                {ACTION_PERMISSION_CATEGORIES.map(cat => {
                  const CatIcon = cat.icon;
                  const enabledCount = cat.permissions.filter(p =>
                    p.id === "CAN_VIEW_AMOUNTS" ? selectedRoleCanViewAmounts : selectedRolePermissions.includes(p.id)
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => document.getElementById(cat.id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                      className="px-2.5 py-1 rounded-md bg-background border hover:bg-muted text-slate-800 dark:text-slate-200 text-[11px] font-medium transition-colors inline-flex items-center gap-1"
                    >
                      <CatIcon className="h-3 w-3 text-primary" />
                      {cat.title.split(' ')[0]} ({enabledCount}/{cat.permissions.length})
                    </button>
                  );
                })}
              </div>

              {/* Permissions & Pages Sections */}
              <div className="space-y-6 pt-1">
                {/* SECTION 1: SPECIALIZED PAGE ACCESS */}
                <div id="section-pages" className="border rounded-lg p-4 bg-card shadow-sm space-y-3 scroll-mt-2">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-primary" />
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Specialized Page Access
                      </h4>
                      <Badge variant="secondary" className="text-[11px] font-mono">
                        {selectedRolePages.length} of {APP_PAGE_DEFINITIONS.length} enabled
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                      onClick={() => toggleSection("section-pages")}
                    >
                      {!collapsedSections["section-pages"] ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" /> Collapse
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" /> Expand 24 Pages
                        </>
                      )}
                    </Button>
                  </div>

                  {!collapsedSections["section-pages"] ? (
                    filteredPages.length > 0 ? (
                      <div className="space-y-2">
                        {filteredPages.map(page => {
                          const Icon = page.icon;
                          const isChecked = selectedRolePages.includes(page.href);

                          return (
                            <div
                              key={page.href}
                              className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${
                                isChecked
                                  ? "bg-primary/5 border-primary/20"
                                  : "hover:bg-muted/40 border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0 pr-2">
                                <div className="p-2 rounded-md bg-primary/10 text-primary mt-0.5 sm:mt-0 shrink-0">
                                  <Icon className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold text-sm">{page.label}</span>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground font-mono">
                                      {page.href}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-muted-foreground line-clamp-1">{page.description}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <Badge
                                  variant={isChecked ? "default" : "outline"}
                                  className={`text-[11px] px-2 py-0.5 ${
                                    isChecked ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "text-slate-400"
                                  }`}
                                >
                                  {isChecked ? "Allowed" : "Blocked"}
                                </Badge>
                                <Switch
                                  checked={isChecked}
                                  onCheckedChange={(val) => handleToggleRolePage(page.href, val)}
                                  disabled={isRoleNameLocked}
                                  className="data-[state=checked]:bg-emerald-600"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic py-2">No pages match the search query.</p>
                    )
                  ) : (
                    <div
                      onClick={() => toggleSection("section-pages")}
                      className="p-3 bg-muted/40 hover:bg-muted/60 border rounded-lg cursor-pointer flex items-center justify-between transition-colors"
                    >
                      <span className="text-xs text-muted-foreground">
                        {selectedRolePages.length} pages enabled out of {APP_PAGE_DEFINITIONS.length} total application pages.
                      </span>
                      <span className="text-xs text-primary font-medium flex items-center gap-1">
                        Show all pages <ChevronDown className="h-3 w-3" />
                      </span>
                    </div>
                  )}
                </div>

                {/* REVAMPED ACTION PERMISSION CATEGORIES (MATCHING EXACT PAGE DESIGN) */}
                {filteredCategories.map(cat => {
                  const CatIcon = cat.icon;
                  const theme = getCategoryThemeStyles(cat.themeColor);
                  const isCollapsed = Boolean(collapsedSections[cat.id]);
                  const enabledCount = cat.permissions.filter(p =>
                    p.id === "CAN_VIEW_AMOUNTS" ? selectedRoleCanViewAmounts : selectedRolePermissions.includes(p.id)
                  ).length;

                  return (
                    <div key={cat.id} id={cat.id} className="border rounded-lg p-4 bg-card shadow-sm space-y-3 scroll-mt-2">
                      <div className="flex items-center justify-between pb-2 border-b">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded-md ${theme.iconBg}`}>
                            <CatIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {cat.title}
                              </h4>
                              <Badge variant="secondary" className="text-[11px] font-mono">
                                {enabledCount} of {cat.permissions.length} enabled
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground hidden sm:block">
                              {cat.description}
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                          onClick={() => toggleSection(cat.id)}
                        >
                          {!isCollapsed ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" /> Collapse
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" /> Expand
                            </>
                          )}
                        </Button>
                      </div>

                      {!isCollapsed ? (
                        <div className="space-y-2">
                          {cat.permissions.map(perm => {
                            const PermIcon = perm.icon;
                            const isChecked = perm.id === "CAN_VIEW_AMOUNTS"
                              ? selectedRoleCanViewAmounts
                              : selectedRolePermissions.includes(perm.id);

                            return (
                              <div
                                key={perm.id}
                                className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${
                                  isChecked
                                    ? perm.isValuationToggle
                                      ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700 shadow-xs"
                                      : `${theme.cardActiveBg}`
                                    : "hover:bg-muted/40 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                <div className="flex items-start gap-3 min-w-0 pr-2">
                                  <div className={`p-2 rounded-md ${theme.iconBg} mt-0.5 sm:mt-0 shrink-0`}>
                                    <PermIcon className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                        {perm.label}
                                      </span>
                                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground font-mono">
                                        {perm.tag}
                                      </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground line-clamp-1 sm:line-clamp-2">
                                      {perm.description}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <Badge
                                    variant={isChecked ? "default" : "outline"}
                                    className={`text-[11px] px-2 py-0.5 ${
                                      isChecked
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                                        : perm.isValuationToggle
                                          ? "text-amber-800 bg-amber-100 border-amber-300 font-semibold"
                                          : "text-slate-400"
                                    }`}
                                  >
                                    {isChecked
                                      ? (perm.activeBadgeText || "Allowed")
                                      : (perm.inactiveBadgeText || "Blocked")}
                                  </Badge>
                                  <Switch
                                    checked={isChecked}
                                    onCheckedChange={(checked) => handleToggleRolePermission(perm.id, checked)}
                                    disabled={isRoleNameLocked}
                                    className="data-[state=checked]:bg-emerald-600"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div
                          onClick={() => toggleSection(cat.id)}
                          className="p-3 bg-muted/40 hover:bg-muted/60 border rounded-lg cursor-pointer flex items-center justify-between transition-colors"
                        >
                          <span className="text-xs text-muted-foreground">
                            {enabledCount} of {cat.permissions.length} actions enabled in {cat.title}.
                          </span>
                          <span className="text-xs text-primary font-medium flex items-center gap-1">
                            Show actions <ChevronDown className="h-3 w-3" />
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </form>

          {/* Pinned Footer */}
          <DialogFooter className="p-4 px-6 border-t shrink-0 bg-background flex flex-row justify-between items-center z-10">
            <Button type="button" variant="outline" onClick={() => handleRoleDialogClose(false)}>
              Cancel
            </Button>
            <Button type="submit" form="role-edit-form">
              {editingRole?.id ? 'Save Role Changes' : 'Create Role'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
