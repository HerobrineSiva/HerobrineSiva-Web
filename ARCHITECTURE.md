# Project Structure

- `src/app`: App Router pages and layouts.
- `src/components/site-shell`: Global navigation and page-container components.
- `src/components/ui`: Shared, shadcn-style UI primitives such as surfaces.
- `src/features`: Domain-specific modules; the homepage composition and preview data live in `landing`, achievement types/data/cards/details in `achievements`, certificate types/data/cards/details in `certificates`, project types/data/cards/detail views in `projects`, the real profile experience in `profile`, and unfinished routes in `sections`.
- `src/hooks`: Shared React hooks.
- `src/lib`: Shared utilities and framework integrations.
- `src/models`: Domain data models.
- `src/services`: External service adapters.
- `src/types`: Shared TypeScript types.
- `src/app/globals.css`: Theme tokens and global presentation styles.

Keep route composition in `app` and feature behavior in its owning feature module. The root layout owns the global shell; `/profile` renders the profile feature, `/projects` and `/projects/[slug]` use the project feature, `/achievements` and `/achievements/[slug]` use the achievements feature, and `/certificates` plus `/certificates/[slug]` use the certificates feature. Homepage achievements and certificates are limited to public, verified records explicitly marked featured. `/[section]` resolves remaining known navigation and homepage-preview slugs to an unfinished state.