import 'dotenv/config'; // load .env before anything else
import './config/env'; // fail-fast on missing vars
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import path from 'path';
import { env } from './config/env';
import routes from './routes/index';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const PgSession = connectPgSimple(session);

// Security
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'unpkg.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'cdn.tailwindcss.com', 'fonts.googleapis.com'],
      fontSrc: ["'self'", 'fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
    },
  },
}));

// Body parsing
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session
app.use(session({
  store: new PgSession({
    conString: env.DATABASE_URL,
    tableName: 'Session',
    createTableIfMissing: false,
  }),
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
    httpOnly: true,
  },
}));

// Static files — always relative to project root
app.use(express.static(path.join(process.cwd(), 'public')));

// View engine — always relative to project root
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'src', 'views'));

// Provide user to all views
app.use((req, _res, next) => {
  if (req.session?.userId) {
    (req as any).currentUser = { email: req.session.userEmail, role: req.session.userRole };
  }
  next();
});

// Routes
app.use(routes);

// 404
app.use((_req, res) => {
  res.status(404).render('error', {
    title: 'Not Found',
    message: 'Page not found',
    status: 404,
    user: null,
  });
});

// Error handler
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`[Server] RehearsalLab running on port ${env.PORT} (${env.NODE_ENV})`);
});

export default app;
