// Uptime check: fetches each URL, and emails (through SNS) only when a URL
// goes down or comes back, so an outage sends two emails, not one every few
// minutes. The last known state is kept in an SSM parameter (free).
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { SSMClient, GetParameterCommand, PutParameterCommand } from '@aws-sdk/client-ssm';

const sns = new SNSClient({});
const ssm = new SSMClient({});
const urls = JSON.parse(process.env.CHECK_URLS ?? '[]');
const stateParam = process.env.STATE_PARAMETER;
const topicArn = process.env.TOPIC_ARN;
const siteName = process.env.SITE_NAME ?? 'Site';
const timeoutMs = Number(process.env.TIMEOUT_MS ?? 10000);

async function check(url) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'website-framework-uptime-check' },
    });
    return { url, up: res.status < 500, status: res.status, ms: Date.now() - started };
  } catch (err) {
    return { url, up: false, status: 0, error: String(err?.message ?? err), ms: Date.now() - started };
  }
}

async function readState() {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: stateParam }));
    return JSON.parse(res.Parameter?.Value ?? '{}');
  } catch {
    return {};
  }
}

export async function handler() {
  // A second attempt rules out a single dropped request.
  let results = await Promise.all(urls.map(check));
  const failed = results.filter((r) => !r.up).map((r) => r.url);
  if (failed.length) {
    await new Promise((r) => setTimeout(r, 5000));
    const retried = await Promise.all(failed.map(check));
    results = results.map((r) => retried.find((x) => x.url === r.url) ?? r);
  }

  const previous = await readState();
  const current = Object.fromEntries(results.map((r) => [r.url, r.up]));
  const changed = results.filter((r) => (previous[r.url] ?? true) !== r.up);

  for (const r of results) console.log(JSON.stringify({ level: r.up ? 'info' : 'error', message: 'uptime check', ...r }));

  if (changed.length) {
    const down = changed.filter((r) => !r.up);
    const up = changed.filter((r) => r.up);
    const lines = [
      ...down.map((r) => `DOWN  ${r.url}  (${r.status || r.error})`),
      ...up.map((r) => `UP    ${r.url}  (${r.status}, ${r.ms} ms)`),
    ];
    await sns.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: `${siteName}: ${down.length ? `${down.length} check(s) down` : 'back up'}`.slice(0, 99),
        Message: `${lines.join('\n')}\n\nChecked at ${new Date().toISOString()}.`,
      }),
    );
    await ssm.send(new PutParameterCommand({ Name: stateParam, Value: JSON.stringify(current), Type: 'String', Overwrite: true }));
  }

  return { checked: results.length, down: results.filter((r) => !r.up).length };
}
