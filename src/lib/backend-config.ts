/**
 * Backend Provider Configuration
 * Allows ieWorkFlow to switch seamlessly between:
 * 1. Cloud-Managed: Firebase (Firestore, Auth, Cloud Storage) - Default for Vercel
 * 2. Self-Hosted: Render Container + PostgreSQL + Persistent Disk - Default for Render Blueprint
 */

export type BackendType = 'firebase' | 'postgres';

export function getActiveBackendType(): BackendType {
  const backend = process.env.DATA_BACKEND || process.env.DB_TYPE || process.env.NEXT_PUBLIC_DATA_BACKEND;
  if (backend && backend.toLowerCase() === 'postgres') {
    return 'postgres';
  }
  return 'firebase';
}

export const isPostgresBackend = () => getActiveBackendType() === 'postgres';
export const isFirebaseBackend = () => getActiveBackendType() === 'firebase';

export const backendConfig = {
  backendType: getActiveBackendType(),
  isPostgres: isPostgresBackend(),
  isFirebase: isFirebaseBackend(),
  postgres: {
    connectionString: process.env.DATABASE_URL,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  storage: {
    localPath: process.env.STORAGE_PATH || '/app/data/uploads',
    isLocalDisk: isPostgresBackend(),
  },
};
