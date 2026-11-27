import { handleHealthRequest } from '../server/handlers.js';

export default async function handler(req, res) {
  return handleHealthRequest(req, res);
}
