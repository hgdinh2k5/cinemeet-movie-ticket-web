import ApiError from '../utils/apiError.util.js';

export const globalErrorHandler = (err, req, res, next) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ message: err.message, ...(err.code ? { code: err.code } : {}) });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      message: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường.',
    });
  }

  if (err.name === 'MulterError') {
    const isVideoUpload = req.originalUrl?.includes('/upload/video');
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? isVideoUpload
          ? 'File video tải lên vượt quá giới hạn 100MB'
          : 'File tải lên vượt quá giới hạn 10MB'
        : 'Lỗi tải file lên. Vui lòng kiểm tra lại file.';
    return res.status(400).json({ message });
  }

  if (err.name === 'ValidationError') {
    const firstError = Object.values(err.errors)[0];
    return res.status(400).json({
      message: firstError?.message || 'Dữ liệu không hợp lệ',
    });
  }

  if (err.name === 'CastError') {
    console.warn('[CastError]', {
      model: err.model?.modelName,
      path: err.path,
      value: err.value,
    });
    return res.status(400).json({
      message: `Giá trị không hợp lệ cho trường ${err.path}`,
    });
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    if (fields.includes('email')) {
      return res.status(400).json({ message: 'Email đã được sử dụng' });
    }
    if (fields.includes('phone') || fields.includes('phoneNumber')) {
      return res.status(400).json({ message: 'Số điện thoại đã được sử dụng' });
    }
    return res.status(400).json({ message: 'Dữ liệu đã tồn tại trong hệ thống' });
  }

  if (req.originalUrl?.startsWith('/api/cinemeet')) {
    console.error('CineMeet request failed:', err.name || 'Error');
    return res.status(500).json({ message: 'Lỗi hệ thống CineMeet. Vui lòng thử lại sau.' });
  }
  console.error(err);
  return res.status(500).json({
    message: `Lỗi hệ thống: ${err.message || 'Internal Server Error'}`,
  });
};
