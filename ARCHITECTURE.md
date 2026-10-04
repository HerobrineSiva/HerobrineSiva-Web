# Project Structure

- `src/app`: App Router pages and layouts.
- `src/components/ui`: Shared, shadcn-style UI primitives.
- `src/features`: Domain-specific modules; the initial identity screen lives in `landing`.
- `src/hooks`: Shared React hooks.
- `src/lib`: Shared utilities and framework integrations.
- `src/models`: Domain data models.
- `src/services`: External service adapters.
- `src/types`: Shared TypeScript types.
- `src/app/globals.css`: Theme tokens and global presentation styles.

Keep route composition in `app` and feature behavior in its owning feature module.