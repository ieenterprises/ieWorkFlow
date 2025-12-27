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
