import express, { type Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import createErrorHandler from './middlewares/error.middleware.js';
import createMiddlewares from './middlewares/index.js';
import type { AppConfig } from './types/app.types.js';
import notFound from './middlewares/not-found.js';

const createApp = (appConfig: AppConfig, router?: Router) => {
  const app = express();

  const middleware = createMiddlewares();
  const errorHandler = createErrorHandler();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors(appConfig.cors));
  app.use(compression());

  app.use(
    morgan(
      ':date[iso] :remote-addr :remote-user ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent"'
    )
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(middleware);

  if (router) app.use(router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

export default createApp;
