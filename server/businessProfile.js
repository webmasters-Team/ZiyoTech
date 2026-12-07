export const BUSINESS_WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function emptyBusinessProfile() {
  return {
    logoUrl: '',
    productServicesDescription: '',
    contactPhone: '',
    contactEmail: '',
    contactAddress: '',
    contactWebsite: '',
    contactTelegramUsername: '',
    contactInstagramUsername: '',
    weeklySchedule: Object.fromEntries(BUSINESS_WEEKDAYS.map((day) => [day, { status: 'unspecified', opensAt: '', closesAt: '' }])),
    timeZone: '',
    holidaySchedule: '',
    paymentMethods: '',
    deliveryConditions: '',
    returnRefundPolicy: '',
    additionalInformation: '',
  };
}

function cleanText(value, field, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (result.length > maxLength) throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  return result;
}

function validateHttpsUrl(value, field) {
  const text = cleanText(value, field, 500);
  if (!text) return '';
  let url;
  try { url = new URL(text); } catch { throw new Error(`${field} must be a valid HTTPS URL.`); }
  if (url.protocol !== 'https:' || !url.hostname) throw new Error(`${field} must be a valid HTTPS URL.`);
  return url.toString();
}

function normalizeUsername(value, field, pattern) {
  const username = cleanText(value, field, 64).replace(/^@/, '');
  if (username && !pattern.test(username)) throw new Error(`${field} is not a valid username.`);
  return username;
}

function normalizeSchedule(schedule) {
  if (schedule === undefined || schedule === null) return emptyBusinessProfile().weeklySchedule;
  if (typeof schedule !== 'object' || Array.isArray(schedule)) throw new Error('Weekly schedule must be an object.');
  const result = {};
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for (const day of BUSINESS_WEEKDAYS) {
    const entry = schedule[day] || {};
    if (typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Invalid schedule for ${day}.`);
    const status = entry.status ?? 'unspecified';
    if (!['unspecified', 'open', 'closed'].includes(status)) throw new Error(`Invalid schedule status for ${day}.`);
    let opensAt = cleanText(entry.opensAt, `${day} opening time`, 5);
    let closesAt = cleanText(entry.closesAt, `${day} closing time`, 5);
    if (status !== 'open') { opensAt = ''; closesAt = ''; }
    if (status === 'open' && ((!opensAt && closesAt) || (opensAt && !closesAt) || (opensAt && !timePattern.test(opensAt)) || (closesAt && !timePattern.test(closesAt)))) {
      throw new Error(`${day} needs valid opening and closing times, or both times left blank.`);
    }
    result[day] = { status, opensAt, closesAt };
  }
  return result;
}

export function validateBusinessProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Business profile must be an object.');
  const profile = emptyBusinessProfile();
  profile.logoUrl = validateHttpsUrl(input.logoUrl, 'Logo URL');
  profile.productServicesDescription = cleanText(input.productServicesDescription, 'Products and services description', 4000);
  profile.contactPhone = cleanText(input.contactPhone, 'Phone number', 80);
  if (profile.contactPhone && !/^[+\d][\d\s().-]{4,79}$/.test(profile.contactPhone)) throw new Error('Phone number must contain a valid phone number.');
  profile.contactEmail = cleanText(input.contactEmail, 'Email address', 254);
  if (profile.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contactEmail)) throw new Error('Email address is not valid.');
  profile.contactAddress = cleanText(input.contactAddress, 'Business address', 500);
  profile.contactWebsite = validateHttpsUrl(input.contactWebsite, 'Website URL');
  profile.contactTelegramUsername = normalizeUsername(input.contactTelegramUsername, 'Telegram username', /^[A-Za-z0-9_]{5,32}$/);
  profile.contactInstagramUsername = normalizeUsername(input.contactInstagramUsername, 'Instagram username', /^[A-Za-z0-9._]{1,30}$/);
  profile.weeklySchedule = normalizeSchedule(input.weeklySchedule);
  profile.timeZone = cleanText(input.timeZone, 'Business timezone', 80);
  if (profile.timeZone) {
    try { new Intl.DateTimeFormat('en', { timeZone: profile.timeZone }); }
    catch { throw new Error('Business timezone must be a valid IANA timezone.'); }
  }
  profile.holidaySchedule = cleanText(input.holidaySchedule, 'Holiday schedule', 4000);
  profile.paymentMethods = cleanText(input.paymentMethods, 'Payment methods', 2000);
  profile.deliveryConditions = cleanText(input.deliveryConditions, 'Delivery conditions', 2000);
  profile.returnRefundPolicy = cleanText(input.returnRefundPolicy, 'Return and refund policy', 3000);
  profile.additionalInformation = cleanText(input.additionalInformation, 'Additional business information', 4000);
  return profile;
}

export function parseBusinessProfile(storedValue) {
  try {
    const value = typeof storedValue === 'string' ? JSON.parse(storedValue || '{}') : storedValue;
    return validateBusinessProfile(value || {});
  } catch {
    return emptyBusinessProfile();
  }
}

export function formatBusinessFacts({ business = {}, settings = {}, profile = parseBusinessProfile(settings.business_profile_json) } = {}) {
  const schedule = BUSINESS_WEEKDAYS.map((day) => {
    const entry = profile.weeklySchedule[day];
    const label = day[0].toUpperCase() + day.slice(1);
    if (entry.status === 'closed') return `${label}: closed`;
    if (entry.status === 'open') return `${label}: open${entry.opensAt && entry.closesAt ? ` ${entry.opensAt}-${entry.closesAt}` : ', hours not specified'}`;
    return `${label}: not specified`;
  }).join('; ');
  const anyDayConfigured = BUSINESS_WEEKDAYS.some((day) => profile.weeklySchedule[day].status !== 'unspecified');
  const legacyHours = String(settings.business_hours || settings.businessHours || '').trim();
  const workingHours = anyDayConfigured
    ? schedule
    : `Structured day-by-day schedule: ${schedule}; ${legacyHours ? `legacy schedule note: ${legacyHours} (use only days explicitly named in the note)` : 'No legacy hours note configured'}`;
  const contact = [
    `Phone: ${profile.contactPhone || 'not provided'}`,
    `Email: ${profile.contactEmail || 'not provided'}`,
    `Address: ${profile.contactAddress || 'not provided'}`,
    `Website: ${profile.contactWebsite || 'not provided'}`,
    `Telegram username: ${profile.contactTelegramUsername ? `@${profile.contactTelegramUsername}` : 'not provided'}`,
    `Instagram username: ${profile.contactInstagramUsername ? `@${profile.contactInstagramUsername}` : 'not provided'}`,
  ].join('\n');
  return [
    `Business name: ${business.name || 'Not provided.'}`,
    `Business category: ${business.type || 'Not provided.'}`,
    `Business description: ${settings.company_description || settings.companyDescription || 'Not provided.'}`,
    `Products and services description: ${profile.productServicesDescription || 'Not provided.'}`,
    `Working schedule: ${workingHours}`,
    `Timezone: ${profile.timeZone || 'not specified'}`,
    `Holiday schedule: ${profile.holidaySchedule || 'not provided'}`,
    `Business contact information:\n${contact}`,
    `Payment methods: ${profile.paymentMethods || 'not provided'}`,
    `Delivery conditions: ${profile.deliveryConditions || 'not provided'}`,
    `Return and refund policy: ${profile.returnRefundPolicy || 'not provided'}`,
    `Business FAQ: ${settings.faq || 'Not provided.'}`,
    `Additional business information: ${profile.additionalInformation || 'Not provided.'}`,
    `Sales instructions: ${settings.sales_instructions || settings.salesInstructions || 'Be accurate and professional.'}`,
  ].join('\n');
}
