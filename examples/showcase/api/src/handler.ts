import { cognitoAuthenticator, createContactHandler, createRouter, healthHandler } from '@adam-stott-dev/site-api';
import { routes } from './routes.ts';
import { greet } from './routes/greet.ts';
import { addNote, listNotes } from './routes/notes.ts';

export const handler = createRouter(
  routes,
  {
    health: healthHandler,
    contact: createContactHandler(),
    greet,
    me: ({ user }) => ({ id: user!.id, email: user!.email }),
    listNotes,
    addNote,
  },
  { authenticate: cognitoAuthenticator() },
);
