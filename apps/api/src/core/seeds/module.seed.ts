import { DataSource, In } from 'typeorm';
import { ModuleEntity } from '../modules/modules/entities/module.entity.js';
import type { ModuleRoute } from '../types/module.types.js';

/** Synchronizes registered route metadata while keeping existing module IDs. */
const moduleSeed = async (dbMain: DataSource, modules: ModuleRoute[]) => {
  const moduleCodes = modules.map((m) => m.code);
  const moduleCodesSet = new Set(moduleCodes);
  if (moduleCodesSet.size !== moduleCodes.length) {
    throw new Error('Duplicate module code in registered routes');
  }
  const moduleRepository = dbMain.getRepository(ModuleEntity);
  const existingModules = await moduleRepository.find();
  const existingByCode = new Map(existingModules.map((m) => [m.code, m]));
  const modulesToSave = modules.map((module) => {
    const existing = existingByCode.get(module.code);
    return existing
      ? moduleRepository.merge(existing, module)
      : moduleRepository.create(module);
  });

  const codesToDelete = existingModules
    .filter((m) => !moduleCodesSet.has(m.code))
    .map((m) => m.code);

  if (modulesToSave.length > 0) await moduleRepository.save(modulesToSave);
  if (codesToDelete.length > 0)
    await moduleRepository.delete({ code: In(codesToDelete) });
};

export default moduleSeed;
