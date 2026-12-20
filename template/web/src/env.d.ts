interface ImportMetaEnv {
  readonly PUBLIC_API_URL: string;
  readonly PUBLIC_DEPLOY_ENV: string;
  /** Set by the deploy pipeline from Terraform outputs when the feature is on. */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
  readonly PUBLIC_CF_ANALYTICS_TOKEN?: string;
  readonly PUBLIC_UMAMI_WEBSITE_ID?: string;
  readonly PUBLIC_COGNITO_CLIENT_ID?: string;
  readonly PUBLIC_COGNITO_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
