import type { Request, Response, NextFunction } from 'express';

export default function createMiddlewares() {
  return (request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Powered-By', 'bintvn.com');

    if (
      process.env.REDIRECT_TRAILING_SLASH === 'true' &&
      request.path.endsWith('/') &&
      request.path.length > 1
    ) {
      const query = request.url.slice(request.path.length);
      const safePath =
        request.path.replace(/[\\/]+/g, '/').replace(/\/$/, '') || '/';

      response.redirect(308, safePath + query);

      return;
    }

    next();
  };
}
