This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Database Workflow

Schema lives in [lib/db/schema.ts](lib/db/schema.ts). Push schema changes and seed demo data with:

```bash
bun run db:push
bun run db:seed
```

See [CLAUDE.md](CLAUDE.md) for the full project architecture, RBAC rules, i18n conventions, and seeding caveats.

## Getting Started

First, run the development server:

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
