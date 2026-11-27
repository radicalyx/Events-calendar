import { handleEventsRequest } from '../server/handlers.js';

export default async function handler(req, res) {
  return handleEventsRequest(req, res);
}
