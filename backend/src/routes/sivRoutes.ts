import { RequestHandler, Router } from 'express';
import { getVehicleInfo, scanPlate } from '../controllers/sivController';
import multer from 'multer';

// The scan is a photo of a plate: 5 MB is plenty, and nothing larger is read into memory.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
import { requireActive } from '../auth';
import { requireAuth } from '../auth/middleware';

const router = Router();
router.use(requireAuth, requireActive);

router.get('/:plate', getVehicleInfo);
/** Turns multer's size error into a clear answer instead of a server error. */
const scanUpload: RequestHandler = (req, res, next) => {
    upload.single('image')(req, res, (error: unknown) => {
        if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ error: 'Image trop lourde (5 Mo maximum)' });
        }
        if (error) return next(error);
        next();
    });
};

router.post('/scan', scanUpload, scanPlate);

export default router;
