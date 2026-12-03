import { type Request, type Response } from 'express';

export default function notFound(request: Request, response: Response) {
  response
    .status(404)
    .json({ error: `Route ${request.method} ${request.url} not found` });
}
