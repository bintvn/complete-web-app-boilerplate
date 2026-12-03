import { Router as ExpressRouter } from 'express';
import notFoundRoute from './routes/not-found.route.js';
import type Router from './route.js';
import type { MainContainer } from './types/app.types.js';

const normalizePath = (path: string) =>
  `/${path.split('/').filter(Boolean).join('/')}`;

const createRouter = (container: MainContainer) => {
  const router = ExpressRouter();
  const mountedPaths = new Set<string>();
  const mountedNames = new Set<string>();
  const authMiddleware = container.authModule.service.middleware;
  const accessControl = container.accessControlModule.service;

  container.openapiModule.service.register(Object.values(container));

  const mountRoutes = (module: {
    name: string;
    routePath?: string;
    router?: Router;
  }) => {
    if (!module.routePath || !module.router) return;

    const routePath = normalizePath(module.routePath);
    const moduleRouter = ExpressRouter();

    for (const entry of module.router.entries) {
      if (entry.type === 'middleware') {
        moduleRouter.use(normalizePath(entry.path), entry.handler);
      } else {
        const { route } = entry;
        const path = normalizePath(route.path).replace(
          /\{([A-Za-z_][A-Za-z0-9_]*)\}/g,
          ':$1'
        );

        if (route.protected) {
          moduleRouter[route.method](
            path,
            authMiddleware,
            accessControl.middleware({
              moduleCode: module.name,
              routePath: route.path,
            }),
            route.handler
          );
        } else {
          moduleRouter[route.method](path, route.handler);
        }
      }
    }

    router.use(routePath, moduleRouter);
  };

  // for (const module of Object.values(coreContainer)) {
  //   if (!module.routePath || !module.router) continue;

  //   mountedPaths.add(normalizePath(module.routePath).toLowerCase());
  //   mountedNames.add(module.name);
  //   mountRoutes(module);
  // }

  for (const module of Object.values(container)) {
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
