import * as employeeService from '../services/employee.service.js';

export const getEmployees = async (req, res, next) => {
  try {
    const result = await employeeService.getEmployees(req.query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getEmployeeById = async (req, res, next) => {
  try {
    const result = await employeeService.getEmployeeById(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const createEmployee = async (req, res, next) => {
  try {
    const result = await employeeService.createEmployee(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateEmployee = async (req, res, next) => {
  try {
    const result = await employeeService.updateEmployee(req.params.id, req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteEmployee = async (req, res, next) => {
  try {
    await employeeService.deleteEmployee(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const lockEmployee = async (req, res, next) => {
  try {
    const result = await employeeService.lockEmployee(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const unlockEmployee = async (req, res, next) => {
  try {
    const result = await employeeService.unlockEmployee(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    await employeeService.changePassword(req.params.id, req.body.newPassword);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const transferBranch = async (req, res, next) => {
  try {
    const cinemaId = req.body?.cinemaId || req.body?.cinema;
    const result = await employeeService.transferBranch(req.params.id, cinemaId);
    res.json(result);
  } catch (error) {
    next(error);
  }
};