const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const path = require("path");
const connectDB = require("./config/db");

dotenv.config();
connectDB();

const app = express();
app.use(express.json());
app.use(cors());

// ✅ API Routes
app.use("/api", require("./routes/authRoutes"));
app.use("/api/order", require("./routes/orderRoutes"));

// ✅ Serve frontend (index.html)
app.use(express.static(path.join(__dirname, "../frontend")));

// Serve invoice folder statically
app.use("/invoices", express.static(path.join(__dirname, "invoices")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
