// Vercel serverless entry: every /api/* request is rewritten here (see vercel.json).
import { handleApi } from '../lib/handler.js';
export default function handler(req, res) { return handleApi(req.url, res); }
