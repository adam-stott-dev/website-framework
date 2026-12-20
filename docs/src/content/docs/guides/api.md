---
title: The API
description: Add typed endpoints to the Lambda backend.
---

Each site has one Lambda function behind an API Gateway HTTP API on `apiHostname`. Its routes are declared in `api/src/routes.ts`:

```ts
import { defineRoutes, HealthResponse } from '@adam-stott-dev/site-contract';
import { z } from 'zod';

export const routes = defineRoutes({
  health: { method: 'GET', path: '/health', response: HealthResponse },
  subscribe: {
    method: 'POST',
    path: '/subscribe',
    body: z.object({ email: z.email() }),
    response: z.object({ ok: z.literal(true) }),
  },
});
```

## Handlers

Write a handler and register it in `api/src/handler.ts`. TypeScript fails the build if a route has no handler or a handler returns the wrong shape.

```ts
import { HttpError, type Handler } from '@adam-stott-dev/site-api';
import type { SiteRoutes } from '../routes.ts';

export const subscribe: Handler<SiteRoutes, 'subscribe'> = async ({ input, ip, log }) => {
  if (input.email.endsWith('@example.com')) throw HttpError.badRequest('Use a real address');
  log.info('subscribed');
  return { ok: true };
};
```

Requests are validated before the handler runs (a `400` lists each bad field), responses are validated after, and unexpected errors become a `500` without leaking details. Logs are JSON, so CloudWatch Logs Insights can filter them by field.

## Calling it from the site

```ts
import { api } from '../lib/api';
const { ok } = await api.call('subscribe', { email });
```

`api.call` is typed from the same route file. Errors throw `ApiRequestError`, whose `fieldErrors` maps field names to messages.

## Secrets

Store secrets in SSM Parameter Store as SecureString parameters under `/<slug>/`, which the deploy role and the function can read. Standard parameters are free, unlike Secrets Manager.

```ts
import { getSecret } from '@adam-stott-dev/site-api';
const key = await getSecret('/my-site/stripe-key'); // cached for five minutes per instance
```

Give the function permission by adding a statement to the API policy in your own stack, or open an issue to add it to the framework.

## Signed-in users

Turn on `features.auth` to create a Cognito user pool (Lite tier, free up to 10,000 monthly active users). Mark routes with `auth: true`; the router checks the `Authorization: Bearer <access token>` header and passes `user` to the handler. The site gets `PUBLIC_COGNITO_CLIENT_ID` and `PUBLIC_COGNITO_DOMAIN` for the hosted sign-in page, with `/auth/callback/` as the redirect.

## Storing data

Turn on `features.database` for a DynamoDB table in on-demand mode (`pk` and `sk` keys, `expiresAt` for automatic expiry). The function gets its name in `TABLE_NAME` and read/write access. Use `@aws-sdk/lib-dynamodb`, which the Lambda runtime already includes.

## Running locally

`pnpm dev:api` serves the handler on port 8787, with CORS for the Astro dev server.
