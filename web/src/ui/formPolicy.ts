export function passwordMeetsPolicy(value: string): boolean {
  return Array.from(value).length >= 12 && new TextEncoder().encode(value).length <= 72
}

export const passwordPolicyMessage = 'Use at least 12 characters and no more than 72 UTF-8 bytes.'
