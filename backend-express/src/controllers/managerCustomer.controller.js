import * as customerService from '../services/customer.service.js';

export const getAllCustomersForAdmin = async (req, res, next) => {
  try {
    res.json(await customerService.getAllCustomersForAdmin(req.query));
  } catch (error) {
    next(error);
  }
};

export const lockCustomerAccount = async (req, res, next) => {
  try {
    await customerService.blockCustomerAccount(req.params.customerId);
    res.status(200).send();
  } catch (error) {
    next(error);
  }
};

export const unblockCustomerAccount = async (req, res, next) => {
  try {
    await customerService.unblockCustomerAccount(req.params.customerId);
    res.status(200).send();
  } catch (error) {
    next(error);
  }
};

export const getCustomerDetail = async (req, res, next) => {
  try {
    res.json(await customerService.getCustomerDetail(req.params.customerId));
  } catch (error) {
    next(error);
  }
};