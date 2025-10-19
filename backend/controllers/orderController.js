const Order = require("../models/Order");
const User = require("../models/User");
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

// Folder for invoices
const INVOICE_DIR = path.join(__dirname, "..", "invoices");
if (!fs.existsSync(INVOICE_DIR)) fs.mkdirSync(INVOICE_DIR);

// Helper: Generate invoice PDF
async function generateInvoicePDF(order) {
  return new Promise((resolve, reject) => {
    try {
      const fileName = `invoice-${order._id}.pdf`;
      const filePath = path.join(INVOICE_DIR, fileName);

      const doc = new PDFDocument({ margin: 40 });
      const stream = fs.createWriteStream(filePath);
      doc.pipe(stream);

      doc.fontSize(20).text("INVOICE", { align: "center" }).moveDown();
      doc.fontSize(12).text(`Order ID: ${order._id}`);
      doc.text(`Date: ${new Date(order.createdAt).toLocaleString()}`);
      doc.text(`Status: ${order.status}`).moveDown();
      doc.text(`Customer: ${order.user.name}`);
      doc.text(`Email: ${order.user.email}`).moveDown();

      doc.text("Items:");
      order.items.forEach((it, i) => {
        doc.text(`${i + 1}. ${it.name} - ${it.quantity} x $${it.price}`);
      });

      doc.moveDown().text(`Total: $${order.amount}`, { align: "right" });
      doc
        .moveDown(2)
        .fontSize(10)
        .text("Thank you for your purchase!", { align: "center" });
      doc.end();

      stream.on("finish", () => resolve(filePath));
      stream.on("error", reject);
    } catch (err) {
      reject(err);
    }
  });
}

// Create Order
exports.createOrder = async (req, res) => {
  try {
    const { items } = req.body;
    const amount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const order = await Order.create({ user: req.user._id, items, amount });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Create Checkout Session
exports.createCheckoutSession = async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId).populate("user");
    if (!order) return res.status(404).json({ error: "Order not found" });

    // Create or reuse Stripe customer
    let stripeCustomerId = order.user.stripeCustomerId;
    if (!stripeCustomerId) {
      const existing = await stripe.customers.list({
        email: order.user.email,
        limit: 1,
      });
      if (existing.data.length > 0) stripeCustomerId = existing.data[0].id;
      else {
        const customer = await stripe.customers.create({
          email: order.user.email,
          name: order.user.name,
        });
        stripeCustomerId = customer.id;
      }
      order.user.stripeCustomerId = stripeCustomerId;
      await order.user.save();
    }

    // Generate draft invoice
    if (!order.invoiceCreated) {
      const pdfPath = await generateInvoicePDF(order);
      order.invoicePath = pdfPath;
      order.invoiceCreated = true;
      await order.save();
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      customer: stripeCustomerId,
      line_items: order.items.map((it) => ({
        price_data: {
          currency: "usd",
          product_data: { name: it.name },
          unit_amount: it.price * 100,
        },
        quantity: it.quantity,
      })),
      mode: "payment",
      invoice_creation: { enabled: true },
      success_url: `${process.env.FRONTEND_URL}?success=true&session_id={CHECKOUT_SESSION_ID}&orderId=${order._id}`,
      cancel_url: `${process.env.FRONTEND_URL}?cancel=true`,
    });

    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Verify Payment
exports.verifyPayment = async (req, res) => {
  try {
    const { sessionId, orderId } = req.body;
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid")
      return res.status(400).json({ error: "Payment not completed" });

    const order = await Order.findById(orderId).populate("user");
    order.status = "paid";
    order.invoiceFinalized = true;

    // Generate new PDF invoice
    const pdfPath = await generateInvoicePDF(order);
    order.invoicePath = pdfPath;
    await order.save();

    // ✅ Convert local path to public URL
    const fileName = path.basename(pdfPath);
    const invoiceUrl = `${process.env.BACKEND_URL || "http://localhost:4000"}/invoices/${fileName}`;

    res.json({
      message: "Payment successful",
      invoiceUrl, // <-- send URL instead of file path
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
