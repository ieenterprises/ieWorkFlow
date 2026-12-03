import type { JobOrder } from "@/lib/types";

export interface JobCountdownInfo {
  isApplicable: boolean; // only true if status === 'Not Started'
  isExpired: boolean;
  timeLeftMs: number;
  days: number;
  hours: number;
  minutes: number;
  formatted: string;
  badgeClass: string;
  isUrgent: boolean; // <= 24 hours left
  isCritical: boolean; // <= 6 hours left
}

export const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export function getJobWorkshopCountdown(job: JobOrder, now: number = Date.now()): JobCountdownInfo {
  if (job.status !== 'Not Started') {
    return {
      isApplicable: false,
      isExpired: false,
      timeLeftMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      formatted: '',
      badgeClass: '',
      isUrgent: false,
      isCritical: false,
    };
  }

  const rawDate = job.expirationExtendedAt || job.createdAt || job.created_at || job.date;
  const createdTimestamp = rawDate ? new Date(rawDate).getTime() : NaN;

  if (isNaN(createdTimestamp)) {
    return {
      isApplicable: true,
      isExpired: false,
      timeLeftMs: FIVE_DAYS_MS,
      days: 5,
      hours: 0,
      minutes: 0,
      formatted: '5d left to Workshop',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300',
      isUrgent: false,
      isCritical: false,
    };
  }

  const expiresAt = createdTimestamp + FIVE_DAYS_MS;
  const timeLeftMs = expiresAt - now;

  if (timeLeftMs <= 0) {
    return {
      isApplicable: true,
      isExpired: true,
      timeLeftMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      formatted: 'Expired (Confirmation Needed)',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-950 dark:text-rose-200 font-bold',
      isUrgent: true,
      isCritical: true,
    };
  }

  const totalMinutes = Math.floor(timeLeftMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  const isCritical = totalHours < 6;
  const isUrgent = totalHours < 24;

  let formatted = '';
  let badgeClass = '';

  if (days >= 2) {
    formatted = `${days}d ${hours}h left to Workshop`;
    badgeClass = 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300';
  } else if (days === 1) {
    formatted = `1d ${hours}h left to Workshop`;
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-900/50 dark:text-amber-200 font-semibold';
  } else if (hours >= 1) {
    formatted = `⚠️ ${hours}h ${minutes}m left to Workshop`;
    badgeClass = 'bg-orange-100 text-orange-950 border-orange-400 dark:bg-orange-950 dark:text-orange-200 font-bold';
  } else {
    formatted = `🚨 ${minutes}m left to Workshop!`;
    badgeClass = 'bg-rose-100 text-rose-950 border-rose-400 dark:bg-rose-950 dark:text-rose-200 font-black animate-pulse';
  }

  return {
    isApplicable: true,
    isExpired: false,
    timeLeftMs,
    days,
    hours,
    minutes,
    formatted,
    badgeClass,
    isUrgent,
    isCritical,
  };
}
