export const EMAIL_REGEX = /^[A-Za-z0-9._%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/;

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 255) return false;
  return EMAIL_REGEX.test(email);
}
