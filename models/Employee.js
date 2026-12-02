import mongoose from 'mongoose';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Employee name is required'],
      trim: true,
      minlength: [2, 'Employee name must be at least 2 characters'],
      maxlength: [100, 'Employee name cannot exceed 100 characters'],
      validate: {
        validator: (value) => NAME_REGEX.test(value),
        message: 'Employee name must contain letters only',
      },
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: [150, 'Email address cannot exceed 150 characters'],
      validate: {
        validator: (value) => EMAIL_REGEX.test(value),
        message: 'Please provide a valid email address',
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: [25, 'Phone number cannot exceed 25 characters'],
      validate: {
        validator: isValidPhone,
        message: 'Enter a valid 10-digit mobile number (e.g. +91 9876543210)',
      },
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      minlength: [2, 'Department must be at least 2 characters'],
      maxlength: [80, 'Department cannot exceed 80 characters'],
      validate: {
        validator: (value) => DEPARTMENT_REGEX.test(value),
        message: 'Department must contain valid letters',
      },
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
      minlength: [2, 'Designation must be at least 2 characters'],
      maxlength: [80, 'Designation cannot exceed 80 characters'],
      validate: {
        validator: (value) => DESIGNATION_REGEX.test(value),
        message: 'Designation must contain valid text',
      },
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
      validate: {
        validator: (value) => value instanceof Date && !Number.isNaN(value.getTime()),
        message: 'Please provide a valid joining date',
      },
    },
    status: {
      type: String,
      enum: {
        values: ['Active', 'Inactive'],
        message: 'Status must be either Active or Inactive',
      },
      default: 'Active',
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

employeeSchema.index({ department: 1, status: 1 });
employeeSchema.index({ name: 1 });
employeeSchema.index({ joiningDate: -1 });
employeeSchema.index({ createdAt: -1 });

const Employee = mongoose.model('Employee', employeeSchema);

export default Employee;
