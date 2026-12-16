import { env } from '../config/env.js';

const DAY = 86400000;

/** YYYY-MM-DD in the library time zone, shifted by a number of days. */
export function localDate(days = 0, now = new Date()) {
  return new Date(now.getTime() + env.tzOffsetMinutes * 60000 + days * DAY).toISOString().slice(0, 10);
}

/** 23:59 (library time) of the day that is `days` from today. */
export function endOfDayIn(days, now = new Date()) {
  return new Date(Date.parse(`${localDate(days, now)}T23:59:00.000Z`) - env.tzOffsetMinutes * 60000);
}

export const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY);
