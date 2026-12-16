/** Library rules - the same values as Assignment 2 (config/app.php). */
export const RULES = Object.freeze({
  loanDays: 14,
  renewDays: 7,
  maxRenewals: 2,
  maxActive: 3,          // loans + pending requests per student
  pickupWindowDays: 7,
  dueSoonDays: 3
});

export const CATEGORIES = Object.freeze([
  'Algorithms', 'Artificial Intelligence', 'Databases', 'Mathematics',
  'Networking', 'Programming', 'Software Engineering', 'Systems', 'Web Development'
]);

export const GENDERS = Object.freeze(['', 'female', 'male', 'non-binary', 'prefer-not-to-say']);

export const LOGIN_LIMIT = Object.freeze({ attempts: 5, windowSeconds: 300 });
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const SESSION_HOURS = 2;
