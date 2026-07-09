// More strict email regex that prevents common invalid patterns
// - Disallows consecutive dots
// - Disallows dots at start/end of local part
// - Disallows dots at start/end of domain
// - Requires at least 2 char TLD
export const EMAIL_REGEX = /^(?!.*\.\.)(?!^[.])(?!.*[.]@)(?!.*[.]$)[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/;

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 255) return false;
  
  // Basic regex check
  if (!EMAIL_REGEX.test(email)) return false;
  
  // Additional validation
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) return false;
  if (localPart.length > 64) return false; // RFC 5321 limit
  if (localPart.startsWith('.') || localPart.endsWith('.')) return false;
  if (domain.startsWith('.') || domain.endsWith('.')) return false;
  if (domain.includes('..')) return false;
  
  return true;
}
