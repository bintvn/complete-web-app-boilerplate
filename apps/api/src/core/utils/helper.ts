import type { Router } from 'express';

export function kebabCaseToTitle(str: string) {
  return str
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

interface Layer {
  route?: {
    path: string;
    stack: Array<{ method?: string }>;
  };
  name: string;
  regexp?: RegExp;
  path?: string;
  keys?: Array<{ name: string }>;
}

export function extractRouterPaths(router: Router) {
  return (router.stack as unknown as Layer[]).map((layer) => {
    if (layer.route) {
      return {
        type: 'route',
        path: layer.route.path,
        methods: Array.from(
          new Set(layer.route.stack.map((s) => s.method).filter(Boolean))
        ),
      };
    }

    let mountPath = '/';

    if (layer.path) {
      mountPath = layer.path;
    } else if (layer.regexp) {
      const match = layer.regexp
        .toString()
        .replace('/^', '')
        .replace('\\/?(?=\\/|$)/i', '')
        .replace('/?(?=\\/|$)/i', '')
        .replace(/\\\//g, '/');

      mountPath = match === '/?(?=/|$)/i' || match === '' ? '/' : match;
    }

    return {
      type: 'middleware',
      name: layer.name,
      path: mountPath,
      methods: ['USE'],
    };
  });
}
