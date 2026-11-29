# Libra — Library Management System

A responsive full-stack library management application built with **HTML, CSS, JavaScript, Node.js and Express**.

## Features
- Demo login with a fixed phone number and OTP.
- Dashboard with total copies, available copies, issued copies and title counts.
- Add, edit, delete and search books (title, author, ISBN or category).
- Check copy availability at a glance.
- Rent books to students with student ID, rental date and due date.
- Record returns and automatically update available copy counts.
- Track rentals by due date, including due-soon and overdue status.
- Transaction history with current issue/return status.
- Reserve available books for a selected date and time; cancel reservations or convert ready bookings into rentals.
- Record book sales and review monthly quantities and revenue without changing rental stock.
- Browse sample customer ratings and reviews, with average ratings and a book filter.
- Persistent JSON file storage; no separate database installation required.
- Input validation and safeguards against deleting borrowed books or reducing stock below the number of issued copies.

## Demo login
- Phone number: `9876543210`
- OTP: `123456`
- This login is checked in the browser for demonstration only. It is not secure authentication and must not be used to protect real data.

## Requirements
- Node.js 18+ and npm

## Run locally
1. Extract or clone this repository.
2. Open a terminal in the project directory.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Open **http://localhost:3000** in your browser.

For development with automatic server restart:
```bash
npm run dev
```

## Project structure
```text
library-management-system/
├── .gitignore
├── app.js
├── data/
│   └── db.json
├── index.html
├── package.json
├── server.js
├── styles.css
├── vercel.json
└── README.md
```

## API overview
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/stats` | Dashboard statistics |
| GET | `/api/books?q=` | List/search books |
| POST | `/api/books` | Add a book |
| PUT | `/api/books/:id` | Edit a book |
| DELETE | `/api/books/:id` | Delete a book |
| GET | `/api/issues` | List issue/return records |
| POST | `/api/issues` | Issue a book |
| POST | `/api/issues/:id/return` | Record a return |
| GET | `/api/bookings` | List reservations |
| POST | `/api/bookings` | Reserve an available book |
| POST | `/api/bookings/:id/cancel` | Cancel a reservation and release its copy |
| POST | `/api/bookings/:id/rent` | Convert a ready reservation into a rental |
| GET | `/api/sales` | List sales records |
| POST | `/api/sales` | Record a sale (separate from rental inventory) |
| GET | `/api/reviews` | List sample customer reviews (read-only) |

## Notes
- The app starts with sample books, rentals, bookings, sales and reviews in `data/db.json`; local changes are saved there. Back up this file regularly.
- Vercel runs this project as a read-only demo because its function filesystem is not persistent. Sample data is bundled with the deployment; add, edit, issue and return actions are disabled there. Local runs remain editable.
- This starter project is intended for a local academic/demo deployment. For production use, add authentication, role-based access, a database such as PostgreSQL, audit logging and backups.
