import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { authMiddleware } from '../auth';
import {
  createNews,
  deleteNews,
  getNews,
  getNewsImagePath,
  listNews,
  NEWS_IMAGES_DIR,
  storeNewsImage,
  updateNews,
} from '../news';

const router = Router();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(NEWS_IMAGES_DIR, { recursive: true });
      cb(null, NEWS_IMAGES_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `_tmp-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Image PNG/JPG/WebP/GIF requise'));
  },
});

/** Public : annonces publiées */
router.get('/', (_req, res) => {
  res.json({ success: true, data: listNews({ publishedOnly: true }) });
});

router.get('/admin', authMiddleware, (_req, res) => {
  res.json({ success: true, data: listNews() });
});

/** Image publique d'une annonce */
router.get('/:id/image', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const post = getNews(id);
  if (!post?.image) {
    res.status(404).json({ success: false, error: 'Image introuvable' });
    return;
  }
  const abs = getNewsImagePath(post.image);
  if (!abs) {
    res.status(404).json({ success: false, error: 'Fichier image manquant' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.sendFile(path.resolve(abs));
});

router.post('/', authMiddleware, upload.single('image'), (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '');
    if (!title) {
      if (req.file) try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      res.status(400).json({ success: false, error: 'Titre requis' });
      return;
    }

    let post = createNews({
      title,
      body,
      published: req.body?.published !== 'false' && req.body?.published !== false,
    });

    if (req.file) {
      const filename = storeNewsImage(req.file.path, req.file.originalname, post.id);
      post = updateNews(post.id, { image: filename })!;
    }

    res.json({ success: true, data: post });
  } catch (err) {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.put('/:id', authMiddleware, upload.single('image'), (req, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const clearImage = req.body?.clearImage === 'true' || req.body?.clearImage === true;

    let imageFilename: string | undefined;
    if (req.file) {
      imageFilename = storeNewsImage(req.file.path, req.file.originalname, id);
    }

    const publishedRaw = req.body?.published;
    const published =
      publishedRaw === undefined
        ? undefined
        : publishedRaw === 'true' || publishedRaw === true || publishedRaw === '1';

    const post = updateNews(id, {
      title: req.body?.title,
      body: req.body?.body,
      published,
      image: imageFilename,
      clearImage: clearImage && !imageFilename,
    });

    if (!post) {
      res.status(404).json({ success: false, error: 'Annonce introuvable' });
      return;
    }
    res.json({ success: true, data: post });
  } catch (err) {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.delete('/:id', authMiddleware, (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!deleteNews(id)) {
    res.status(404).json({ success: false, error: 'Annonce introuvable' });
    return;
  }
  res.json({ success: true });
});

export default router;
