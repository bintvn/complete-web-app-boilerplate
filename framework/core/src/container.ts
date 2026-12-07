import type BaseModule from './base.module.js';

export default class Container {
  public modules: Set<{ name: string; module: BaseModule }> = new Set();

  public add(modules: Record<string, BaseModule>) {
    for (const [name, module] of Object.entries(modules)) {
      this.modules.add({ name, module });
    }
  }

  public delete({ name, module }: { name: string; module: BaseModule }) {
    if (!this.modules.has({ name: name, module: module })) return;

    this.modules.delete({ name, module });
  }
}
