import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  console.error('[Error]', err.message, err.stack);
  if (res.headersSent) return;

  const status = (err as any).status || 500;
  if (req.accepts('html')) {
    res.status(status).render('error', {
      title: 'Error',
      message: err.message || 'Something went wrong',
      status,
      user: req.session?.userId ? { email: req.session.userEmail } : null,
    });
  } else {
    res.status(status).json({ error: err.message || 'Internal server error' });
  }
}
