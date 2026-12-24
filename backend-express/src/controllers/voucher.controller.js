import * as voucherService from '../services/voucher.service.js';

export const getAllVouchers = async (req, res, next) => {
  try {
    res.json(await voucherService.getAllVouchers());
  } catch (error) {
    next(error);
  }
};

export const getVoucherById = async (req, res, next) => {
  try {
    res.json(await voucherService.getVoucherById(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const createVoucher = async (req, res, next) => {
  try {
    res.json(await voucherService.createVoucher(req.body));
  } catch (error) {
    next(error);
  }
};

export const updateVoucher = async (req, res, next) => {
  try {
    res.json(await voucherService.updateVoucher(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const activateVoucher = async (req, res, next) => {
  try {
    res.json(await voucherService.activateVoucher(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const suspendVoucher = async (req, res, next) => {
  try {
    res.json(await voucherService.suspendVoucher(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const deleteVoucher = async (req, res, next) => {
  try {
    await voucherService.deleteVoucher(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const applyVoucherTest = async (req, res, next) => {
  try {
    const { code, originalPrice, ticketCount } = req.query;
    const discountedPrice = await voucherService.applyVoucher(
      code,
      Number(originalPrice),
      Number(ticketCount)
    );
    res.json(discountedPrice);
  } catch (error) {
    next(error);
  }
};

export const getApplicableVouchers = async (req, res, next) => {
  try {
    const { originalPrice, ticketCount } = req.query;
    res.json(await voucherService.getApplicableVouchers(originalPrice, ticketCount));
  } catch (error) {
    next(error);
  }
};