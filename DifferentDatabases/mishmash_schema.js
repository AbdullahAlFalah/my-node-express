const {
  pgTable,
  pgEnum,
  serial,
  integer,
  smallint,
  varchar,
  text,
  char,
  numeric,
  boolean,
  date,
  timestamp,
  jsonb,
  customType,
  uniqueIndex,
} = require('drizzle-orm/pg-core');
const { sql } = require('drizzle-orm');

const mpaaRatingEnum = pgEnum('mpaa_rating', [
  'G',
  'PG',
  'PG-13',
  'R',
  'NC-17',
]);

const bytea = customType({
  dataType() {
    return 'bytea';
  },
});

const tsvector = customType({
  dataType() {
    return 'tsvector';
  },
});

// --- 7 Migrated Tables ---

const backgroundUpgradesAssets = pgTable('background_upgrades_assets', {
  level: integer('level').notNull(),
  assetName: varchar('assetName').notNull(),
  cdnUrl: varchar('CDN_URL').notNull(),
});

const purchases = pgTable('purchases', {
  purchaseId: serial('purchaseId').primaryKey(),
  userId: integer('userId').notNull(),
  items: jsonb('items').notNull(),
  totalCost: numeric('totalCost').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  status: varchar('status').notNull().default('completed'),
  createdAt: timestamp('createdAt', { withTimezone: true }),
  updatedAt: timestamp('updatedAt', { withTimezone: true }),
});

const rewards = pgTable('rewards', {
  id: serial('id').primaryKey(),
  userId: integer('userId').notNull(),
  rewardCoins: integer('rewardCoins').notNull(),
  totalCoins: integer('totalCoins').notNull().default(0),
  createdAt: timestamp('createdAt', { withTimezone: true }),
});

const userBackgroundUpgrades = pgTable('user_background_upgrades', {
  userId: integer('userId').notNull().unique('user_background_upgrades_userid_key'),
  currentLevel: integer('currentLevel').notNull().default(0),
  ownedLevels: integer('ownedLevels'),
  upgradedAt: timestamp('upgradedAt', { withTimezone: true }),
});

const userPushTokens = pgTable('user_push_tokens', {
  userId: integer('userId').notNull().unique('user_push_tokens_userid_key'),
  email: varchar('email'),
  expoPushToken: varchar('expoPushToken'),
  updatedAt: timestamp('updatedAt', { withTimezone: true }),
});

const users = pgTable('users', {
  idUsers: serial('idUsers').primaryKey(),
  username: varchar('username').notNull(),
  email: varchar('email').notNull(),
  password: varchar('password').notNull(),
}, (table) => [
  // Case-insensitive uniqueness, matching MySQL's default collation behavior
  uniqueIndex('users_email_lower_key').on(sql`lower(${table.email})`),
]);

const wallets = pgTable('wallets', {
  userWalletId: serial('userWalletId').primaryKey(),
  userId: integer('userId').notNull().unique('wallets_userid_key'),
  balance: numeric('balance').notNull().default('0.00'),
  currency: varchar('currency').notNull().default('USD'),
  status: varchar('status').notNull().default('active'),
  createdAt: timestamp('createdAt', { withTimezone: true }),
  updatedAt: timestamp('updatedAt', { withTimezone: true }),
});

// --- Existing Pagila Tables (without monthly payment partitions) ---

const actor = pgTable('actor', {
  actorId: serial('actor_id').primaryKey(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const address = pgTable('address', {
  addressId: serial('address_id').primaryKey(),
  address: text('address').notNull(),
  address2: text('address2'),
  district: text('district').notNull(),
  cityId: smallint('city_id').notNull(),
  postalCode: text('postal_code'),
  phone: text('phone').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const category = pgTable('category', {
  categoryId: serial('category_id').primaryKey(),
  name: text('name').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const city = pgTable('city', {
  cityId: serial('city_id').primaryKey(),
  city: text('city').notNull(),
  countryId: smallint('country_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const country = pgTable('country', {
  countryId: serial('country_id').primaryKey(),
  country: text('country').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const customer = pgTable('customer', {
  customerId: serial('customer_id').primaryKey(),
  storeId: smallint('store_id').notNull(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email'),
  addressId: smallint('address_id').notNull(),
  activebool: boolean('activebool').notNull().default(true),
  createDate: date('create_date').notNull().defaultNow(),
  lastUpdate: timestamp('last_update', { withTimezone: true }).defaultNow(),
  active: integer('active'),
});

const film = pgTable('film', {
  filmId: serial('film_id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  releaseYear: integer('release_year'),
  languageId: smallint('language_id').notNull(),
  originalLanguageId: smallint('original_language_id'),
  rentalDuration: smallint('rental_duration').notNull().default(3),
  rentalRate: numeric('rental_rate', { precision: 4, scale: 2 })
    .notNull()
    .default('4.99'),
  length: smallint('length'),
  replacementCost: numeric('replacement_cost', { precision: 5, scale: 2 })
    .notNull()
    .default('19.99'),
  rating: mpaaRatingEnum('rating').default('G'),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
  specialFeatures: text('special_features').array(),
  fulltext: tsvector('fulltext').notNull(),
});

const filmActor = pgTable('film_actor', {
  actorId: smallint('actor_id').notNull(),
  filmId: smallint('film_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const filmCategory = pgTable('film_category', {
  filmId: smallint('film_id').notNull(),
  categoryId: smallint('category_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const inventory = pgTable('inventory', {
  inventoryId: serial('inventory_id').primaryKey(),
  filmId: smallint('film_id').notNull(),
  storeId: smallint('store_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const language = pgTable('language', {
  languageId: serial('language_id').primaryKey(),
  name: char('name', { length: 20 }).notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const payment = pgTable('payment', {
  paymentId: serial('payment_id').primaryKey(),
  customerId: smallint('customer_id').notNull(),
  staffId: smallint('staff_id').notNull(),
  rentalId: integer('rental_id').notNull(),
  amount: numeric('amount', { precision: 5, scale: 2 }).notNull(),
  paymentDate: timestamp('payment_date', { withTimezone: true }).notNull(),
});

const rental = pgTable('rental', {
  rentalId: serial('rental_id').primaryKey(),
  rentalDate: timestamp('rental_date', { withTimezone: true }).notNull(),
  inventoryId: integer('inventory_id').notNull(),
  customerId: smallint('customer_id').notNull(),
  returnDate: timestamp('return_date', { withTimezone: true }),
  staffId: smallint('staff_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

const staff = pgTable('staff', {
  staffId: serial('staff_id').primaryKey(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  addressId: smallint('address_id').notNull(),
  email: text('email'),
  storeId: smallint('store_id').notNull(),
  active: boolean('active').notNull().default(true),
  username: text('username').notNull(),
  password: text('password'),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
  picture: bytea('picture'),
});

const store = pgTable('store', {
  storeId: serial('store_id').primaryKey(),
  managerStaffId: smallint('manager_staff_id').notNull(),
  addressId: smallint('address_id').notNull(),
  lastUpdate: timestamp('last_update', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

module.exports = {
  mpaaRatingEnum,
  backgroundUpgradesAssets,
  purchases,
  rewards,
  userBackgroundUpgrades,
  userPushTokens,
  users,
  wallets,
  actor,
  address,
  category,
  city,
  country,
  customer,
  film,
  filmActor,
  filmCategory,
  inventory,
  language,
  payment,
  rental,
  staff,
  store,
};
