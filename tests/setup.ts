import { afterEach, beforeEach, vi } from "vitest";

const externalServiceEnvironmentVariables = [
  "SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

function clearExternalServiceConfiguration() {
  for (const name of externalServiceEnvironmentVariables) {
    delete process.env[name];
  }
}

clearExternalServiceConfiguration();

beforeEach(() => {
  clearExternalServiceConfiguration();
});

afterEach(() => {
  vi.restoreAllMocks();
});
