import multer from 'multer';
import ApiError from '../utils/apiError.util.js';

const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // Giới hạn 10MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new ApiError(400, 'Chỉ chấp nhận file hình ảnh'), false);
    }
    cb(null, true);
  },
});