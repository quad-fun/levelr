export const STARTER_PLAN = { name: 'Starter', monthlyPrice: 19, currency: 'USD', extractions: 10, lookupKey: 'levelr_starter_10_monthly_v2' } as const;

// Starter is retained only for existing subscribers; new purchases use Project Pack.
export const PROJECT_PACK = { id: 'project', name: 'Single Project Pack', price: 149, currency: 'USD', extractions: 20, lookupKey: 'levelr_project_20_once_v1' } as const;
export const TEAM_PLAN = { name: 'Active Team', monthlyPrice: 399, currency: 'USD', extractions: 100, lookupKey: 'levelr_team_100_monthly_v1' } as const;
export const ENTERPRISE_PLAN = { name: 'Custom Deployment / Enterprise', startingPrice: 5000 } as const;
export const CONTACT_URL = 'https://dandolodigital.com/contact.html';
export const BOOK_CALL_URL = 'https://calendar.app.google/GRFQAmYEFF7snw3E8';
export const PROJECT_FEATURES = ['20 bid extraction attempts · credits do not expire', 'One payment · no subscription or automatic renewal', 'Compare up to five reviewed bids at a time', 'Source-linked scope flags, quoted options and custom adjustments', 'Unlimited local comparisons and Excel/PDF exports of saved bids', 'Individual account · encrypted history on this device'] as const;
