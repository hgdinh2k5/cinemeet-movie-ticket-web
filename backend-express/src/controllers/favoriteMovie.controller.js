import * as favoriteMovieService from '../services/favoriteMovie.service.js';

export const getFavorites = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để xem danh sách phim yêu thích' });
    }
    const list = await favoriteMovieService.getFavorites(req.user.email);
    res.json(list);
  } catch (error) {
    next(error);
  }
};

export const addFavorite = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để thêm phim yêu thích' });
    }
    await favoriteMovieService.addFavorite(req.user.email, req.params.movieId);
    res.status(201).json({ success: true, message: 'Thêm phim vào danh sách yêu thích thành công.' });
  } catch (error) {
    next(error);
  }
};

export const removeFavorite = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để xóa phim yêu thích' });
    }
    await favoriteMovieService.removeFavorite(req.user.email, req.params.movieId);
    res.json({ success: true, message: 'Xóa phim khỏi danh sách yêu thích thành công.' });
  } catch (error) {
    next(error);
  }
};

export const checkFavorite = async (req, res) => {
  if (!req.user) {
    return res.json({ isFavorite: false });
  }
  const isFav = await favoriteMovieService.isFavorite(req.user.email, req.params.movieId);
  res.json({ isFavorite: isFav });
};