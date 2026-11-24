// Prisma ORM 7 CLI configuration.
// Assumes the following are installed: npm install --save-dev prisma dotenv
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Prisma 7 removed `directUrl` from the schema: every CLI command that talks to the
    // database (migrate, db push, studio, ...) uses this URL. We point it at DIRECT_URL so
    // migrations always run over the direct (non-pooled) connection, per AGENTS.md.
    // Read via process.env (not `env()`) so config-only commands like `prisma generate`
    // still work in environments where the variable is not set.
    url: process.env["DIRECT_URL"],
  },
});
