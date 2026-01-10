
'use server';

import { getAuth } from 'firebase-admin/auth';
import { initFirebaseAdminApp } from '@/lib/firebase-admin';

/**
 * Updates a user's password in Firebase Authentication.
 * This is a server-side action and requires admin privileges.
 *
 * @param uid The UID of the user to update.
 * @param newPassword The new password for the user.
 * @returns An object indicating success or an error message.
 */
export async function updateUserPassword(uid: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
  try {
    await initFirebaseAdminApp();
    await getAuth().updateUser(uid, {
      password: newPassword,
    });
    return { success: true };
  } catch (error: any) {
    console.error('Error updating user password:', error);
    // Provide a more user-friendly error message
    const errorMessage = error.code === 'auth/user-not-found'
      ? 'The user could not be found in the authentication system.'
      : 'An unexpected error occurred while updating the password.';
    return { success: false, error: errorMessage };
  }
}

/**
 * Updates a user's email in Firebase Authentication.
 * This is a server-side action and requires admin privileges.
 *
 * @param uid The UID of the user to update.
 * @param newEmail The new email for the user.
 * @returns An object indicating success or an error message.
 */
export async function updateUserEmail(uid: string, newEmail: string): Promise<{ success: boolean; error?: string }> {
  try {
    await initFirebaseAdminApp();
    await getAuth().updateUser(uid, {
      email: newEmail,
    });
    return { success: true };
  } catch (error: any) {
    console.error('Error updating user email:', error);
    let errorMessage = 'An unexpected error occurred while updating the email.';
    if (error.code === 'auth/user-not-found') {
      errorMessage = 'The user could not be found in the authentication system.';
    } else if (error.code === 'auth/email-already-exists') {
        errorMessage = 'The new email address is already in use by another account.';
    } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'The new email address is not valid.';
    }
    return { success: false, error: errorMessage };
  }
}


/**
 * Deletes a user from Firebase Authentication.
 * This is a server-side action and requires admin privileges.
 * @param uid The UID of the user to delete.
 * @returns An object indicating success or an error message.
 */
export async function deleteUserAuth(uid: string): Promise<{ success: boolean; error?: string }> {
    try {
        await initFirebaseAdminApp();
        await getAuth().deleteUser(uid);
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting user from Auth:', error);
        if (error.code === 'auth/user-not-found') {
            // If user is not in Auth, we can consider this a "success" for our purposes,
            // as the end state (user doesn't have auth access) is achieved.
            console.warn(`User with UID ${uid} not found in Firebase Authentication, but proceeding with Firestore deletion.`);
            return { success: true };
        }
        return { success: false, error: 'An error occurred while deleting the user\'s authentication record.' };
    }
}

/**
 * Deletes multiple users from Firebase Authentication.
 * @param uids An array of user UIDs to delete.
 * @returns An object indicating success or an error message.
 */
export async function deleteBusinessUsers(uids: string[]): Promise<{ success: boolean; error?: string }> {
    if (!uids || uids.length === 0) {
        return { success: true };
    }
    try {
        await initFirebaseAdminApp();
        const result = await getAuth().deleteUsers(uids);
        
        if (result.failureCount > 0) {
            console.error('Failed to delete some users:', result.errors);
            const firstError = result.errors[0]?.error?.message || 'An unknown error occurred during bulk deletion.';
            // Even if some fail, we might want to proceed with Firestore cleanup, so we don't throw an error.
            return { success: false, error: `Failed to delete ${result.failureCount} user(s). First error: ${firstError}` };
        }

        return { success: true };
    } catch (error: any) {
        console.error('Error deleting business users from Auth:', error);
        return { success: false, error: 'An error occurred while deleting user authentication records.' };
    }
}
