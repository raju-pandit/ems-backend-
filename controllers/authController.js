import crypto from 'node:crypto';
import { z } from 'zod';
import User from '../models/User.js';
import { ApiError } from '../middleware/errorMiddleware.js';

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

const getTokenSecret = () =>
  process.env.JWT_SECRET || process.env.AUTH_SECRET || 'bmdu-people-auth-secret-2026';

const getDefaultAdmin = () => ({
  name: 'Admin User',
  email: (process.env.ADMIN_EMAIL || 'admin@bmdudigital.com').trim().toLowerCase(),
  password: process.env.ADMIN_PASSWORD || 'bmdu-admin-2026',
  role: 'Admin',
});

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
};

const verifyPassword = (password, storedHash) => {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
};

const toBase64Url = (input) =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const signAuthToken = (user) => {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: String(user._id || user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  );
  const signature = crypto
    .createHmac('sha256', getTokenSecret())
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${payload}.${signature}`;
};

const verifyAuthToken = (token) => {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = crypto
    .createHmac('sha256', getTokenSecret())
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(Buffer.from(normalized, 'base64').toString('utf8'));
    if (!decoded?.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
};

const loginSchema = z.object({
  email: z.string({ error: 'Work email is required.' }).trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string({ error: 'Password is required.' }).min(6, 'Password must be at least 6 characters.'),
});

const registerSchema = z.object({
  name: z
    .string({ error: 'Full name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name cannot exceed 100 characters.'),
  email: z.string({ error: 'Work email is required.' }).trim().toLowerCase().email('Enter a valid email address.'),
  password: z
    .string({ error: 'Password is required.' })
    .min(6, 'Password must be at least 6 characters.')
    .max(100, 'Password cannot exceed 100 characters.'),
});

const formatUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role || 'Admin',
});

// Authenticate existing user or auto-seed default admin on first login
export const loginUser = async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new ApiError(400, parsed.error.issues[0]?.message || 'Invalid credentials payload.'));
    }

    const { email, password } = parsed.data;
    const defaultAdmin = getDefaultAdmin();

    let user = await User.findOne({ email });
    if (!user && email === defaultAdmin.email && password === defaultAdmin.password) {
      user = await User.create({
        name: defaultAdmin.name,
        email: defaultAdmin.email,
        passwordHash: hashPassword(defaultAdmin.password),
        role: defaultAdmin.role,
      });
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return next(new ApiError(401, 'Invalid email or password.'));
    }

    const safeUser = formatUser(user);
    const token = signAuthToken(safeUser);

    return res.status(200).json({
      success: true,
      message: 'Signed in successfully.',
      token,
      user: safeUser,
    });
  } catch (error) {
    return next(error);
  }
};

// Create a new admin user account and issue a signed session token
export const registerUser = async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new ApiError(400, parsed.error.issues[0]?.message || 'Invalid registration details.'));
    }

    const { name, email, password } = parsed.data;
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return next(new ApiError(409, 'An account with this email already exists.'));
    }

    const created = await User.create({
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'Admin',
    });

    const safeUser = formatUser(created);
    const token = signAuthToken(safeUser);

    return res.status(201).json({
      success: true,
      message: 'Admin account created and signed in.',
      token,
      user: safeUser,
    });
  } catch (error) {
    return next(error);
  }
};

// Verify Bearer token and return active user profile
export const getCurrentUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const decoded = verifyAuthToken(token);

    if (!decoded) {
      return next(new ApiError(401, 'Invalid or expired authentication session.'));
    }

    return res.status(200).json({
      success: true,
      user: {
        id: decoded.sub,
        name: decoded.name,
        email: decoded.email,
        role: decoded.role || 'Admin',
      },
    });
  } catch (error) {
    return next(error);
  }
};
