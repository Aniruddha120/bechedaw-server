import { Router, Response } from "express";
import { Order } from "../../models/Order";
import { User } from "../../models/User";
import { Listing } from "../../models/Listing";
import { Notification } from "../../models/Notification";
import { Review } from "../../models/Review";
import { Payment } from "../../models/Payment";
import { AuthenticatedRequest, requireApprovedSeller, requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

// Create order (always retrieves price from DB, never trusts frontend amount)
router.post("/", requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { listingId, shippingAddress } = req.body;
    if (!listingId || !shippingAddress) {
      res.status(400).json({
        success: false,
        message: "Listing ID and shipping address are required",
      });
      return;
    }

    const listing = await Listing.findById(listingId);
    if (!listing || !["approved", "active"].includes(listing.status)) {
      res.status(404).json({ success: false, message: "Listing is not available for purchase" });
      return;
    }

    if (String(listing.sellerId) === String(req.user!._id)) {
      res.status(400).json({ success: false, message: "You cannot buy your own listing" });
      return;
    }

    const order = await Order.create({
      buyerId: req.user!._id,
      sellerId: listing.sellerId,
      listingId: listing._id,
      amount: listing.price,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress,
    });

    await Notification.create({
      userId: listing.sellerId,
      type: "order",
      title: "New order placed",
      message: `${req.user!.name} placed an order for "${listing.title}".`,
      link: "/dashboard/seller/sales",
    });

    res.status(201).json({ success: true, message: "Order created", order });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to create order",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Buyer: Get my orders (works for user and seller-as-buyer)
router.get(
  "/my-orders",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const orders = await Order.find({ buyerId: req.user!._id })
        .populate("listingId", "title images price condition location")
        .populate("sellerId", "name businessName email phone")
        .sort({ createdAt: -1 });
      res.json({ success: true, orders });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch orders",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Seller: Get sales orders
router.get(
  "/seller-sales",
  requireAuth,
  requireApprovedSeller,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const orders = await Order.find({ sellerId: req.user!._id })
        .populate("listingId", "title images price")
        .populate("buyerId", "name email phone address")
        .sort({ createdAt: -1 });
      res.json({ success: true, orders });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch seller sales",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: Get all orders
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { search, status, paymentStatus, from, to } = req.query;
      const query: Record<string, unknown> = {};
      if (status && typeof status === "string") query.status = status;
      if (paymentStatus && typeof paymentStatus === "string") query.paymentStatus = paymentStatus;
      if (from || to) {
        const dateFilter: Record<string, Date> = {};
        if (from && typeof from === "string") dateFilter.$gte = new Date(from);
        if (to && typeof to === "string") {
          const end = new Date(to);
          end.setHours(23, 59, 59, 999);
          dateFilter.$lte = end;
        }
        query.createdAt = dateFilter;
      }
      if (search && typeof search === "string" && search.trim()) {
        const term = search.trim();
        const regex = new RegExp(term, "i");
        const buyers = await User.find({
          $or: [{ name: regex }, { email: regex }],
        }).select("_id");
        const orClauses: Record<string, unknown>[] = [
          { buyerId: { $in: buyers.map((u) => u._id) } },
        ];
        if (/^[a-f\d]{24}$/i.test(term)) orClauses.push({ _id: term });
        query.$or = orClauses;
      }
      const orders = await Order.find(query)
        .populate("listingId", "title price")
        .populate("buyerId", "name email")
        .populate("sellerId", "name email businessName")
        .sort({ createdAt: -1 });
      res.json({ success: true, orders });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch all orders",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Get single order details
router.get("/:id", requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const order = await Order.findById(req.params.id)
      .populate("listingId", "title images price condition location")
      .populate("buyerId", "name email phone address")
      .populate("sellerId", "name email phone businessName");

    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }

    const isBuyer = String(order.buyerId._id) === String(req.user!._id);
    const isSeller = String(order.sellerId._id) === String(req.user!._id);
    const isAdmin = req.user!.role === "admin";
    if (!isBuyer && !isSeller && !isAdmin) {
      res.status(403).json({ success: false, message: "Forbidden" });
      return;
    }

    const review = await Review.findOne({ orderId: order._id });
    res.json({ success: true, order, review });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch order",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Update order status (Seller marks shipped/delivered, Buyer marks delivered, Admin refunds/cancels)
router.patch(
  "/:id/status",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { status } = req.body;
      const order = await Order.findById(req.params.id);
      if (!order) {
        res.status(404).json({ success: false, message: "Order not found" });
        return;
      }

      const isBuyer = String(order.buyerId) === String(req.user!._id);
      const isSeller = String(order.sellerId) === String(req.user!._id);
      const isAdmin = req.user!.role === "admin";

      if (isSeller && ["shipped", "delivered"].includes(status)) {
        order.status = status;
      } else if (isBuyer && status === "delivered" && order.status === "shipped") {
        order.status = "delivered";
      } else if (isBuyer && status === "cancelled" && order.paymentStatus === "unpaid") {
        order.status = "cancelled";
      } else if (isAdmin) {
        order.status = status;
        if (status === "refunded") {
          order.paymentStatus = "refunded";
        }
      } else {
        res.status(403).json({ success: false, message: "Unauthorized status transition" });
        return;
      }

      await order.save();
      if (order.status === "refunded" || order.status === "cancelled") {
        await Payment.updateMany({ orderId: order._id }, { status: "refunded" });
      }
      res.json({ success: true, message: "Order status updated", order });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update order status",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
