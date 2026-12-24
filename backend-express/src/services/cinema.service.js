import Cinema from '../models/Cinema.js';
import { cinemaFactory } from '../patterns/factory/cinemaFactory.js';
import ApiError from '../utils/apiError.util.js';

const toResponse = (cinema) => ({
  id: cinema._id.toString(),
  name: cinema.name,
  phoneNumber: cinema.phoneNumber || null,
  area: cinema.area || null,
  address: cinema.address || null,
  status: cinema.status,
});

export const getAllCinemas = async () => {
  const cinemas = await Cinema.find();
  return cinemas.map(toResponse);
};

export const getCinemaById = async (id) => {
  const cinema = await Cinema.findById(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');
  return toResponse(cinema);
};

export const createCinema = async (request) => {
  const cinema = cinemaFactory.createCinema(request);
  await cinema.save();
  return toResponse(cinema);
};

export const updateCinema = async (id, request) => {
  const cinema = await Cinema.findById(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');

  cinema.name = request.name;
  cinema.phoneNumber = request.phoneNumber;
  cinema.area = request.area;
  cinema.address = request.address;
  if (request.status) cinema.status = request.status;

  await cinema.save();
  return toResponse(cinema);
};

export const deleteCinema = async (id) => {
  const cinema = await Cinema.findByIdAndDelete(id);
  if (!cinema) throw new ApiError(404, 'Cinema not found');
};