import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { db } from '../config/db';
import { requireAuth } from '../middleware/auth';
import { uploadBuffer, deleteFile } from '../services/artifacts';

const router = Router({ mergeParams: true });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['.ts', '.js', '.spec.ts', '.spec.js', '.test.ts', '.test.js'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only .ts and .js test files are allowed'));
    }
  },
});

// Upload script(s)
router.post('/', requireAuth, upload.array('scripts', 20), async (req: Request, res: Response) => {
  const { suiteId } = req.params;
  const files = req.files as Express.Multer.File[] | undefined;

  if (!files || files.length === 0) {
    res.redirect(`/suites/${suiteId}`);
    return;
  }

  try {
    for (const file of files) {
      const storageKey = `suites/${suiteId}/scripts/${Date.now()}-${file.originalname}`;
      await uploadBuffer(file.buffer, storageKey, 'text/plain');

      await db.script.create({
        data: {
          suiteId,
          name: path.basename(file.originalname, path.extname(file.originalname)),
          filename: file.originalname,
          storageKey,
          sizeBytes: file.size,
        },
      });
    }
  } catch (err) {
    console.error('[Scripts] Upload error:', err);
  }

  res.redirect(`/suites/${suiteId}`);
});

// Delete script
router.post('/:scriptId/delete', requireAuth, async (req: Request, res: Response) => {
  const { suiteId, scriptId } = req.params;

  const script = await db.script.findUnique({ where: { id: scriptId } });
  if (script) {
    try {
      await deleteFile(script.storageKey);
    } catch (err) {
      console.error('[Scripts] S3 delete error:', err);
    }
    await db.script.delete({ where: { id: scriptId } });
  }

  res.redirect(`/suites/${suiteId}`);
});

export default router;
