import type { DataSource } from 'typeorm';
import accessControlSeed from './access-control.seed.js';
import roleSeed from './role.seed.js';
import type { ModuleRoute } from '../types/module.types.js';
import moduleSeed from './module.seed.js';

export default async function seeds(
  dbMain: DataSource,
  modules: ModuleRoute[]
) {
  await moduleSeed(dbMain, modules);
  await roleSeed(dbMain);
  await accessControlSeed(dbMain);
}
