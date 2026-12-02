import express from 'express';
import {
  bulkDeleteEmployees,
  createEmployee,
  deleteEmployee,
  getEmployeeById,
  getEmployees,
  importEmployees,
  updateEmployee,
} from '../controllers/employeeController.js';

const router = express.Router();

router.post('/import', importEmployees);
router.post('/bulk-delete', bulkDeleteEmployees);
router.route('/').get(getEmployees).post(createEmployee);
router.route('/:id').get(getEmployeeById).put(updateEmployee).delete(deleteEmployee);

export default router;
