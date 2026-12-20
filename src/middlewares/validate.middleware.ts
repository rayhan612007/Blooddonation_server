import { NextFunction, Request, Response } from 'express';
import { ZodTypeAny } from 'zod';
import { BadRequestError } from '../utils/http-error.js';

export function validateRequest(
  schema: ZodTypeAny,
  source: 'body' | 'query' | 'params' = 'body'
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(new BadRequestError('Invalid request data', result.error.flatten()));
      return;
    }
    req.validated = result.data;
    next();
  };
}
