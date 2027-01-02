const configuredSiteUrl =
  process.env.SITE_URL ?? "https://herobrinesiva.me";

export const SITE_URL = new URL(configuredSiteUrl).origin;
