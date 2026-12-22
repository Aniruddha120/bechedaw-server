import { Router, Response } from "express";
import Stripe from "stripe";
import crypto from "crypto";
import { env } from "../../config/env";
import { Order } from "../../models/Order";
import { Payment } from "../../models/Payment";
import { Listing } from "../../models/Listing";
import { Notification } from "../../models/Notification";
import { AuthenticatedRequest, requireAuth, requireRole } from "../../middleware/auth";

const router = Router();
const stripe = env.stripeSecretKey ? new Stripe(env.stripeSecretKey) : null;

// Initiate Stripe checkout session (or simulated verified session if Stripe key is not configured)
router.post(
  "/create-checkout",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { orderId } = req.body;
      if (!orderId) {
        res.status(400).json({ success: false, message: "Order ID is required" });
        return;
      }

      const order = await Order.findById(orderId).populate("listingId", "title images");
      if (!order) {
        res.status(404).json({ success: false, message: "Order not found" });
        return;
      }

      if (String(order.buyerId) !== String(req.user!._id)) {
        res.status(403).json({ success: false, message: "Forbidden: Not your order" });
        return;
      }

      if (order.status === "cancelled" || order.status === "refunded") {
        res.status(400).json({
          success: false,
          message: "Cannot initiate payment for a cancelled or refunded order",
        });
        return;
      }

      if (order.paymentStatus === "paid") {
        res.status(400).json({ success: false, message: "Order is already paid" });
        return;
      }

      const existingPaid = await Payment.findOne({ orderId: order._id, status: "paid" });
      if (existingPaid) {
        res.status(400).json({ success: false, message: "Duplicate payment prevented" });
        return;
      }

      const transactionId = `TXN-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

      if (stripe) {
        const listingDoc = order.listingId as unknown as { title?: string };
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          line_items: [
            {
              price_data: {
                currency: "bdt",
                product_data: {
                  name: listingDoc?.title || "Bechedaw Marketplace Item",
                },
                unit_amount: Math.round(order.amount * 100),
              },
              quantity: 1,
            },
          ],
          metadata: {
            orderId: String(order._id),
            transactionId,
          },
          success_url: `${env.clientUrl}/dashboard/user/orders/${order._id}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${env.clientUrl}/dashboard/user/orders/${order._id}?payment=cancelled`,
        });

        await Payment.create({
          orderId: order._id,
          transactionId,
          amount: order.amount,
          method: "stripe",
          status: "pending",
          gatewayResponse: { sessionId: session.id },
        });

        res.json({ success: true, url: session.url, sessionId: session.id, transactionId });
        return;
      }

      // Fallback when STRIPE_SECRET_KEY is not set in local dev: return a local verification token
      await Payment.create({
        orderId: order._id,
        transactionId,
        amount: order.amount,
        method: "stripe-sandbox",
        status: "pending",
        gatewayResponse: { mode: "sandbox" },
      });

      res.json({
        success: true,
        sandbox: true,
        transactionId,
        verifyUrl: `${env.clientUrl}/dashboard/user/orders/${order._id}?payment=success&txn=${transactionId}`,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to initiate payment",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Server-side payment verification
router.post(
  "/verify",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { orderId, sessionId, transactionId } = req.body;
      const order = await Order.findById(orderId);
      if (!order) {
        res.status(404).json({ success: false, message: "Order not found" });
        return;
      }

      if (String(order.buyerId) !== String(req.user!._id)) {
        res.status(403).json({ success: false, message: "Forbidden: Not your order" });
        return;
      }

      if (order.paymentStatus === "paid") {
        res.json({ success: true, message: "Order already verified as paid", order });
        return;
      }

      if (stripe && sessionId) {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.payment_status !== "paid") {
          res.status(400).json({ success: false, message: "Payment not completed on Stripe" });
          return;
        }
        await Payment.findOneAndUpdate(
          { orderId: order._id, transactionId: session.metadata?.transactionId },
          { status: "paid", gatewayResponse: { sessionId: session.id, paymentStatus: session.payment_status } }
        );
      } else if (transactionId) {
        const payment = await Payment.findOne({ orderId: order._id, transactionId });
        if (!payment) {
          res.status(404).json({ success: false, message: "Payment record not found" });
          return;
        }
        payment.status = "paid";
        await payment.save();
      } else {
        res.status(400).json({ success: false, message: "Missing verification parameters" });
        return;
      }

      order.paymentStatus = "paid";
      order.status = "confirmed";
      await order.save();

      await Listing.findByIdAndUpdate(order.listingId, { status: "sold" });

      await Notification.create({
        userId: order.buyerId,
        type: "payment",
        title: "Payment successful",
        message: `Your payment of ৳${order.amount.toLocaleString()} was successful. Order confirmed.`,
        link: `/dashboard/user/orders/${order._id}`,
      });

      res.json({ success: true, message: "Payment verified and order confirmed", order });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Payment verification failed",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Payment history for current user (buyer)
router.get(
  "/my-payments",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userOrders = await Order.find({ buyerId: req.user!._id }).select("_id");
      const orderIds = userOrders.map((o) => o._id);
      const payments = await Payment.find({ orderId: { $in: orderIds } })
        .populate("orderId", "listingId amount status paymentStatus")
        .sort({ createdAt: -1 });
      res.json({ success: true, payments });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch payment history",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: All transactions
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const payments = await Payment.find()
        .populate({
          path: "orderId",
          populate: [
            { path: "buyerId", select: "name email" },
            { path: "sellerId", select: "name email businessName" },
            { path: "listingId", select: "title" },
          ],
        })
        .sort({ createdAt: -1 });
      res.json({ success: true, payments });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch transactions",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
