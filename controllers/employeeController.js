import mongoose from 'mongoose';
import { z } from 'zod';
import Employee from '../models/Employee.js';
import { ApiError } from '../middleware/errorMiddleware.js';

const PHONE_ALLOWED_CHARS_REGEX = /^[+\d\s().-]+$/;
const NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]*$/;
const DEPARTMENT_REGEX = /^(?=.*[A-Za-z]{2,})[A-Za-z\s&/.-]+$/;
const DESIGNATION_REGEX = /^(?=.*[A-Za-z]{2,})[A-Za-z0-9\s&/.,'-]+$/;

const isValidPhone = (value) => {
  if (!PHONE_ALLOWED_CHARS_REGEX.test(value)) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('+91')) {
    const localDigits = trimmed.slice(3).replace(/\D/g, '');
    return /^[6-9]\d{9}$/.test(localDigits);
  }
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 10 && digits.length <= 15;
  }
  return /^[6-9]\d{9}$/.test(digits);
};

const emptyToUndefined = (value) => (value === '' ? undefined : value);

const baseEmployeeShape = {
  name: z
    .string({ error: 'Employee name is required' })
    .trim()
    .min(2, 'Employee name must be at least 2 characters')
    .max(100, 'Employee name cannot exceed 100 characters')
    .regex(NAME_REGEX, 'Employee name must contain letters only'),
  email: z
    .string({ error: 'Email address is required' })
    .trim()
    .toLowerCase()
    .max(150, 'Email address cannot exceed 150 characters')
    .email('Please provide a valid email address'),
  phone: z
    .string({ error: 'Phone number is required' })
    .trim()
    .max(25, 'Phone number cannot exceed 25 characters')
    .refine(isValidPhone, 'Enter a valid 10-digit mobile number (e.g. +91 9876543210)'),
  department: z
    .string({ error: 'Department is required' })
    .trim()
    .min(2, 'Department must be at least 2 characters')
    .max(80, 'Department cannot exceed 80 characters')
    .regex(DEPARTMENT_REGEX, 'Department must contain valid letters'),
  designation: z
    .string({ error: 'Designation is required' })
    .trim()
    .min(2, 'Designation must be at least 2 characters')
    .max(80, 'Designation cannot exceed 80 characters')
    .regex(DESIGNATION_REGEX, 'Designation must contain valid text'),
  joiningDate: z
    .union(
      [
        z.string({ error: 'Joining date is required' }).trim().min(1, 'Joining date is required'),
        z.date(),
      ],
      { error: 'Please provide a valid joining date' }
    )
    .transform((value, ctx) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        ctx.addIssue({
          code: 'custom',
          message: 'Please provide a valid joining date',
        });
        return z.NEVER;
      }
      return date;
    }),
  status: z.enum(['Active', 'Inactive'], {
    error: 'Status must be either Active or Inactive',
  }),
};

const createEmployeeSchema = z.object({
  ...baseEmployeeShape,
  status: baseEmployeeShape.status.default('Active'),
});

const updateEmployeeSchema = z
  .object(baseEmployeeShape)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No valid employee fields provided for update.',
  });

const employeeQuerySchema = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  status: z.preprocess(
    emptyToUndefined,
    z
      .enum(['All', 'Active', 'Inactive'], {
        error: 'Status filter must be All, Active, or Inactive.',
      })
      .optional()
  ),
  department: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  sortBy: z.preprocess(
    emptyToUndefined,
    z
      .enum([
        'name',
        'email',
        'phone',
        'department',
        'designation',
        'joiningDate',
        'status',
        'createdAt',
      ])
      .optional()
      .default('createdAt')
  ),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(['asc', 'desc']).optional().default('desc')
  ),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).optional()),
  all: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
});

const objectIdSchema = z
  .string({ error: 'Invalid employee ID format.' })
  .refine((id) => mongoose.isValidObjectId(id), 'Invalid employee ID format.');

const bulkDeleteSchema = z.object({
  ids: z
    .array(
      z
        .string({ error: 'One or more employee IDs are invalid.' })
        .refine((id) => mongoose.isValidObjectId(id), 'One or more employee IDs are invalid.'),
      { error: 'Please provide a non-empty list of employee IDs.' }
    )
    .min(1, 'Please provide a non-empty list of employee IDs.'),
});

const importBatchSchema = z.object({
  employees: z
    .array(z.unknown(), { error: 'Import payload must include a non-empty employees array.' })
    .min(1, 'Import payload must include a non-empty employees array.')
    .max(1000, 'A single import batch cannot exceed 1000 rows.'),
});

const importRowSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  if (typeof raw.status === 'string') {
    const trimmed = raw.status.trim();
    if (!trimmed) {
      return { ...raw, status: 'Active' };
    }
    const lower = trimmed.toLowerCase();
    if (lower === 'active') return { ...raw, status: 'Active' };
    if (lower === 'inactive') return { ...raw, status: 'Inactive' };
  }
  return raw;
}, createEmployeeSchema);

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const computeDirectoryMeta = async () => {
  const [summary] = await Employee.aggregate([
    {
      $group: {
        _id: null,
        totalEmployees: { $sum: 1 },
        activeEmployees: {
          $sum: { $cond: [{ $eq: ['$status', 'Active'] }, 1, 0] },
        },
        inactiveEmployees: {
          $sum: { $cond: [{ $eq: ['$status', 'Inactive'] }, 1, 0] },
        },
        departments: { $addToSet: '$department' },
      },
    },
  ]);

  const departments = (summary?.departments || [])
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  return {
    stats: {
      totalEmployees: summary?.totalEmployees || 0,
      activeEmployees: summary?.activeEmployees || 0,
      inactiveEmployees: summary?.inactiveEmployees || 0,
      totalDepartments: departments.length,
    },
    departments,
  };
};

// POST /api/employees
export const createEmployee = asyncHandler(async (req, res) => {
  const payload = createEmployeeSchema.parse(req.body);

  const existing = await Employee.findOne({ email: payload.email }).lean();
  if (existing) {
    throw new ApiError(409, 'An employee with this email already exists.');
  }

  const employee = await Employee.create(payload);

  res.status(201).json({
    success: true,
    message: 'Employee created successfully.',
    data: employee,
  });
});

// GET /api/employees
export const getEmployees = asyncHandler(async (req, res) => {
  const { search, status, department, sortBy, sortOrder, page, limit, all } =
    employeeQuerySchema.parse(req.query);

  const filter = {};

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { name: regex },
      { email: regex },
      { phone: regex },
      { designation: regex },
    ];
  }

  if (status && status !== 'All') {
    filter.status = status;
  }

  if (department && department !== 'All') {
    filter.department = new RegExp(`^${escapeRegex(department)}$`, 'i');
  }

  const safeSortDirection = sortOrder === 'asc' ? 1 : -1;
  const sort = { [sortBy]: safeSortDirection, _id: safeSortDirection };

  const shouldPaginate = all !== 'true' && (page !== undefined || limit !== undefined);
  const parsedPage = page || 1;
  const parsedLimit = limit || 10;

  const query = Employee.find(filter).sort(sort);
  if (shouldPaginate) {
    query.skip((parsedPage - 1) * parsedLimit).limit(parsedLimit);
  }

  const [employees, filteredTotal, meta] = await Promise.all([
    query.lean(),
    Employee.countDocuments(filter),
    computeDirectoryMeta(),
  ]);

  const totalPages = shouldPaginate ? Math.max(1, Math.ceil(filteredTotal / parsedLimit)) : 1;

  res.status(200).json({
    success: true,
    count: employees.length,
    total: filteredTotal,
    page: shouldPaginate ? parsedPage : 1,
    limit: shouldPaginate ? parsedLimit : filteredTotal,
    totalPages,
    stats: meta.stats,
    departments: meta.departments,
    data: employees,
  });
});

// GET /api/employees/:id
export const getEmployeeById = asyncHandler(async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);

  const employee = await Employee.findById(id).lean();
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  res.status(200).json({
    success: true,
    data: employee,
  });
});

// PUT /api/employees/:id
export const updateEmployee = asyncHandler(async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);

  const employee = await Employee.findById(id);
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const updates = updateEmployeeSchema.parse(req.body);

  if (updates.email && updates.email !== employee.email) {
    const duplicate = await Employee.findOne({
      email: updates.email,
      _id: { $ne: employee._id },
    }).lean();
    if (duplicate) {
      throw new ApiError(409, 'An employee with this email already exists.');
    }
  }

  Object.assign(employee, updates);
  const updatedEmployee = await employee.save();

  res.status(200).json({
    success: true,
    message: 'Employee updated successfully.',
    data: updatedEmployee,
  });
});

// DELETE /api/employees/:id
export const deleteEmployee = asyncHandler(async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);

  const deletedEmployee = await Employee.findByIdAndDelete(id).lean();
  if (!deletedEmployee) {
    throw new ApiError(404, 'Employee not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Employee deleted successfully.',
    data: { _id: deletedEmployee._id },
  });
});

// POST /api/employees/bulk-delete
export const bulkDeleteEmployees = asyncHandler(async (req, res) => {
  const { ids } = bulkDeleteSchema.parse(req.body || {});

  const result = await Employee.deleteMany({ _id: { $in: ids } });

  res.status(200).json({
    success: true,
    message: `Deleted ${result.deletedCount} employee${result.deletedCount === 1 ? '' : 's'}.`,
    data: { deletedCount: result.deletedCount },
  });
});

// POST /api/employees/import
export const importEmployees = asyncHandler(async (req, res) => {
  const { employees } = importBatchSchema.parse(req.body || {});

  const existingRecords = await Employee.find({}, 'email').lean();
  const existingEmailSet = new Set(existingRecords.map((item) => item.email.toLowerCase()));
  const batchEmailSet = new Set();

  const docsToInsert = [];
  const failures = [];

  for (let index = 0; index < employees.length; index += 1) {
    const raw = employees[index];
    const rowNumber = raw?.rowNumber || index + 1;
    const rawEmail = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase() : '';

    const parsed = importRowSchema.safeParse(raw);
    if (!parsed.success) {
      failures.push({
        row: rowNumber,
        email: rawEmail || '(missing)',
        reason: parsed.error.issues.map((issue) => issue.message).join('; '),
      });
      continue;
    }

    const payload = parsed.data;
    if (existingEmailSet.has(payload.email) || batchEmailSet.has(payload.email)) {
      failures.push({
        row: rowNumber,
        email: payload.email,
        reason: `Duplicate email: ${payload.email}`,
      });
      continue;
    }

    batchEmailSet.add(payload.email);
    docsToInsert.push({ rowNumber, doc: payload });
  }

  let importedEmployees = [];
  if (docsToInsert.length > 0) {
    try {
      importedEmployees = await Employee.insertMany(
        docsToInsert.map((item) => item.doc),
        { ordered: false }
      );
    } catch (bulkError) {
      if (bulkError.insertedDocs) {
        importedEmployees = bulkError.insertedDocs;
      }
      if (Array.isArray(bulkError.writeErrors)) {
        for (const writeErr of bulkError.writeErrors) {
          const failedEntry = docsToInsert[writeErr.index];
          failures.push({
            row: failedEntry?.rowNumber || writeErr.index + 1,
            email: failedEntry?.doc?.email || '(unknown)',
            reason:
              writeErr.code === 11000
                ? 'An employee with this email already exists.'
                : writeErr.errmsg || 'Database insert error.',
          });
        }
      } else if (!bulkError.insertedDocs) {
        throw bulkError;
      }
    }
  }

  const importedCount = importedEmployees.length;
  const failedCount = failures.length;

  res.status(importedCount > 0 ? 201 : 400).json({
    success: importedCount > 0,
    message:
      importedCount > 0
        ? `Imported ${importedCount} employee${importedCount === 1 ? '' : 's'}${
            failedCount > 0 ? `, ${failedCount} skipped` : ''
          }.`
        : 'No employees were imported. All rows failed validation or had duplicate emails.',
    data: {
      importedCount,
      failedCount,
      importedEmployees,
      failures,
    },
  });
});
