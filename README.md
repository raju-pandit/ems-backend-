# BMDU People — Employee Management System

A full-stack **MERN** (MongoDB, Express, React, Node.js) Employee Management System for managing employee directories, departments, status updates, and bulk CSV/Excel imports.

---

## Live Demo

- **Frontend (Vercel):** https://ems-frontend-dun-eta.vercel.app/
- **Frontend Repo:** https://github.com/raju-pandit/ems-frontend-
- **Backend Repo:** https://github.com/raju-pandit/ems-backend-

### Default Admin Login
- **Email:** `bmdu@gmail.com`
- **Password:** `bmduadmin` *(you can also create a new admin account from **Request an account**)*

---

## Key Features

- **Authentication:** Sign In, Sign Out confirmation screen, protected routes, signed session tokens, and `bcryptjs` password hashing.
- **Workforce Dashboard:** Live summary cards for **Total**, **Active**, **Inactive**, and **Departments**.
- **Employee CRUD:** Add, view, edit, and delete employees in centered modals with Zod validation (`+91` 10-digit mobile checks) and creatable Department/Designation suggestions.
- **Search, Filter & Pagination:** Real-time debounced search, `All / Active / Inactive` filter, department filter, column sorting, and paginated rows (`10 / 25 / 50`).
- **Bulk Import & Export:** Upload `.csv` or `.xlsx` files with duplicate-email checks and per-row error reporting, or export filtered rows to CSV.

---

## Tech Stack

- **Frontend:** React (Vite), Tailwind CSS v4, React Router DOM, Axios, Zod, Lucide Icons, React Hot Toast, SheetJS (`xlsx`)
- **Backend:** Node.js, Express.js, MongoDB Atlas, Mongoose, `bcryptjs`, Zod, `cors`, `dotenv`

---

## Quick Local Setup

### 1. Clone Both Repositories

```bash
mkdir employee-management-system
cd employee-management-system

git clone https://github.com/raju-pandit/ems-backend-.git backend
git clone https://github.com/raju-pandit/ems-frontend-.git frontend
```

### 2. Run the Backend (`backend/`)

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_atlas_connection_string
CLIENT_URL=http://localhost:5173
```

Start the API server:

```bash
npm run dev
```

### 3. Run the Frontend (`frontend/`)

Open a new terminal:

```bash
cd frontend
npm install
```

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the React app:

```bash
npm run dev
```

Visit **http://localhost:5173** and sign in with `bmdu@gmail.com` / `bmduadmin`.

---

## API Overview

| Area | Endpoints |
| :--- | :--- |
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me` |
| **Employees** | `GET /api/employees`, `POST /api/employees`, `GET /api/employees/:id`, `PUT /api/employees/:id`, `DELETE /api/employees/:id` |
| **Bulk Actions** | `POST /api/employees/import`, `POST /api/employees/bulk-delete` |

---

## Deployment Notes

- **Backend (Render):** Build command `npm install`, start command `npm start`, set `MONGODB_URI`, `NODE_ENV=production`, and `CLIENT_URL=https://ems-frontend-dun-eta.vercel.app`.
- **Frontend (Vercel):** Framework `Vite`, build command `npm run build`, output `dist`, set `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
