# F4F — Funding Group Portal

Private web application for managing group monthly savings, member dues, separate late-fee fund, land-lease investments, bank deposits, cash-in-hand holders, rules, and lossless Excel (`.xlsx`) backup/import.

- **Stack:** React 19 + TypeScript + Vite + Lucide SVG Icons + SheetJS (`xlsx`) + Firebase Auth & Cloud Firestore
- **Themes:** 3 built-in color themes (*Emerald*, *Midnight*, *Sunset*) with vector background textures and mobile/desktop responsive layout
- **Hosting:** Static build deployed automatically via GitHub Actions to GitHub Pages
- **Security:** Zero usernames, passwords, or financial records stored in repository code; role-based access (*Super Admin*, period-scoped *Accountant*, and read-only *Member*) enforced in [`firestore.rules`](./firestore.rules)

See **[`SETUP_GUIDE.md`](./SETUP_GUIDE.md)** for one-time Firebase & GitHub Pages deployment steps.
