export const schemaV1 = `
 CREATE TABLE IF NOT EXISTS items (
 code TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
 name TEXT NOT NULL,
 category TEXT NOT NULL,
 variant TEXT NOT NULL,
 priceCents INTEGER NOT NULL CHECK(priceCents>=0)
 );`;
