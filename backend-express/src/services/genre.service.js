import Genre from '../models/Genre.js';

export const getAllGenres = async () => {
  const genres = await Genre.find();
  return genres.map((genre) => ({
    id: genre._id.toString(),
    name: genre.name,
  }));
};