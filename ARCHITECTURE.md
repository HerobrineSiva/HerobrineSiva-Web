# Project Structure

- `src/app`: App Router pages and layouts.
- `src/components/site-shell`: Global navigation and page-container components.
- `src/components/ui`: Shared, shadcn-style UI primitives such as surfaces.
- `src/features`: Domain-specific modules; authentication types, server provider boundary, authorization helpers, actions, and entry UI live in `auth`; the homepage composition and preview data live in `landing`, achievement types/data/cards/details in `achievements`, certificate types/data/cards/details in `certificates`, project types/data/detail views in `projects`, verified skill types/data/archive/details in `skills`, the real profile experience in `profile`, and unfinished routes in `sections`.
- `src/hooks`: Shared React hooks.
- `src/lib`: Shared utilities and framework integrations.
- `src/models`: Domain data models.
- `src/services`: External service adapters.
- `src/types`: Shared TypeScript types.
- `src/app/globals.css`: Theme tokens and global presentation styles.

Keep route composition in `app` and feature behavior in its owning feature module. The root layout owns the global shell; `/profile` renders the profile feature, `/projects` and `/projects/[slug]` use the project feature, `/achievements` and `/achievements/[slug]` use the achievements feature, `/certificates` plus `/certificates/[slug]` use the certificates feature, and `/skills` plus `/skills/[slug]` use the skills feature. `/admin` is request-rendered and calls the server-only `requireAdmin` guard; `/auth/sign-in` and `/auth/access-denied` provide public access states. The provider is deliberately unconfigured until a real server-side provider is selected. Every future admin data access and mutation must call the server authorization boundary and enforce database RLS when the database layer is introduced. Homepage achievements and certificates, and any future featured-skill display, are limited to public, verified records explicitly marked featured. `/[section]` resolves remaining known navigation and homepage-preview slugs to an unfinished state.

Skills remain unpublished until verified and public, and featured display requires a separate explicit opt-in. A future authentication provider must create, verify, and revoke sessions server-side using secure HttpOnly cookies; provider and service credentials must never enter client bundles.