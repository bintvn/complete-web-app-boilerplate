import { Router as ExpressRouter } from 'express';
import { type CoreContainer } from './bootstrap.js';
import notFoundRoute from './routes/not-found.route.js';
import type { AppContainer } from '../bootstrap.js';
import Router from './route.js';
import type BaseModule from './base.module.js';

const createRouter = (
  coreContainer: CoreContainer,
  appContainer: AppContainer
) => {
  const router = ExpressRouter();
  const mountedPaths = new Set<string>();
  const mountedNames = new Set<string>();
  const authMiddleware = coreContainer.authModule.service.middleware;

  for (const module of Object.values(coreContainer)) {
    if (module.routePath && module.router) {
      mountedPaths.add(module.routePath.toLowerCase());
      mountedNames.add(module.name);

      const routePath = module.routePath.startsWith('/')
        ? module.routePath.substring(1)
        : module.routePath;

      if (module.router instanceof Router) {
        for (const route of module.router.routes) {
          if (route.method === 'get') {
            const path = route.path === '/' ? '' : route.path;
            const fullPath = `${routePath}${path}`;
            const cleanPath = fullPath.startsWith('/')
              ? fullPath.substring(1)
              : fullPath;

            router.get(
              `/${cleanPath}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'post') {
            router.post(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'delete') {
            router.delete(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'put') {
            router.put(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'patch') {
            router.patch(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'options') {
            router.options(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else if (route.method === 'trace') {
            router.trace(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          } else {
            router.head(
              `/${routePath}${route.path}`,
              route.protected
                ? authMiddleware
                : (_req, _res, next) => {
                    next();
                  },
              route.handler
            );
          }

          router.use(`/${routePath}${route.path}`, route.handler);
        }
      } else {
        router.use(`/${routePath}`, module.router);
      }
    }
  }

  const appModules: BaseModule[] = Object.values(appContainer);

  for (const module of appModules) {
    if (!module.routePath || !module.router) continue;

    const routePath = module.routePath.toLowerCase();

    if (mountedPaths.has(routePath) || mountedNames.has(module.name)) {
      throw new Error(
        `Duplicate API module or route: ${module.name} (/${routePath})`
      );
    }

    mountedPaths.add(routePath);
    mountedNames.add(module.name);

    const path = module.routePath.startsWith('/')
      ? module.routePath.substring(1)
      : module.routePath;

    for (const route of module.router.routes) {
      router.use(`/${path}${route.path}`, route.handler);
    }
  }

  router.use(notFoundRoute);

  return router;
};

export default createRouter;
