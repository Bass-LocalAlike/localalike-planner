/** Only an authenticated Google profile may be passed here, never request JSON. */
export function verifiedGoogleEmail(profile: {email?: unknown; email_verified?: unknown; hd?: unknown}): string | null {
 if (profile.email_verified !== true || typeof profile.email !== 'string') return null;
 const email=profile.email.trim().toLowerCase();
 if (!/^[^\s@]+@[^\s@]+$/.test(email)) return null;
 // Google is authoritative for Gmail and hosted Workspace domains, not arbitrary
 // third-party addresses whose ownership may have changed since verification.
 const domain=email.split('@')[1];
 if (domain !== 'gmail.com' && (typeof profile.hd !== 'string' || profile.hd.toLowerCase() !== domain)) return null;
 return email;
}
export function safeAuthReturn(value: string | null): string {
 if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
 try { const u=new URL(value,'https://planner.invalid');
  if(u.origin!=='https://planner.invalid' || /^\/(api\/auth|sign-in|signin-with-chatgpt|signout-with-chatgpt)(\/|$)/.test(u.pathname)) return '/';
  return u.pathname+u.search+u.hash;
 } catch { return '/'; }
}
