import type { Handler } from '@adam-stott-dev/site-api';
import type { SiteRoutes } from '../routes.ts';

export const greet: Handler<SiteRoutes, 'greet'> = ({ input }) => ({
  message: `Hello, ${input.name}! Greetings from ${process.env.SITE_NAME ?? 'the API'}.`,
});
