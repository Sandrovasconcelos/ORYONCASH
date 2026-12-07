import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/portal/bim-orcamento": ["./lib/portal/iluminar-budget.json"],
    "/portal/bim-medicoes": ["./lib/portal/iluminar-budget.json", "./lib/portal/iluminar-pipes.json"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default withSentryConfig(nextConfig, {
  silent: true,
  sourcemaps: {
    disable: true,
  },
  telemetry: false,
});
