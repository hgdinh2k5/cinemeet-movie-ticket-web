import { v2 as cloudinary } from 'cloudinary';
import ApiError from '../utils/apiError.util.js';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const uploadImage = (fileBuffer) => {
  if (!fileBuffer) {
    throw new ApiError(400, 'Không tìm thấy file ảnh tải lên');
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { resource_type: 'image' },
      (error, result) => {
        if (error) return reject(new ApiError(500, `Upload ảnh thất bại: ${error.message}`));
        resolve(result.secure_url);
      }
    );
    uploadStream.end(fileBuffer);
  });
};

export const uploadVideo = (fileBuffer) => {
  if (!fileBuffer) {
    throw new ApiError(400, 'Không tìm thấy file video tải lên');
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { resource_type: 'video', folder: 'cinemax/trailers' },
      (error, result) => {
        if (error) return reject(new ApiError(500, `Upload video thất bại: ${error.message}`));
        resolve(result.secure_url);
      }
    );
    uploadStream.end(fileBuffer);
  });
};