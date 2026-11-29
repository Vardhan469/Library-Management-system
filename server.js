const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "data", "db.json");
const READ_ONLY_DEMO = process.env.VERCEL === "1";
const DEMO_DB = require("./data/db.json");

app.use(express.json());
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/app.js", (req, res) => res.sendFile(path.join(__dirname, "app.js")));
app.get("/styles.css", (req, res) => res.sendFile(path.join(__dirname, "styles.css")));

function readDB() {
  if (READ_ONLY_DEMO) return JSON.parse(JSON.stringify(DEMO_DB));
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}
function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}
function nextId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}
function bad(res, message, status = 400) {
  return res.status(status).json({ error: message });
}

app.get("/api/config", (req, res) => {
  res.json({ readOnly: READ_ONLY_DEMO });
});

app.get("/api/stats", (req, res) => {
  const db = readDB();
  const issued = db.issues.filter(x => !x.returnDate).length;
  const reserved = (db.bookings || []).filter(x => x.status === "booked").length;
  res.json({
    totalBooks: db.books.reduce((sum, b) => sum + b.quantity, 0),
    titles: db.books.length,
    available: db.books.reduce((sum, b) => sum + b.available, 0),
    issued,
    reserved,
    transactions: db.issues.length
  });
});

app.get("/api/books", (req, res) => {
  const db = readDB();
  const q = String(req.query.q || "").toLowerCase().trim();
  const books = db.books.filter(b =>
    !q || [b.title, b.author, b.isbn, b.category].some(v => String(v).toLowerCase().includes(q))
  );
  res.json(books);
});

app.post("/api/books", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const { title, author, isbn, category = "General", quantity } = req.body;
  const qty = Number(quantity);
  if (!title?.trim() || !author?.trim() || !isbn?.trim() || !Number.isInteger(qty) || qty < 1)
    return bad(res, "Enter a title, author, ISBN and a quantity of at least 1.");
  const db = readDB();
  if (db.books.some(b => b.isbn.toLowerCase() === isbn.trim().toLowerCase()))
    return bad(res, "A book with this ISBN already exists.");
  const book = { id: nextId(db.books), title: title.trim(), author: author.trim(),
    isbn: isbn.trim(), category: category.trim() || "General", quantity: qty, available: qty };
  db.books.push(book); writeDB(db);
  res.status(201).json(book);
});

app.put("/api/books/:id", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const db = readDB();
  const book = db.books.find(b => b.id === Number(req.params.id));
  if (!book) return bad(res, "Book not found.", 404);
  const { title, author, isbn, category, quantity } = req.body;
  const qty = Number(quantity);
  if (!title?.trim() || !author?.trim() || !isbn?.trim() || !Number.isInteger(qty) || qty < 1)
    return bad(res, "Please provide valid book details and quantity.");
  if (db.books.some(b => b.id !== book.id && b.isbn.toLowerCase() === isbn.trim().toLowerCase()))
    return bad(res, "Another book already uses this ISBN.");
  const borrowed = book.quantity - book.available;
  if (qty < borrowed) return bad(res, `Quantity cannot be less than ${borrowed} rented or reserved copy/copies.`);
  Object.assign(book, { title: title.trim(), author: author.trim(), isbn: isbn.trim(),
    category: (category || "General").trim(), quantity: qty, available: qty - borrowed });
  writeDB(db); res.json(book);
});

app.delete("/api/books/:id", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const db = readDB();
  const id = Number(req.params.id);
  const book = db.books.find(b => b.id === id);
  if (!book) return bad(res, "Book not found.", 404);
  if (book.available !== book.quantity) return bad(res, "Return rented copies and cancel bookings before deleting this book.");
  db.books = db.books.filter(b => b.id !== id);
  writeDB(db); res.json({ message: "Book deleted." });
});

app.get("/api/issues", (req, res) => {
  const db = readDB();
  res.json(db.issues.map(issue => ({ ...issue, bookTitle: db.books.find(b => b.id === issue.bookId)?.title || "Deleted book" }))
    .sort((a, b) => b.id - a.id));
});

app.get("/api/bookings", (req, res) => {
  const db = readDB();
  const bookings = db.bookings || [];
  res.json(bookings.map(booking => ({
    ...booking,
    bookTitle: db.books.find(book => book.id === booking.bookId)?.title || "Deleted book"
  })).sort((a, b) => {
    const activeOrder = Number(a.status !== "booked") - Number(b.status !== "booked");
    return activeOrder || a.bookingAt.localeCompare(b.bookingAt) || b.id - a.id;
  }));
});

app.get("/api/sales", (req, res) => {
  const db = readDB();
  res.json((db.sales || []).map(sale => ({
    ...sale,
    bookTitle: db.books.find(book => book.id === sale.bookId)?.title || "Deleted book"
  })).sort((a, b) => b.saleDate.localeCompare(a.saleDate) || b.id - a.id));
});

app.get("/api/reviews", (req, res) => {
  const db = readDB();
  res.json((db.reviews || []).map(review => ({
    ...review,
    bookTitle: db.books.find(book => book.id === review.bookId)?.title || "Deleted book"
  })).sort((a, b) => b.reviewDate.localeCompare(a.reviewDate) || b.id - a.id));
});

app.post("/api/bookings", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const { bookId, customerName, customerId, bookingAt } = req.body;
  const bookingDate = new Date(bookingAt);
  if (!Number.isFinite(bookingDate.getTime()) || bookingDate.getTime() < Date.now())
    return bad(res, "Choose a booking date and time in the future.");
  if (!customerName?.trim() || !customerId?.trim())
    return bad(res, "Enter the customer's name and member ID.");
  const db = readDB();
  const book = db.books.find(item => item.id === Number(bookId));
  if (!book) return bad(res, "Select a valid book.");
  if (book.available < 1) return bad(res, "This book is not available to reserve.");
  if (!db.bookings) db.bookings = [];
  const booking = {
    id: nextId(db.bookings),
    bookId: book.id,
    customerName: customerName.trim(),
    customerId: customerId.trim(),
    bookingAt: bookingDate.toISOString(),
    status: "booked",
    rentalId: null
  };
  book.available -= 1;
  db.bookings.push(booking);
  writeDB(db);
  res.status(201).json(booking);
});

app.post("/api/bookings/:id/cancel", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const db = readDB();
  const booking = (db.bookings || []).find(item => item.id === Number(req.params.id));
  if (!booking) return bad(res, "Booking not found.", 404);
  if (booking.status !== "booked") return bad(res, "Only active bookings can be cancelled.");
  const book = db.books.find(item => item.id === booking.bookId);
  if (book) book.available = Math.min(book.quantity, book.available + 1);
  booking.status = "cancelled";
  booking.cancelledAt = new Date().toISOString();
  writeDB(db);
  res.json(booking);
});

app.post("/api/bookings/:id/rent", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const db = readDB();
  const booking = (db.bookings || []).find(item => item.id === Number(req.params.id));
  if (!booking) return bad(res, "Booking not found.", 404);
  if (booking.status !== "booked") return bad(res, "This booking is no longer active.");
  if (new Date(booking.bookingAt).getTime() > Date.now())
    return bad(res, "This booking is not ready to rent yet.");
  const book = db.books.find(item => item.id === booking.bookId);
  if (!book) return bad(res, "The booked book no longer exists.", 404);
  const rentalDate = new Date();
  const dueDate = new Date(rentalDate);
  dueDate.setDate(dueDate.getDate() + 14);
  const dateKey = date => {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  };
  const issue = {
    id: nextId(db.issues),
    bookId: book.id,
    studentName: booking.customerName,
    studentId: booking.customerId,
    issueDate: dateKey(rentalDate),
    dueDate: dateKey(dueDate),
    returnDate: null
  };
  db.issues.push(issue);
  booking.status = "rented";
  booking.rentalId = issue.id;
  booking.rentedAt = new Date().toISOString();
  writeDB(db);
  res.status(201).json(issue);
});

app.post("/api/issues", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const { bookId, studentName, studentId, issueDate, dueDate } = req.body;
  const db = readDB();
  const book = db.books.find(b => b.id === Number(bookId));
  if (!book) return bad(res, "Select a valid book.");
  if (book.available < 1) return bad(res, "This book is currently unavailable.");
  if (!studentName?.trim() || !studentId?.trim() || !issueDate || !dueDate)
    return bad(res, "Complete all student and date fields.");
  if (dueDate < issueDate) return bad(res, "Due date cannot be earlier than issue date.");
  const issue = { id: nextId(db.issues), bookId: book.id, studentName: studentName.trim(),
    studentId: studentId.trim(), issueDate, dueDate, returnDate: null };
  book.available -= 1; db.issues.push(issue); writeDB(db);
  res.status(201).json(issue);
});

app.post("/api/issues/:id/return", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const db = readDB();
  const issue = db.issues.find(x => x.id === Number(req.params.id));
  if (!issue) return bad(res, "Issue record not found.", 404);
  if (issue.returnDate) return bad(res, "This book has already been returned.");
  const book = db.books.find(b => b.id === issue.bookId);
  if (book) book.available = Math.min(book.quantity, book.available + 1);
  issue.returnDate = new Date().toISOString().slice(0, 10);
  writeDB(db); res.json(issue);
});

app.post("/api/sales", (req, res) => {
  if (READ_ONLY_DEMO) return bad(res, "This hosted demo is read-only.", 403);
  const { bookId, quantity, unitPrice, saleDate } = req.body;
  const qty = Number(quantity);
  const price = Number(unitPrice);
  const parsedDate = new Date(`${saleDate}T00:00:00.000Z`);
  if (!Number.isInteger(qty) || qty < 1 || !Number.isFinite(price) || price <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(String(saleDate)) ||
      !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== saleDate)
    return bad(res, "Enter a valid quantity, unit price and sale date.");
  const db = readDB();
  const book = db.books.find(item => item.id === Number(bookId));
  if (!book) return bad(res, "Select a valid book.");
  if (!db.sales) db.sales = [];
  const sale = {
    id: nextId(db.sales),
    bookId: book.id,
    quantity: qty,
    unitPrice: Math.round(price * 100) / 100,
    saleDate
  };
  db.sales.push(sale);
  writeDB(db);
  res.status(201).json({ ...sale, bookTitle: book.title });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
if (require.main === module) {
  app.listen(PORT, () => console.log(`Library Management System running at http://localhost:${PORT}`));
}

module.exports = app;
