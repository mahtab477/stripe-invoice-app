const express = require("express");
const router = express.Router();
const { protect } = require("../middlewares/authMiddleware");
const {
  createOrder,
  createCheckoutSession,
  verifyPayment,
} = require("../controllers/orderController");

router.post("/", protect, createOrder);
router.post(
  "/create-checkout-session/:orderId",
  protect,
  createCheckoutSession
);
router.post("/verify-payment", protect, verifyPayment);

router.get("/:orderId/invoice", protect, async (req, res) => {
  const Order = require("../models/Order");
  const order = await Order.findById(req.params.orderId);
  if (!order || !order.invoicePath)
    return res.status(404).json({ error: "Invoice not found" });
  res.download(order.invoicePath);
});

module.exports = router;
