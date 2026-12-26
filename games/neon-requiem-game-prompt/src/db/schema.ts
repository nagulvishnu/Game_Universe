import { index, pgTable, real, serial, timestamp, varchar } from "drizzle-orm/pg-core";

/** Hall of records: trial times and story completion times. */
export const records = pgTable(
  "records",
  {
    id: serial("id").primaryKey(),
    player: varchar("player", { length: 20 }).notNull(),
    category: varchar("category", { length: 24 }).notNull(),
    value: real("value").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("records_category_value_idx").on(t.category, t.value)],
);
