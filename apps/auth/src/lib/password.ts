/** Form validator matching the auth server's minimum length. */
export const newPassword = ({ value }: { value: string }) =>
  value.length >= 10 ? undefined : "Use at least 10 characters.";
