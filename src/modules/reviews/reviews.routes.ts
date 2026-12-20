import { Router, Response } from "express";
import { Review } from "../../models/Review";
import { Order } from "../../models/Order";
import { AuthenticatedRequest, requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

// Create review (only for delivered order, once per order)
router.post("/", requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { orderId, rating, comment } = req.body;
    if (!orderId || !rating || !comment) {
      res.status(400).json({ success: false, message: "Order ID, rating, and comment are required" });
      return;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }

    if (String(order.buyerId) !== String(req.user!._id)) {
      res.status(403).json({ success: false, message: "Forbidden: Not your order" });
      return;
    }

    if (order.status !== "delivered") {
      res.status(400).json({
        success: false,
        message: "You can only review an order after it has been delivered",
      });
      return;
    }

    const existing = await Review.findOne({ orderId: order._id });
    if (existing) {
      res.status(409).json({ success: false, message: "You have already reviewed this order" });
      return;
    }

    const review = await Review.create({
      orderId: order._id,
      reviewerId: req.user!._id,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating: Number(rating),
      comment,
    });

    res.status(201).json({ success: true, message: "Review submitted", review });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to submit review",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Public: Recent testimonials / reviews
router.get("/public", async (_req, res: Response): Promise<void> => {
  try {
    const reviews = await Review.find()
      .populate("reviewerId", "name profileImage")
      .populate("listingId", "title")
      .sort({ createdAt: -1 })
      .limit(6);
    res.json({ success: true, reviews });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch reviews",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// User: My submitted reviews
router.get(
  "/my-reviews",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const reviews = await Review.find({ reviewerId: req.user!._id })
        .populate("listingId", "title images")
        .populate("sellerId", "name businessName")
        .sort({ createdAt: -1 });
      res.json({ success: true, reviews });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch your reviews",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: All reviews
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  async (_req, res: Response): Promise<void> => {
    try {
      const reviews = await Review.find()
        .populate("reviewerId", "name email")
        .populate("sellerId", "name businessName")
        .populate("listingId", "title")
        .sort({ createdAt: -1 });
      res.json({ success: true, reviews });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch all reviews",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: Delete abusive/fraudulent review
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  async (req, res: Response): Promise<void> => {
    try {
      const deleted = await Review.findByIdAndDelete(req.params.id);
      if (!deleted) {
        res.status(404).json({ success: false, message: "Review not found" });
        return;
      }
      res.json({ success: true, message: "Review removed" });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to delete review",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
