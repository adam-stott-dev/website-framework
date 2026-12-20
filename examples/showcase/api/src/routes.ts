import { ContactRequest, ContactResponse, defineRoutes, HealthResponse } from '@adam-stott-dev/site-contract';
import { z } from 'zod';

export const Note = z.object({
  id: z.string(),
  text: z.string(),
  createdAt: z.iso.datetime(),
});

/**
 * The showcase API exercises every server feature: public routes, the
 * contact form, and signed-in routes backed by DynamoDB.
 */
export const routes = defineRoutes({
  health: { method: 'GET', path: '/health', response: HealthResponse },
  contact: { method: 'POST', path: '/contact', body: ContactRequest, response: ContactResponse },
  greet: {
    method: 'POST',
    path: '/greet',
    body: z.object({ name: z.string().trim().min(1, 'Name is required').max(100) }),
    response: z.object({ message: z.string() }),
  },
  me: {
    method: 'GET',
    path: '/me',
    auth: true,
    response: z.object({ id: z.string(), email: z.string().optional() }),
  },
  listNotes: {
    method: 'GET',
    path: '/notes',
    auth: true,
    response: z.object({ notes: z.array(Note) }),
  },
  addNote: {
    method: 'POST',
    path: '/notes',
    auth: true,
    body: z.object({ text: z.string().trim().min(1).max(500) }),
    response: Note,
  },
});

export type SiteRoutes = typeof routes;
