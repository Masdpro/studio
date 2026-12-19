import { getUserRoles } from '@/lib/roles';
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { deliveryAgents, serviceProviders, users, vendors, verificationCodes, verificationDocuments } from '@/db/schema';
import { deliverPhoneCode, phoneCodesConfigured, sendEmail } from '@/lib/notify';
import { renderEmail } from '@/lib/email-template';

export type DocumentKind = 'business_proof' | 'store_photo' | 'government_id' | 'selfie';

/**
 * Ways a role can be verified. Most roles have one. Shops have two, because many small sellers have
 * no CAC registration (and many sell from home with no shop): a registered business shows its CAC
 * papers and shop, anyone else proves who they are with an ID and the live selfie, like riders do.
 */
export type VerificationRouteId = 'registered' | 'individual' | 'standard';
export type VerificationRoute = { id: VerificationRouteId; label: string; hint: string; documents: DocumentKind[] };

export const VERIFICATION_ROUTES: Record<string, VerificationRoute[]> = {
  vendor: [
    { id: 'individual', label: 'Individual', hint: 'For anyone selling as a person: from home, a stall or online. Show your ID and take the live selfie.', documents: ['government_id', 'selfie'] },
    { id: 'registered', label: 'CAC registered', hint: 'Shops registered with CAC get a "Registered business" badge customers can see.', documents: ['business_proof', 'store_photo'] },
  ],
  delivery_agent: [{ id: 'standard', label: 'ID check', hint: '', documents: ['government_id', 'selfie'] }],
  // Service providers often work in customers' homes, so they prove who they are like delivery agents do.
  provider: [{ id: 'standard', label: 'ID check', hint: '', documents: ['government_id', 'selfie'] }],
};

/** Every document a role may upload (any route). */
export const REQUIRED_DOCUMENTS: Record<string, DocumentKind[]> = Object.fromEntries(
  Object.entries(VERIFICATION_ROUTES).map(([role, routes]) => [role, Array.from(new Set(routes.flatMap((r) => r.documents)))]),
);

/**
 * The route a role is on, from what has been uploaded: a finished route wins (registered first, since
 * it earns the badge), then the route with the most uploads, then the first route.
 */
export function routeFor(role: string, submitted: Set<string>): VerificationRoute {
  const routes = VERIFICATION_ROUTES[role] ?? [];
  const done = (r: VerificationRoute) => r.documents.every((k) => submitted.has(k));
  const count = (r: VerificationRoute) => r.documents.filter((k) => submitted.has(k)).length;
  return routes.find((r) => r.id === 'registered' && done(r)) ?? routes.find(done) ?? [...routes].sort((a, b) => count(b) - count(a))[0] ?? routes[0];
}

/** Shop owners whose approved shop was verified with CAC papers (shown as "Registered business"). */
export function registeredVendorIds(): Set<string> {
  const proofs = new Set(db.select({ userId: verificationDocuments.userId }).from(verificationDocuments).where(eq(verificationDocuments.kind, 'business_proof')).all().map((d) => d.userId));
  const approved = db.select({ id: vendors.id }).from(vendors).where(eq(vendors.approvalStatus, 'approved')).all();
  return new Set(approved.map((v) => v.id).filter((id) => proofs.has(id)));
}

export type TradingRole = 'vendor' | 'delivery_agent' | 'provider';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export const TRADING_ROLES: TradingRole[] = ['vendor', 'delivery_agent', 'provider'];
export const ROLE_LABELS: Record<TradingRole, string> = { vendor: 'Vendor', delivery_agent: 'Delivery agent', provider: 'Service provider' };

const roleTable = (role: TradingRole) => (role === 'vendor' ? vendors : role === 'provider' ? serviceProviders : deliveryAgents);

export function tradingRolesOf(userId: string): TradingRole[] {
  const roles = getUserRoles(userId);
  return TRADING_ROLES.filter((r) => roles.includes(r));
}

/**
 * Approval of one trading role. Each role is approved on its own (stored on its profile), so a
 * vendor who later becomes a delivery agent keeps selling while the agent side waits for review.
 * Old accounts with a role but no profile row fall back to the account's status.
 */
export function roleApproval(userId: string, role: TradingRole): { status: ApprovalStatus; note: string | null } {
  const table = roleTable(role);
  const row = db.select({ status: table.approvalStatus, note: table.approvalNote }).from(table).where(eq(table.id, userId)).get();
  if (row) return { status: row.status, note: row.note };
  const user = db.select({ status: users.approvalStatus, note: users.approvalNote }).from(users).where(eq(users.id, userId)).get();
  return { status: user?.status ?? 'pending', note: user?.note ?? null };
}

/** Sets one role's approval and refreshes the account summary. */
export function setRoleApproval(userId: string, role: TradingRole, status: ApprovalStatus, note: string | null) {
  const table = roleTable(role);
  const res = db.update(table).set({ approvalStatus: status, approvalNote: note }).where(eq(table.id, userId)).run();
  if (res.changes === 0) db.update(users).set({ approvalStatus: status, approvalNote: note }).where(eq(users.id, userId)).run();
  syncAccountApproval(userId);
}

/**
 * users.approval_status is a summary: approved only when every trading role is approved,
 * rejected if any role was sent back, otherwise pending. Accounts without a trading role are left alone.
 */
export function syncAccountApproval(userId: string) {
  const roles = tradingRolesOf(userId);
  if (roles.length === 0) return;
  const each = roles.map((r) => roleApproval(userId, r));
  const rejected = each.find((a) => a.status === 'rejected');
  const status: ApprovalStatus = rejected ? 'rejected' : each.every((a) => a.status === 'approved') ? 'approved' : 'pending';
  db.update(users).set({ approvalStatus: status, approvalNote: rejected?.note ?? null }).where(eq(users.id, userId)).run();
}

/** After new documents arrive, roles that were sent back and need that document go back to the queue. */
export function resubmitRolesNeeding(userId: string, kind: DocumentKind) {
  for (const role of tradingRolesOf(userId)) {
    if ((REQUIRED_DOCUMENTS[role] ?? []).includes(kind) && roleApproval(userId, role).status === 'rejected') setRoleApproval(userId, role, 'pending', null);
  }
}

export function requiredDocumentsFor(userId: string): DocumentKind[] {
  const roles = getUserRoles(userId);
  return Array.from(new Set(roles.flatMap((r) => REQUIRED_DOCUMENTS[r] ?? [])));
}

/**
 * Called when an account adds a vendor / agent profile: records the phone and queues the account
 * for review. The new role's profile starts pending, so it needs its own admin approval even when
 * the account is already approved for another role (which keeps trading meanwhile).
 */
export function startTradingRole(userId: string, phone: unknown, _alreadyTrading?: boolean) {
  const normalized = typeof phone === 'string' ? normalizeNigerianPhone(phone) : null;
  const user = db.select().from(users).where(eq(users.id, userId)).get();
  if (!user || user.role === 'admin') return;
  const patch: Record<string, unknown> = { approvalStatus: 'pending' };
  if (normalized && normalized !== user.phone) { patch.phone = normalized; patch.phoneVerifiedAt = null; }
  db.update(users).set(patch).where(eq(users.id, userId)).run();
  syncAccountApproval(userId);
}

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  business_proof: 'CAC registration certificate (business name or company)',
  store_photo: 'Photo of your shop or stall',
  government_id: 'Government ID (NIN slip, driver\'s licence, voter\'s card or passport)',
  selfie: 'Live selfie check (camera)',
};

const EMAIL_TTL_MS = 30 * 60 * 1000;
const PHONE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 60 * 60 * 1000;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const appUrl = () => process.env.NEXTAUTH_URL ?? 'http://localhost:3000';

/** Accepts 08012345678, 8012345678, 2348012345678 or +2348012345678 and returns +2348012345678, or null. */
export function normalizeNigerianPhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '').replace(/^\+/, '');
  const m = digits.match(/^(?:234|0)?([789][01]\d{8})$/);
  return m ? `+234${m[1]}` : null;
}

function recentCode(userId: string, channel: 'email' | 'phone' | 'password_reset') {
  return db
    .select()
    .from(verificationCodes)
    .where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.channel, channel)))
    .all()
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}

/** Emails the user a fresh 6-digit confirmation code (valid 30 minutes). Returns the code for dev display. */
export async function sendEmailVerification(userId: string): Promise<{ code: string } | { error: string; retryInSeconds: number }> {
  const user = db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) return { error: 'Unknown user.', retryInSeconds: 0 };

  const last = recentCode(userId, 'email');
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { error: 'Please wait a minute before asking for another code.', retryInSeconds: Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime())) / 1000) };
  }
  // Wrong guesses carry over to the next code for an hour, so asking for fresh codes cannot reset the limit.
  const carried = last && Date.now() - last.createdAt.getTime() < HOUR_MS ? last.attempts : 0;

  db.delete(verificationCodes).where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.channel, 'email'))).run();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  db.insert(verificationCodes)
    .values({ id: randomUUID(), userId, channel: 'email', target: user.email, codeHash: sha256(code), attempts: carried, expiresAt: new Date(Date.now() + EMAIL_TTL_MS), createdAt: new Date() })
    .run();

  await sendEmail(
    user.email,
    `${code} is your Closebuy confirmation code`,
    renderEmail({
      greetingName: user.displayName,
      intro: ['Welcome to Closebuy! Enter this code on the confirmation page to activate your account.'],
      code,
      codeNote: 'The code expires in 30 minutes.',
      outro: ["Didn't sign up for Closebuy? You can ignore this email. Never share this code with anyone."],
    }),
  );
  return { code };
}

/**
 * Checks an emailed code for the account with this address. Errors are the same whether
 * or not the address has an account, so this can't be used to discover who has signed up.
 */
export function confirmEmailCode(email: string, code: string): { ok: boolean; error?: string } {
  const generic = 'That code is not right or has expired. Check the latest email or ask for a new code.';
  const user = db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).get();
  if (!user) return { ok: false, error: generic };
  if (user.emailVerifiedAt) return { ok: true };
  const row = recentCode(user.id, 'email');
  if (!row || row.expiresAt.getTime() < Date.now()) return { ok: false, error: generic };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Too many wrong attempts. Wait an hour, then ask for a new code.' };
  if (!safeEqual(row.codeHash, sha256(code.trim()))) {
    db.update(verificationCodes).set({ attempts: row.attempts + 1 }).where(eq(verificationCodes.id, row.id)).run();
    return { ok: false, error: generic };
  }
  db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id)).run();
  db.delete(verificationCodes).where(eq(verificationCodes.id, row.id)).run();
  return { ok: true };
}

/** Marks the email verified from a link sent before the switch to codes (kept so those links still work). */
export function confirmEmailToken(userId: string, token: string): boolean {
  const row = recentCode(userId, 'email');
  if (!row || row.expiresAt.getTime() < Date.now() || !safeEqual(row.codeHash, sha256(token))) return false;
  db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId)).run();
  db.delete(verificationCodes).where(eq(verificationCodes.id, row.id)).run();
  return true;
}

/** Sends a 6-digit code by SMS to the given (already normalised) number. */
export async function sendPhoneCode(userId: string, phone: string): Promise<{ ok: true; devCode: string } | { ok: false; error: string }> {
  const last = recentCode(userId, 'phone');
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false, error: 'Please wait a minute before asking for another code.' };
  }
  const taken = db.select().from(users).where(eq(users.phone, phone)).all()
    .find((u) => u.id !== userId && u.phoneVerifiedAt);
  if (taken) return { ok: false, error: 'That phone number is already verified on another account.' };

  // Wrong guesses carry over to the next code for an hour, so asking for fresh codes cannot reset the limit.
  const carried = last && Date.now() - last.createdAt.getTime() < HOUR_MS ? last.attempts : 0;
  if (carried >= MAX_ATTEMPTS) return { ok: false, error: 'Too many wrong attempts. Try again in an hour.' };

  db.delete(verificationCodes).where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.channel, 'phone'))).run();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  db.insert(verificationCodes)
    .values({ id: randomUUID(), userId, channel: 'phone', target: phone, codeHash: sha256(code), attempts: carried, expiresAt: new Date(Date.now() + PHONE_TTL_MS), createdAt: new Date() })
    .run();
  db.update(users).set({ phone, phoneVerifiedAt: null }).where(eq(users.id, userId)).run();
  await deliverPhoneCode(phone, code);
  return { ok: true, devCode: code };
}

export function confirmPhoneCode(userId: string, code: string): { ok: boolean; error?: string } {
  const row = recentCode(userId, 'phone');
  if (!row || row.expiresAt.getTime() < Date.now()) return { ok: false, error: 'That code has expired. Ask for a new one.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Too many wrong attempts. Ask for a new code.' };
  if (!safeEqual(row.codeHash, sha256(code.trim()))) {
    db.update(verificationCodes).set({ attempts: row.attempts + 1 }).where(eq(verificationCodes.id, row.id)).run();
    return { ok: false, error: 'That code is not right.' };
  }
  db.update(users).set({ phoneVerifiedAt: new Date() }).where(eq(users.id, userId)).run();
  db.delete(verificationCodes).where(eq(verificationCodes.id, row.id)).run();
  return { ok: true };
}

/**
 * Whether vendors / agents must verify their phone by SMS before approval and trading.
 * PHONE_VERIFICATION=on|off forces it; otherwise it switches on by itself once SMS is
 * configured (TERMII_API_KEY plus TERMII_SENDER_ID, or TERMII_OTP_CHANNEL=whatsapp).
 */
export function phoneVerificationRequired(): boolean {
  const flag = process.env.PHONE_VERIFICATION?.toLowerCase();
  if (flag === 'on') return true;
  if (flag === 'off') return false;
  return phoneCodesConfigured();
}

/**
 * Whether a document is locked: it's in, and every role that needs it has been approved. Approved
 * documents can't be swapped (that would change what Closebuy checked); a role that's waiting or was
 * sent back can still replace it.
 */
export function documentLocked(userId: string, kind: DocumentKind): boolean {
  const has = db.select({ id: verificationDocuments.id }).from(verificationDocuments).where(and(eq(verificationDocuments.userId, userId), eq(verificationDocuments.kind, kind))).get();
  if (!has) return false;
  const needing = tradingRolesOf(userId).filter((r) => VERIFICATION_ROUTES[r]?.some((route) => route.documents.includes(kind)));
  return needing.length > 0 && needing.every((r) => roleApproval(userId, r).status === 'approved');
}

export const DOCUMENT_LOCKED_MESSAGE = 'Your verification is approved, so this can’t be changed. If your details have changed, contact support from the chat button.';

export function getVerificationState(userId: string) {
  const user = db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) return null;
  const documents = db.select().from(verificationDocuments).where(eq(verificationDocuments.userId, userId)).all();
  const roles = getUserRoles(userId);
  const required = requiredDocumentsFor(userId);
  const submitted = new Set(documents.map((d) => d.kind));
  const needsReview = roles.includes('vendor') || roles.includes('delivery_agent') || roles.includes('provider');
  const documentsComplete = required.every((k) => submitted.has(k));
  const phoneRequired = phoneVerificationRequired();
  const phoneOk = !phoneRequired || !!user.phoneVerifiedAt;
  const emailVerified = !!user.emailVerifiedAt;
  // `live`: taken with the live camera check instead of uploaded.
  // `locked`: approved, so it can't be replaced any more.
  const docInfo = (kind: DocumentKind) => ({ kind, label: DOCUMENT_LABELS[kind], uploaded: submitted.has(kind), id: documents.find((d) => d.kind === kind)?.id ?? null, live: kind === 'selfie', locked: submitted.has(kind) && documentLocked(userId, kind) });

  // Each trading role has its own documents, review and approval.
  const tradingRoles = tradingRolesOf(userId).map((role) => {
    const approval = roleApproval(userId, role);
    const route = routeFor(role, submitted);
    const roleDocsComplete = route.documents.every((k) => submitted.has(k));
    return {
      role,
      label: ROLE_LABELS[role],
      approvalStatus: approval.status,
      approvalNote: approval.note,
      // The documents of the route in use; `routes` lists every way this role can be verified.
      route: route.id,
      routeLabel: route.label,
      routes: VERIFICATION_ROUTES[role].map((x) => ({ id: x.id, label: x.label, hint: x.hint, documents: x.documents.map(docInfo), complete: x.documents.every((k) => submitted.has(k)) })),
      registered: role === 'vendor' && route.id === 'registered' && roleDocsComplete,
      requiredDocuments: route.documents.map(docInfo),
      documentsComplete: roleDocsComplete,
      readyForReview: emailVerified && phoneOk && roleDocsComplete,
      mayTrade: approval.status === 'approved' && phoneOk,
    };
  });
  const rejected = tradingRoles.find((r) => r.approvalStatus === 'rejected');

  return {
    role: roles.includes('vendor') ? 'vendor' : roles.includes('delivery_agent') ? 'delivery_agent' : roles.includes('provider') ? 'provider' : user.role,
    roles,
    email: user.email,
    emailVerified,
    phone: user.phone,
    phoneVerified: !!user.phoneVerifiedAt,
    phoneRequired,
    needsReview,
    tradingRoles,
    // Account-wide summary (approved only when every role is).
    approvalStatus: !needsReview ? user.approvalStatus : rejected ? 'rejected' : tradingRoles.every((r) => r.approvalStatus === 'approved') ? 'approved' : 'pending',
    approvalNote: rejected?.approvalNote ?? null,
    requiredDocuments: required.map(docInfo),
    // Every role has finished one of its routes.
    documentsComplete: tradingRoles.every((r) => r.documentsComplete) && (tradingRoles.length > 0 || documentsComplete),
    // Everything an admin needs before they can approve every role:
    readyForReview: !needsReview ? true : tradingRoles.every((r) => r.readyForReview),
    // True when the account may trade in at least one role (each role is also checked on its own).
    mayTrade: !needsReview || tradingRoles.some((r) => r.mayTrade),
    // True when every role is cleared.
    fullyApproved: !needsReview || tradingRoles.every((r) => r.mayTrade),
  };
}

/**
 * Returns an error message if this account isn't cleared to trade in `role` yet, otherwise null.
 * Without a role: blocked only when no trading role is cleared.
 */
export function tradingBlockReason(userId: string, role?: TradingRole): string | null {
  const s = getVerificationState(userId);
  if (!s) return 'Account not found.';
  const r = role ? s.tradingRoles.find((t) => t.role === role) : null;
  if (role && !r) return `This account is not registered as a ${ROLE_LABELS[role].toLowerCase()}.`;
  if (r ? r.mayTrade : s.mayTrade) return null;
  const what = r ? `Your ${r.label.toLowerCase()} profile` : 'Your account';
  if ((r ?? s).approvalStatus === 'rejected') return `${what} was not approved. Open Account verification to see why and re-submit.`;
  return `${what} is still being verified. Finish Account verification and wait for admin approval.`;
}

/**
 * Whether this account may add listings: products (vendor) or services (provider). Any registered vendor or provider
 * may, at any stage of verification, so they can set up while they're checked; listings added before approval are
 * saved hidden (see `listingsHidden`). Null when allowed.
 */
export function listingBlockReason(userId: string, role: TradingRole): string | null {
  const s = getVerificationState(userId);
  if (!s) return 'Account not found.';
  if (!s.tradingRoles.some((t) => t.role === role)) return `This account is not registered as a ${ROLE_LABELS[role].toLowerCase()}.`;
  return null;
}

/** True while this role isn't approved yet: its new listings are saved hidden, and hidden ones can't be shown. */
export function listingsHidden(userId: string, role: TradingRole): boolean {
  return tradingBlockReason(userId, role) !== null;
}

/** Why a hidden listing can't be shown to customers yet. */
export const SHOW_BLOCKED_MESSAGE = 'Your listings stay hidden until your account is verified and approved. You can show them to customers after that.';

const RESET_TTL_MS = 60 * 60 * 1000;

/**
 * "Forgot password": emails a one-hour reset link. Says nothing about whether
 * the address has an account; callers always show the same reply.
 */
export async function sendPasswordReset(email: string): Promise<{ link?: string }> {
  const user = db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).get();
  if (!user) return {};
  const last = recentCode(user.id, 'password_reset');
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) return {};

  db.delete(verificationCodes).where(and(eq(verificationCodes.userId, user.id), eq(verificationCodes.channel, 'password_reset'))).run();
  const token = randomBytes(32).toString('hex');
  db.insert(verificationCodes)
    .values({ id: randomUUID(), userId: user.id, channel: 'password_reset', target: user.email, codeHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS), createdAt: new Date() })
    .run();
  const link = `${appUrl()}/auth/reset-password?token=${token}&uid=${encodeURIComponent(user.id)}`;
  await sendEmail(
    user.email,
    'Reset your Closebuy password',
    renderEmail({
      greetingName: user.displayName,
      intro: ['Someone (hopefully you) asked to reset your Closebuy password. Tap the button below within an hour to choose a new one.'],
      button: { label: 'Choose a new password', url: link },
      outro: ["If this wasn't you, ignore this email; your password stays the same."],
    }),
  );
  return { link };
}

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

/**
 * Emails a new admin a link (valid 3 days) to choose their own password. Uses the same
 * one-time-link mechanism as password resets; any earlier unused link stops working.
 */
export async function sendAdminInvite(userId: string, invitedBy: string): Promise<{ link: string } | null> {
  const user = db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) return null;
  db.delete(verificationCodes).where(and(eq(verificationCodes.userId, user.id), eq(verificationCodes.channel, 'password_reset'))).run();
  const token = randomBytes(32).toString('hex');
  db.insert(verificationCodes)
    .values({ id: randomUUID(), userId: user.id, channel: 'password_reset', target: user.email, codeHash: sha256(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS), createdAt: new Date() })
    .run();
  const link = `${appUrl()}/auth/reset-password?token=${token}&uid=${encodeURIComponent(user.id)}&invite=1`;
  await sendEmail(
    user.email,
    "You've been added as a Closebuy admin",
    renderEmail({
      greetingName: user.displayName,
      intro: [`${invitedBy} has added you as an admin on Closebuy. Tap the button below within 3 days to choose your password, then sign in with this email address.`],
      button: { label: 'Set up my admin account', url: link },
      outro: ["If you weren't expecting this, ignore this email."],
    }),
  );
  return { link };
}

/** Sets a new password from a reset link, then signs the account out everywhere. */
export async function resetPasswordWithToken(userId: string, token: string, passwordHash: string): Promise<boolean> {
  const row = recentCode(userId, 'password_reset');
  if (!row || row.expiresAt.getTime() < Date.now() || !safeEqual(row.codeHash, sha256(token))) return false;
  const user = db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) return false;
  db.update(users)
    .set({ passwordHash, passwordSet: true, sessionVersion: (user.sessionVersion ?? 0) + 1, emailVerifiedAt: user.emailVerifiedAt ?? new Date() })
    .where(eq(users.id, userId))
    .run();
  db.delete(verificationCodes).where(eq(verificationCodes.id, row.id)).run();
  await sendEmail(
    user.email,
    'Your Closebuy password was changed',
    renderEmail({
      greetingName: user.displayName,
      intro: ['Your password was just reset and every device was signed out.'],
      outro: ["If this wasn't you, reset it again right away and contact support@cbuyapp.com."],
    }),
  );
  return true;
}
