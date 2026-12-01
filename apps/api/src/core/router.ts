import { Router as ExpressRouter } from 'express';
import { type CoreContainer } from './bootstrap.js';
import notFoundRoute from './routes/not-found.route.js';
import type { AppContainer } from '../bootstrap.js';
import Router from './route.js';

const normalizePath = (path: string) =>
  `/${path.split('/').filter(Boolean).join('/')}`;

const createRouter = (
  coreContainer: CoreContainer,
  appContainer: AppContainer
) => {
  const router = ExpressRouter();
  const mountedPaths = new Set<string>();
  const mountedNames = new Set<string>();
  const authMiddleware = coreContainer.authModule.service.middleware;
  const accessControl = coreContainer.accessControlModule.service;

  const mountRoutes = (module: {
    name: string;
    routePath?: string;
    router?: Router | ReturnType<typeof ExpressRouter>;
  }) => {
    if (!module.routePath || !module.router) return;

    const routePath = normalizePath(module.routePath);

    if (module.router instanceof Router) {
      for (const route of module.router.routes) {
        const path = normalizePath(`${routePath}/${route.path}`).replace(
          /\{([A-Za-z_][A-Za-z0-9_]*)\}/g,
          ':$1'
        );

        if (route.protected) {
          router[route.method](
            path,
            authMiddleware,
            accessControl.middleware({
              moduleCode: module.name,
              routePath: route.path,
            }),
            route.handler
          );
        } else {
          router[route.method](path, route.handler);
        }
      }
    } else {
      router.use(routePath, module.router);
    }
  };

  for (const module of Object.values(coreContainer)) {
    if (!module.routePath || !module.router) continue;

    mountedPaths.add(normalizePath(module.routePath).toLowerCase());
    mountedNames.add(module.name);
    mountRoutes(module);
  }

  for (const module of Object.values(appContainer)) {
    if (!module.routePath) continue;

    const routePath = normalizePath(module.routePath).toLowerCase();

    if (mountedPaths.has(routePath) || mountedNames.has(module.name)) {
      throw new Error(
        `Duplicate API module or route: ${module.name} (${routePath})`
      );
    }

    mountedPaths.add(routePath);
    mountedNames.add(module.name);
    mountRoutes(module);
  }

  router.use(notFoundRoute);

  return router;
};

export default createRouter;
