import app, { database } from '@complete-web-app-boilerplate/core';
import config from './config.js';
import createAppContainer from './bootstrap.js';

const dataSource = database(config.database);
const container = createAppContainer(dataSource);
const server = app(config, container);

server.initialize().catch(console.error);
