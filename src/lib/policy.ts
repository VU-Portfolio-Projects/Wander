/**
 * How long trips are kept on the public demo, and how many can be started.
 * The editor and the docs quote these numbers, so change them here only.
 */

/** A trip nobody has saved for this many days is deleted by the nightly cleanup. */
export const RETENTION_DAYS = 30;

/** A demo copy that was opened but never changed is deleted after this many days. */
export const UNTOUCHED_DEMO_DAYS = 2;

/** New trips allowed per hour across the whole site, so a script can't fill the database. */
export const CREATES_PER_HOUR = 300;
