import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { HttpError, type Handler } from '@adam-stott-dev/site-api';
import type { SiteRoutes } from '../routes.ts';

/**
 * Notes for the signed-in user, in the site's single DynamoDB table:
 * pk = USER#<id>, sk = NOTE#<time>#<id>.
 */
let client: Pick<DynamoDBDocumentClient, 'send'> | undefined;
export function setDbClient(c: Pick<DynamoDBDocumentClient, 'send'>) {
  client = c;
}
const db = () => (client ??= DynamoDBDocumentClient.from(new DynamoDBClient({})));

function table() {
  const name = process.env.TABLE_NAME;
  if (!name) throw new HttpError(500, 'database_not_configured', 'The database is not set up');
  return name;
}

export const listNotes: Handler<SiteRoutes, 'listNotes'> = async ({ user }) => {
  const res = await db().send(
    new QueryCommand({
      TableName: table(),
      KeyConditionExpression: 'pk = :pk and begins_with(sk, :note)',
      ExpressionAttributeValues: { ':pk': `USER#${user!.id}`, ':note': 'NOTE#' },
      ScanIndexForward: false,
      Limit: 50,
    }),
  );
  return {
    notes: (res.Items ?? []).map((item) => ({ id: String(item.id), text: String(item.text), createdAt: String(item.createdAt) })),
  };
};

export const addNote: Handler<SiteRoutes, 'addNote'> = async ({ user, input }) => {
  const note = { id: crypto.randomUUID(), text: input.text, createdAt: new Date().toISOString() };
  await db().send(
    new PutCommand({
      TableName: table(),
      Item: { pk: `USER#${user!.id}`, sk: `NOTE#${note.createdAt}#${note.id}`, ...note },
    }),
  );
  return note;
};
