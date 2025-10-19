const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema({
  name: String,
  price: Number,
  quantity: Number,
});

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  items: [itemSchema],
  amount: Number,
  currency: { type: String, default: "usd" },
  status: { type: String, enum: ["pending", "paid"], default: "pending" },
  invoiceCreated: { type: Boolean, default: false },
  invoiceFinalized: { type: Boolean, default: false },
  invoicePath: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Order", orderSchema);
