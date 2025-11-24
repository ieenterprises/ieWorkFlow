
'use server';

import { doc, writeBatch, collection, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { seedDatabaseWithMockData } from "@/lib/mock-data";
import { AnyPermission, pageAccessPermissions, fileManagementPermissions, teamManagementPermissions, settingsPermissions, inventoryPermissions } from "@/lib/permissions";

/**
 * A server-side action to securely create the necessary database documents for a new business registration.
 *
 * @param userId - The Firebase Auth UID of the newly created user.
 * @param businessName - The name of the new business.
 * @param ownerName - The name of the business owner.
 * @param email - The owner's email.
 * @param password - The owner's password (for re-authentication purposes if needed by other server actions).
 */
export async function createBusinessAndOwner(
  userId: string,
  businessName: string,
  ownerName: string,
  email: string,
  password: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const batch = writeBatch(db);

    // 1. Create a new business document
    const businessDocRef = doc(collection(db, "businesses"));
    const businessId = businessDocRef.id;
    
    const now = new Date();
    // Fetch trial period from global settings
    const settingsDocRef = doc(db, 'global_settings', 'platform');
    const settingsSnap = await getDoc(settingsDocRef);
    const trialPeriodDays = settingsSnap.exists() ? settingsSnap.data().trialPeriod || 0 : 0;
    
    const subscriptionEndDate = new Date(now);
    if (trialPeriodDays > 0) {
        subscriptionEndDate.setDate(subscriptionEndDate.getDate() + trialPeriodDays);
    }

    batch.set(businessDocRef, { 
        name: businessName, 
        owner_id: userId, 
        created_at: now.toISOString(),
        subscriptionEndDate: subscriptionEndDate.toISOString(),
    });

    // 2. Seed initial data for this new business
    seedDatabaseWithMockData(batch, businessId, userId);
    
    // 3. Define all permissions for the Owner
    const ownerRolePermissions: AnyPermission[] = [
      ...Object.keys(pageAccessPermissions),
      ...Object.keys(fileManagementPermissions),
      ...Object.keys(teamManagementPermissions),
      ...Object.keys(settingsPermissions),
      ...Object.keys(inventoryPermissions),
    ];

    // 4. Prepare user profile for Firestore
    const newUserProfile = {
      name: ownerName,
      email: email,
      password: password, // Stored for potential re-authentication needs on other actions
      department: 'Owner' as const,
      avatar_url: `https://placehold.co/100x100.png?text=${ownerName.charAt(0)}`,
      permissions: ownerRolePermissions,
      created_at: new Date().toISOString(),
      businessId: businessId,
      isSuperAdmin: false, 
    };

    // 5. Add user profile to 'users' collection, using the auth UID as the document ID
    const userDocRef = doc(db, "users", userId);
    batch.set(userDocRef, newUserProfile);
    
    // 6. Commit all database writes at once
    await batch.commit();

    return { success: true };

  } catch (error: any) {
    console.error("Error creating business and owner:", error);
    return { success: false, error: error.message || "An unknown server error occurred." };
  }
}
