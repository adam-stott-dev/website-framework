/** A ready-made handler for a health route using the HealthResponse schema. */
export const healthHandler = () => ({
  status: 'ok' as const,
  environment: process.env.APP_ENV ?? 'local',
  time: new Date().toISOString(),
});
