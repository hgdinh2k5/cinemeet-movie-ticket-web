import * as cloudinaryService from '../services/cloudinary.service.js';

export const uploadImage = async (req, res, next) => {
  try {
    const url = await cloudinaryService.uploadImage(req.file?.buffer);
    res.json({ url });
  } catch (error) {
    next(error);
  }
};