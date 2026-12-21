// Not in a 'use client' file: the server view reads this array too.
export const SCHEDULE_DIVISIONS = ['Varsity', 'JV'] as const;
export type ScheduleDivision = (typeof SCHEDULE_DIVISIONS)[number];
