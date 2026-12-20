// Runs the API on http://localhost:8787 for local development: pnpm dev:api
import { serveLocally } from '@adam-stott-dev/site-api/local';
import { handler } from './handler.ts';

serveLocally(handler);
