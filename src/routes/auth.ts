import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { db } from '../config/db';

const router = Router();

router.get('/login', (req: Request, res: Response) => {
  if (req.session?.userId) {
    res.redirect('/');
    return;
  }
  res.render('auth/login', {
    title: 'Login',
    error: null,
    returnTo: req.query.returnTo || '/',
    user: null,
  });
});

router.post('/login', async (req: Request, res: Response) => {
  const { email, password, returnTo } = req.body as { email: string; password: string; returnTo: string };

  try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.hashedPassword))) {
      res.render('auth/login', {
        title: 'Login',
        error: 'Invalid email or password.',
        returnTo: returnTo || '/',
        user: null,
      });
      return;
    }

    req.session.userId = user.id;
    req.session.userEmail = user.email;
    req.session.userRole = user.role;
    res.redirect(returnTo && returnTo.startsWith('/') ? returnTo : '/');
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.render('auth/login', {
      title: 'Login',
      error: 'An error occurred. Please try again.',
      returnTo: returnTo || '/',
      user: null,
    });
  }
});

router.post('/logout', (req: Request, res: Response) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

export default router;
