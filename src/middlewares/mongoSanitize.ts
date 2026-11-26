import { Request, Response, NextFunction } from 'express';

/**
 * Recursively sanitizes request inputs against:
 * 1. NoSQL operator injection ($ne, $gt, $where, etc.)
 * 2. Dotted property injection (a.b)
 * 3. Prototype pollution (__proto__, constructor, prototype)
 */
function sanitize(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitize);
  }

  for (const key of Object.keys(obj)) {
    // 1. Prototype pollution guard
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete obj[key];
      continue;
    }

    // 2. NoSQL operator and dotted path injection guard
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
      continue;
    }

    obj[key] = sanitize(obj[key]);
  }

  return obj;
}

export const mongoSanitize = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body) sanitize(req.body);
  if (req.query) sanitize(req.query);
  if (req.params) sanitize(req.params);
  next();
};
