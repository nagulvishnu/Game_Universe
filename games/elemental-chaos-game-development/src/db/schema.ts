import { boolean, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";

// Online account/room data lives on the server (authoritative). Local progression stays in the browser (IndexedDB).
export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 8 }).notNull().unique(),
  name: text("name").notNull(),
  mode: varchar("mode", { length: 16 }).notNull(),
  arena: varchar("arena", { length: 24 }).notNull(),
  hostId: varchar("host_id", { length: 64 }).notNull(),
  maxPlayers: integer("max_players").notNull().default(2),
  scoreLimit: integer("score_limit").notNull().default(10),
  timeLimit: integer("time_limit").notNull().default(300),
  teamMode: boolean("team_mode").notNull().default(false),
  status: varchar("status", { length: 12 }).notNull().default("lobby"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
});

export const roomPlayers = pgTable("room_players", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  clientId: varchar("client_id", { length: 64 }).notNull(),
  name: varchar("name", { length: 24 }).notNull(),
  level: integer("level").notNull().default(1),
  team: integer("team").notNull().default(0),
  ready: boolean("ready").notNull().default(false),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
});
