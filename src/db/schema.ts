// Drizzle ORM schema — this file is the single source of truth for the
// database structure. Run `npm run db:push` after changing it to apply
// the change to dev.db (see package.json).

import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  // False for accounts made with Google/Apple until the person sets a password (Forgot password or Profile):
  // they can set one, or delete the account, without entering a current password.
  passwordSet: integer('password_set', { mode: 'boolean' }).notNull().default(true),
  role: text('role', { enum: ['customer', 'vendor', 'delivery_agent', 'provider', 'admin'] }).notNull(),
  displayName: text('display_name'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  emailVerifiedAt: integer('email_verified_at', { mode: 'timestamp' }),
  phone: text('phone'), // E.164, e.g. +2348012345678
  phoneVerifiedAt: integer('phone_verified_at', { mode: 'timestamp' }),
  // Vendors and delivery agents start 'pending' until an admin reviews their documents.
  approvalStatus: text('approval_status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('approved'),
  approvalNote: text('approval_note'),
  address: text('address'), // customer's own delivery address, edited from the profile
  sessionVersion: integer('session_version').notNull().default(0), // bumped on password change/reset to sign out every device
  suspendedAt: integer('suspended_at', { mode: 'timestamp' }), // set by an admin: can't sign in, shop hidden
  suspendedReason: text('suspended_reason'),
  // The company's owner account: the only admin that can add or remove other admins.
  isSuperAdmin: integer('is_super_admin', { mode: 'boolean' }).notNull().default(false),
});

// One-time email links and phone codes. Only a hash of the secret is stored.
export const verificationCodes = sqliteTable('verification_codes', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  channel: text('channel', { enum: ['email', 'phone', 'password_reset', 'login'] }).notNull(), // login: the website's PIN sign-in code
  target: text('target').notNull(), // the email address or phone number being verified
  codeHash: text('code_hash').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ID / business documents. Files are stored privately (see src/lib/uploads.ts) and only
// the owner and admins can open them.
export const verificationDocuments = sqliteTable('verification_documents', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  kind: text('kind', { enum: ['business_proof', 'store_photo', 'government_id', 'selfie'] }).notNull(),
  fileName: text('file_name').notNull(), // name on disk inside the private folder
  contentType: text('content_type').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Live selfie checks for delivery agents. The server picks the random moves (turn, nod, open
// mouth, blink); the browser watches the camera and sends one photo per move. A passed check
// becomes the agent's "selfie" document; the move photos stay for the admin to review.
export const livenessChecks = sqliteTable('liveness_checks', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  steps: text('steps').notNull(), // JSON array of move names, in the order asked
  status: text('status', { enum: ['started', 'passed'] }).notNull().default('started'),
  frames: text('frames'), // JSON array of private file names: [straight-on photo, one per move]
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
});

export const markets = sqliteTable('markets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  locationTag: text('location_tag').notNull(),
  imageUrl: text('image_url').notNull(),
  aiHint: text('ai_hint'),
  isTrending: integer('is_trending', { mode: 'boolean' }).default(false),
});

export const vendors = sqliteTable('vendors', {
  id: text('id').primaryKey(), // matches users.id for the vendor's account
  businessName: text('business_name').notNull(),
  contactEmail: text('contact_email').notNull(),
  phone: text('phone').notNull(),
  streetAddress: text('street_address').notNull(),
  city: text('city').notNull(),
  country: text('country').notNull(),
  locationTag: text('location_tag'),
  marketId: text('market_id'), // which local market this vendor's stall belongs to, if any
  latitude: real('latitude'),
  longitude: real('longitude'),
  operatingHours: text('operating_hours'),
  status: text('status', { enum: ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] }).default('Open'),
  externalStoreUrl: text('external_store_url'),
  imageUrl: text('image_url'), // store photo/logo, uploaded by an admin
  slug: text('slug'), // custom link: /s/<slug>
  profileManaged: integer('profile_managed', { mode: 'boolean' }).default(false),
  businessType: text('business_type'), // id from src/lib/product-catalog.ts, chosen in Quick add
  // Each trading role is approved on its own: a new role starts pending even if the account
  // already trades in another role. users.approval_status is the summary across roles.
  approvalStatus: text('approval_status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  approvalNote: text('approval_note'),
});

export const deliveryAgents = sqliteTable('delivery_agents', {
  id: text('id').primaryKey(), // matches users.id for the agent's account
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  streetAddress: text('street_address').notNull(),
  city: text('city').notNull(),
  country: text('country').notNull(),
  vehicleDetails: text('vehicle_details'),
  imageUrl: text('image_url'), // profile photo, uploaded by an admin
  profileManaged: integer('profile_managed', { mode: 'boolean' }).default(false),
  // Each trading role is approved on its own: a new role starts pending even if the account
  // already trades in another role. users.approval_status is the summary across roles.
  approvalStatus: text('approval_status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  approvalNote: text('approval_note'),
});

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  vendorId: text('vendor_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  price: real('price').notNull(),
  discountPrice: real('discount_price'),
  imageUrl: text('image_url').notNull(),
  category: text('category'),
  aiHint: text('ai_hint'),
  isAwoof: integer('is_awoof', { mode: 'boolean' }).default(false),
  branchId: text('branch_id'), // set when the product belongs to one branch only
  galleryJson: text('gallery_json'), // JSON array of extra photo URLs (the main one is imageUrl)
  videoUrl: text('video_url'),
  colorsJson: text('colors_json'), // JSON array of colour choices
  sizesJson: text('sizes_json'), // JSON array of size choices
  stock: integer('stock'), // units left in total (sum of stock_levels); NULL = not tracked (always available)
  paused: integer('paused', { mode: 'boolean' }).notNull().default(false), // hidden from shoppers without deleting it
  lowStockAt: integer('low_stock_at'), // the vendor is alerted when total stock falls to this (NULL = default of 5)
});

/**
 * Stock counts. A tracked product has one or more rows here; products.stock is their total.
 * location is 'main' (the vendor's main address) or a branch id. colour and size are '' when the
 * product isn't counted separately by that option.
 */
export const stockLevels = sqliteTable('stock_levels', {
  productId: text('product_id').notNull(),
  location: text('location').notNull(),
  color: text('color').notNull().default(''),
  size: text('size').notNull().default(''),
  quantity: integer('quantity').notNull(),
}, (t) => [primaryKey({ columns: [t.productId, t.location, t.color, t.size] })]);

/** Every change to a stock count, newest last: orders, cancellations and the vendor's own edits. */
export const stockMovements = sqliteTable('stock_movements', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  location: text('location').notNull(),
  color: text('color').notNull().default(''),
  size: text('size').notNull().default(''),
  change: integer('change').notNull(), // + added, - taken
  quantityAfter: integer('quantity_after').notNull(),
  reason: text('reason', { enum: ['order', 'cancelled', 'adjusted', 'counted', 'sold_out'] }).notNull(),
  orderId: text('order_id'),
  userId: text('user_id'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => [index('stock_movements_product_idx').on(t.productId, t.createdAt)]);

export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').notNull(),
  vendorId: text('vendor_id').notNull(),
  itemsJson: text('items_json').notNull(), // serialized CartItem[]
  totalAmount: real('total_amount').notNull(),
  status: text('status').notNull(),
  pickupAddress: text('pickup_address').notNull(),
  deliveryAddress: text('delivery_address').notNull(),
  deliveryFee: real('delivery_fee').notNull(),
  estimatedDistance: text('estimated_distance'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  deliveryAgentId: text('delivery_agent_id'),
  deliveryPreference: text('delivery_preference', { enum: ['delivery', 'pickup'] }).notNull(),
  agentLatitude: real('agent_latitude'),
  agentLongitude: real('agent_longitude'),
  agentLocationUpdatedAt: integer('agent_location_updated_at', { mode: 'timestamp' }),
  branchId: text('branch_id'), // which vendor branch the order is collected from (null = main address)
  deliveryCode: text('delivery_code'), // 4 digits the customer gives the agent after checking the goods
  deliveryCodeAttempts: integer('delivery_code_attempts').notNull().default(0),
});

/** A customer's thumbs up/down (and comment) on the shop or the rider after a completed order: one of each per order. */
export const reviews = sqliteTable(
  'reviews',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id').notNull(), // the order, or for a professional ('provider') the booking
    reviewerId: text('reviewer_id').notNull(),
    revieweeType: text('reviewee_type', { enum: ['vendor', 'delivery_agent', 'provider'] }).notNull(),
    revieweeId: text('reviewee_id').notNull(),
    rating: text('rating', { enum: ['positive', 'negative'] }).notNull(),
    comment: text('comment'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  },
  (t) => [uniqueIndex('reviews_order_type_idx').on(t.orderId, t.revieweeType), index('reviews_reviewee_idx').on(t.revieweeType, t.revieweeId)],
);

export const errandRequests = sqliteTable('errand_requests', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').notNull(),
  itemsDescription: text('items_description').notNull(),
  preferredStore: text('preferred_store'),
  deliveryAddress: text('delivery_address').notNull(),
  status: text('status').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  assignedAgentId: text('assigned_agent_id'),
  acceptedQuoteId: text('accepted_quote_id'),
  estimatedTotalItemCost: real('estimated_total_item_cost'),
  finalTotalItemCost: real('final_total_item_cost'),
  deliveryFee: real('delivery_fee'),
  finalTotalCost: real('final_total_cost'),
});

export const errandQuotes = sqliteTable('errand_quotes', {
  id: text('id').primaryKey(),
  errandRequestId: text('errand_request_id').notNull(),
  agentId: text('agent_id').notNull(),
  estimatedItemCost: real('estimated_item_cost').notNull(),
  deliveryFee: real('delivery_fee').notNull(),
  totalEstimatedCost: real('total_estimated_cost').notNull(),
  agentNotes: text('agent_notes'),
  status: text('status').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  message: text('message').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  read: integer('read', { mode: 'boolean' }).default(false),
  link: text('link'),
  iconName: text('icon_name'),
  category: text('category', { enum: ['Transaction', 'Activity', 'Promotion'] }),
});

export const wallets = sqliteTable('wallets', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().unique(),
  balance: real('balance').notNull().default(0),
  currency: text('currency').notNull().default('NGN'),
});

// One row per Paystack transaction we initialize. Lets the verify step be
// idempotent (Paystack's redirect can fire more than once for one payment)
// and gives an audit trail of what was actually paid for.
export const paymentTransactions = sqliteTable('payment_transactions', {
  id: text('id').primaryKey(), // the Paystack transaction reference
  userId: text('user_id').notNull(),
  purpose: text('purpose', { enum: ['wallet_funding'] }).notNull(),
  amount: real('amount').notNull(), // Naira
  status: text('status', { enum: ['pending', 'success', 'failed'] }).notNull().default('pending'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
});

// First-party usage events (page views, searches, add-to-cart, checkout…).
// Written by POST /api/events and read by the admin analytics dashboard.
export const analyticsEvents = sqliteTable('analytics_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  sessionId: text('session_id').notNull(), // anonymous per-browser-tab id
  userId: text('user_id'),
  path: text('path'),
  productId: text('product_id'),
  vendorId: text('vendor_id'),
  term: text('term'), // search text
  demo: integer('demo', { mode: 'boolean' }).notNull().default(false), // generated by seed-analytics
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Extra locations of a vendor brand. The vendor's own address (in `vendors`) is
// its main branch; rows here are additional branches sharing the same catalogue.
export const vendorBranches = sqliteTable('vendor_branches', {
  id: text('id').primaryKey(),
  vendorId: text('vendor_id').notNull(),
  name: text('name').notNull(), // e.g. "Wuse 2 branch"
  streetAddress: text('street_address').notNull(),
  city: text('city').notNull(),
  country: text('country').notNull(),
  locationTag: text('location_tag'),
  marketId: text('market_id'),
  latitude: real('latitude'),
  longitude: real('longitude'),
  phone: text('phone'),
  operatingHours: text('operating_hours'),
  status: text('status', { enum: ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] }).default('Open'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  imageUrl: text('image_url'), // storefront photo
  accountUserId: text('account_user_id'), // the branch's own login (a customer account)
});

// Every change to a wallet balance, newest last. `id` is a deterministic key per event
// (e.g. "sale:<orderId>") so the same event can never be applied twice.
export const walletTransactions = sqliteTable('wallet_transactions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  type: text('type', {
    enum: ['funding', 'purchase', 'refund', 'sale', 'delivery_earning', 'earning_reversal', 'withdrawal', 'withdrawal_reversal', 'adjustment'],
  }).notNull(),
  amount: real('amount').notNull(), // Naira: positive = money in, negative = money out
  balanceAfter: real('balance_after').notNull(),
  fee: real('fee'), // Closebuy service fee kept from a sale, or the transfer fee on a withdrawal
  orderId: text('order_id'),
  description: text('description').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});

// Where a vendor's / agent's withdrawals are paid. Verified with Paystack before saving.
export const bankAccounts = sqliteTable('bank_accounts', {
  userId: text('user_id').primaryKey(),
  bankCode: text('bank_code').notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  accountName: text('account_name').notNull(),
  recipientCode: text('recipient_code').notNull(), // Paystack transfer recipient
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

// One row per payout to a bank account (a Paystack transfer).
export const withdrawals = sqliteTable('withdrawals', {
  id: text('id').primaryKey(), // our transfer reference, sent to Paystack
  userId: text('user_id').notNull(),
  amount: real('amount').notNull(), // taken from the wallet
  fee: real('fee').notNull(), // transfer fee
  net: real('net').notNull(), // sent to the bank
  // awaiting_approval → (admin approves) → awaiting_otp → (admin enters Paystack OTP) → pending → success | failed | reversed;
  // or rejected by an admin. Failed / reversed / rejected ones are refunded to the wallet.
  status: text('status', { enum: ['awaiting_approval', 'awaiting_otp', 'pending', 'success', 'failed', 'reversed', 'rejected'] }).notNull().default('awaiting_approval'),
  transferCode: text('transfer_code'),
  failureReason: text('failure_reason'),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  accountName: text('account_name').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
});

// Suggested prices for the Quick add product list (one per catalog product name). Refreshed every
// quarter from current Nigerian online prices and what Closebuy shops charge; see catalog-prices.ts.
export const catalogPrices = sqliteTable('catalog_prices', {
  nameKey: text('name_key').primaryKey(), // lower-cased product name
  name: text('name').notNull(),
  price: real('price').notNull(),
  // Where the price came from: online (search), closebuy (other shops), checked (hand-checked on
  // Chowdeck/Glovo/Shoprite listings) or estimate (a starting figure until the search replaces it).
  source: text('source', { enum: ['online', 'closebuy', 'checked', 'estimate'] }).notNull().default('online'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

// When each background job last ran (e.g. the quarterly price update).
export const jobRuns = sqliteTable('job_runs', {
  name: text('name').primaryKey(),
  lastRunAt: integer('last_run_at', { mode: 'timestamp' }).notNull(),
  note: text('note'),
});

// Problems worth an admin's attention (failed payments checks, SMS/email that didn't send, background
// jobs that failed, unexpected server errors). Shown on /admin/system; kept for 30 days.
export const systemEvents = sqliteTable(
  'system_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    at: integer('at', { mode: 'timestamp' }).notNull(),
    level: text('level', { enum: ['warn', 'error'] }).notNull(),
    area: text('area').notNull(), // payments | sms | email | jobs | stock | security | app
    message: text('message').notNull(),
    details: text('details'), // JSON, trimmed
    requestId: text('request_id'),
  },
  (t) => [index('system_events_at_idx').on(t.at)],
);

// ---- Services (booked, not bought) ----

// A service a vendor offers: booked for a time slot, paid upfront and held until the job is done.
// A service business: someone who is booked (a barber, a tailor, a cleaner), separate from a product store.
// One login can own a store (vendors) and a service business (here); both use the account's id.
export const serviceProviders = sqliteTable(
  'service_providers',
  {
    id: text('id').primaryKey(), // matches users.id for the provider's account
    businessName: text('business_name').notNull(),
    slug: text('slug').notNull(), // public link: /services/p/<slug>
    category: text('category').notNull(), // id from src/lib/service-categories.ts
    tagline: text('tagline'),
    about: text('about'),
    contactEmail: text('contact_email').notNull(),
    phone: text('phone').notNull(),
    streetAddress: text('street_address').notNull(),
    area: text('area').notNull(), // neighbourhood shown to customers, e.g. "Lekki Phase 1"
    city: text('city').notNull(),
    country: text('country').notNull().default('Nigeria'),
    imageUrl: text('image_url'),
    since: integer('since'), // year started
    // Map pin (from the address, or dropped by the owner): distance and "Nearby" for customers.
    latitude: real('latitude'),
    longitude: real('longitude'),
    // Approved on its own, like vendors and delivery agents.
    approvalStatus: text('approval_status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
    approvalNote: text('approval_note'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [uniqueIndex('service_providers_slug_idx').on(t.slug)],
);

export const services = sqliteTable(
  'services',
  {
    id: text('id').primaryKey(),
    providerId: text('provider_id').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    price: real('price').notNull(), // Naira
    priceFrom: integer('price_from', { mode: 'boolean' }).notNull().default(false), // shown as "from ₦X"
    durationMin: integer('duration_min').notNull(),
    location: text('location', { enum: ['shop', 'home', 'either'] }).notNull().default('shop'),
    callOutFee: real('call_out_fee'), // added when done at the customer's place
    deposit: integer('deposit', { mode: 'boolean' }).notNull().default(false), // 40% when booking, the rest at the end of the job
    paused: integer('paused', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('services_provider_idx').on(t.providerId)],
);

// Photos of past work for one service, so customers see the kind of job they're booking.
export const servicePortfolio = sqliteTable(
  'service_portfolio',
  {
    id: text('id').primaryKey(),
    serviceId: text('service_id').notNull(),
    providerId: text('provider_id').notNull(),
    imageUrl: text('image_url').notNull(),
    caption: text('caption'),
    position: integer('position').notNull().default(0),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('service_portfolio_service_idx').on(t.serviceId)],
);

// When a provider takes bookings. Hours are Lagos time, as JSON: { "1": [["09:00","13:00"],["14:00","18:00"]], ... } (0 = Sunday).
export const serviceSettings = sqliteTable('service_settings', {
  providerId: text('provider_id').primaryKey(),
  weeklyHours: text('weekly_hours').notNull(),
  capacity: integer('capacity').notNull().default(1), // customers served at the same time
  instantBooking: integer('instant_booking', { mode: 'boolean' }).notNull().default(true),
  daysOff: text('days_off').notNull().default('[]'), // JSON list of "YYYY-MM-DD"
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const bookings = sqliteTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    serviceId: text('service_id').notNull(),
    providerId: text('provider_id').notNull(),
    customerId: text('customer_id').notNull(),
    serviceName: text('service_name').notNull(),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
    location: text('location', { enum: ['shop', 'home'] }).notNull(),
    address: text('address'), // where to go, for a home visit
    note: text('note'),
    price: real('price').notNull(),
    callOutFee: real('call_out_fee').notNull().default(0),
    total: real('total').notNull(),
    paid: real('paid').notNull().default(0), // taken from the wallet so far (less than total with a deposit, 0 while a repeat session is unpaid)
    deposit: integer('deposit', { mode: 'boolean' }).notNull().default(false),
    seriesId: text('series_id'), // repeat bookings share this (the first booking's id)
    payReminded: integer('pay_reminded', { mode: 'boolean' }).notNull().default(false),
    status: text('status').notNull(),
    respondBy: integer('respond_by', { mode: 'timestamp_ms' }), // a request lapses after this
    completionCode: text('completion_code').notNull(),
    codeAttempts: integer('code_attempts').notNull().default(0),
    movedByProvider: integer('moved_by_provider', { mode: 'boolean' }).notNull().default(false),
    remindedDay: integer('reminded_day', { mode: 'boolean' }).notNull().default(false),
    remindedHour: integer('reminded_hour', { mode: 'boolean' }).notNull().default(false),
    cancelledBy: text('cancelled_by'),
    cancelReason: text('cancel_reason'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('bookings_provider_time_idx').on(t.providerId, t.startsAt), index('bookings_customer_idx').on(t.customerId), index('bookings_status_idx').on(t.status), index('bookings_series_idx').on(t.seriesId)],
);

/** A customer and a professional talking, before or after booking (one thread per pair). */
export const conversations = sqliteTable(
  'conversations',
  {
    id: text('id').primaryKey(),
    customerId: text('customer_id').notNull(),
    providerId: text('provider_id').notNull(),
    lastMessageAt: integer('last_message_at', { mode: 'timestamp_ms' }).notNull(),
    customerReadAt: integer('customer_read_at', { mode: 'timestamp_ms' }),
    providerReadAt: integer('provider_read_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [uniqueIndex('conversations_pair_idx').on(t.customerId, t.providerId), index('conversations_provider_idx').on(t.providerId, t.lastMessageAt)],
);

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id').notNull(),
    senderId: text('sender_id').notNull(),
    body: text('body').notNull(),
    bookingId: text('booking_id'), // sent from a booking, so both see which one it's about
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('messages_conversation_idx').on(t.conversationId, t.createdAt)],
);

/** Help & support: a customer asks for a person; Closebuy's team answers from the admin support inbox. */
export const supportTickets = sqliteTable(
  'support_tickets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
    lastMessageAt: integer('last_message_at', { mode: 'timestamp_ms' }).notNull(),
    userReadAt: integer('user_read_at', { mode: 'timestamp_ms' }),
    adminReadAt: integer('admin_read_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('support_tickets_user_idx').on(t.userId, t.lastMessageAt), index('support_tickets_status_idx').on(t.status, t.lastMessageAt)],
);

export const supportMessages = sqliteTable(
  'support_messages',
  {
    id: text('id').primaryKey(),
    ticketId: text('ticket_id').notNull(),
    sender: text('sender', { enum: ['user', 'admin', 'ai'] }).notNull(),
    senderId: text('sender_id'), // the admin who answered (null for the customer's own and the assistant's lines)
    body: text('body').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('support_messages_ticket_idx').on(t.ticketId, t.createdAt)],
);

/** Each signed-in customer's cart, so it is the same on the website and the phone app. */
export const carts = sqliteTable('carts', {
  userId: text('user_id').primaryKey(),
  items: text('items').notNull().default('[]'), // JSON list of cart lines
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

/** Phones signed in to the Closebuy app that can receive push notifications (Expo push tokens). */
export const pushTokens = sqliteTable(
  'push_tokens',
  {
    token: text('token').primaryKey(),
    userId: text('user_id').notNull(),
    platform: text('platform', { enum: ['ios', 'android'] }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('push_tokens_user_idx').on(t.userId)],
);

/** The account's 4-digit sign-in PIN (one for the account; used on phones that have signed in fully once). */
export const accountPins = sqliteTable('account_pins', {
  userId: text('user_id').primaryKey(),
  pinHash: text('pin_hash').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

/**
 * Phones and browsers where the account has signed in fully (password, Google, Apple). Only these can sign
 * in with the PIN: a stolen PIN is useless anywhere else. A phone is dropped after 5 wrong PINs, and all are dropped
 * when the account's sessions are reset (password change or reset).
 */
export const trustedDevices = sqliteTable(
  'trusted_devices',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    deviceKeyHash: text('device_key_hash').notNull(), // sha256 of the phone's secret device key
    sessionVersion: integer('session_version').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
  },
  (t) => [uniqueIndex('trusted_devices_user_device_idx').on(t.userId, t.deviceKeyHash)],
);
