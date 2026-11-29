import { DataSource, In, type DeepPartial } from 'typeorm';
import { ModuleEntity } from '../modules/modules/entities/module.entity.js';
import type { ModuleRoute } from '../types/module.types.js';

const moduleSeed = async (dbMain: DataSource, modules: ModuleRoute[]) => {
  const moduleCodes = modules.map((m) => m.code);
  const moduleCodesSet = new Set(moduleCodes);
  const moduleRepository = dbMain.getRepository(ModuleEntity);
  const existingModules = await moduleRepository.find();
  const existingCodesSet = new Set(existingModules.map((m) => m.code));

  const modulesToInsert: DeepPartial<ModuleEntity>[] = modules.filter(
    (module) => !existingCodesSet.has(module.code)
  );

  const codesToDelete = existingModules
    .filter((m) => !moduleCodesSet.has(m.code))
    .map((m) => m.code);

  await Promise.all([
    modulesToInsert.length > 0
      ? moduleRepository.save(modulesToInsert)
      : Promise.resolve(),
    codesToDelete.length > 0
      ? moduleRepository.delete({ code: In(codesToDelete) })
      : Promise.resolve(),
  ]);
};

export default moduleSeed;
