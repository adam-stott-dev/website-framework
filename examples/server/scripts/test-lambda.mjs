// Runs the built package in AWS's own Lambda image with the Lambda Web Adapter,
// and calls it with the events API Gateway sends. Needs Docker on an arm64
// machine, since that's what the function runs on. CI does this on every change.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ADAPTER_IMAGE = 'public.ecr.aws/awsguru/aws-lambda-adapter:1.0.1';
const HOST = 'server.example.com';
const SECRET = 'current-secret';
const NAME = 'server-example-lambda-test';
const root = fileURLToPath(new URL('../', import.meta.url));
const docker = (args, options = {}) => execFileSync('docker', args, { encoding: 'utf8', cwd: root, ...options });

// The layer's two files, laid out as Lambda mounts them.
const dockerfile = `
FROM ${ADAPTER_IMAGE} AS adapter
FROM public.ecr.aws/lambda/nodejs:24
COPY --from=adapter /lambda-adapter /opt/extensions/lambda-adapter
RUN printf '#!/bin/bash\\nexec -- "\${LAMBDA_TASK_ROOT}/\${_HANDLER}"\\n' > /opt/bootstrap && chmod +x /opt/bootstrap
COPY web/dist/lambda/ /var/task/
CMD ["run.sh"]
`;

async function invoke(port, path, { query = '', secret = SECRET } = {}) {
  const event = {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: query,
    headers: { host: HOST, 'x-forwarded-proto': 'https', 'x-forwarded-port': '443', ...(secret ? { 'x-origin-secret': secret } : {}) },
    requestContext: {
      accountId: '123456789012',
      apiId: 'test',
      domainName: HOST,
      domainPrefix: 'server',
      http: { method: 'GET', path, protocol: 'HTTP/1.1', sourceIp: '192.0.2.1', userAgent: 'test' },
      requestId: 'test',
      routeKey: '$default',
      stage: '$default',
      time: '24/Dec/2026:00:00:00 +0000',
      timeEpoch: 1798070400000,
    },
    isBase64Encoded: false,
  };
  const response = await fetch(`http://127.0.0.1:${port}/2015-03-31/functions/function/invocations`, { method: 'POST', body: JSON.stringify(event) });
  const result = await response.json();
  assert.ok(result.statusCode, `The function failed: ${JSON.stringify(result)}`);
  return { status: result.statusCode, body: result.isBase64Encoded ? Buffer.from(result.body, 'base64').toString() : result.body };
}

docker(['build', '--quiet', '--tag', NAME, '--file', '-', '.'], { input: dockerfile });
// The emulator in the image listens on 8080, so the site's server uses another port here.
docker([
  'run', '--detach', '--rm', '--read-only', '--tmpfs', '/tmp', '--name', NAME, '--publish', '127.0.0.1::8080',
  '--env', `ORIGIN_SECRETS=${SECRET},next-secret`,
  '--env', 'AWS_LAMBDA_EXEC_WRAPPER=/opt/bootstrap',
  '--env', 'PORT=3000', '--env', 'AWS_LWA_PORT=3000', '--env', 'AWS_LWA_READINESS_CHECK_PROTOCOL=tcp',
  NAME,
]);

try {
  const port = docker(['port', NAME, '8080/tcp']).trim().split(':').pop();
  for (let i = 0; ; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      break;
    } catch (error) {
      if (i === 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  const home = await invoke(port, '/');
  assert.equal(home.status, 200);
  assert.match(home.body, /<h1>Films<\/h1>/);

  const film = await invoke(port, '/film/nosferatu');
  assert.equal(film.status, 200);
  assert.match(film.body, /<h1>Nosferatu<\/h1>/);

  assert.equal((await invoke(port, '/nothing-here')).status, 404);

  // Requests that skipped Cloudflare don't have the secret.
  assert.equal((await invoke(port, '/', { secret: '' })).status, 403);
  assert.equal((await invoke(port, '/', { secret: 'guess' })).status, 403);
  assert.equal((await invoke(port, '/', { secret: 'next-secret' })).status, 200);

  // The site sees its public address, not the server's own http://localhost:3000.
  const search = await invoke(port, '/api/search', { query: 'q=nosferatu' });
  assert.deepEqual(JSON.parse(search.body), { origin: `https://${HOST}`, results: [{ slug: 'nosferatu', title: 'Nosferatu', year: 1922 }] });

  console.log('The package works in the Lambda image.');
} catch (error) {
  console.error(docker(['logs', NAME], { stdio: ['ignore', 'pipe', 'inherit'] }));
  throw error;
} finally {
  docker(['rm', '--force', NAME]);
}
