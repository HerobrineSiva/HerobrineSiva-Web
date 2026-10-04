# Project Structure

- `src/app`: App Router pages and layouts.
- `src/components/site-shell`: Global navigation and page-container components.
- `src/components/ui`: Shared, shadcn-style UI primitives such as surfaces.
- `src/features`: Domain-specific modules; the identity screen lives in `landing`, with explicit unfinished routes in `sections`.
- `src/hooks`: Shared React hooks.
- `src/lib`: Shared utilities and framework integrations.
- `src/models`: Domain data models.
- `src/services`: External service adapters.
- `src/types`: Shared TypeScript types.
- `src/app/globals.css`: Theme tokens and global presentation styles.

Keep route composition in `app` and feature behavior in its owning feature module. The root layout owns the global shell; `/[section]` only resolves known navigation slugs to an unfinished state.