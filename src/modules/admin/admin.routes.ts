import { Router, Request, Response } from "express";
import { User } from "../../models/User";
import { Listing } from "../../models/Listing";
import { Order } from "../../models/Order";
import { Notification } from "../../models/Notification";
import { requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

router.use(requireAuth, requireRole("admin"));

// Manage Users: list & search
router.get("/users", async (req: Request, res: Response): Promise<void> => {
  try {
    const { search } = req.query;
    const query: Record<string, unknown> = { role: "user" };
    if (search && typeof search === "string" && search.trim()) {
      const regex = new RegExp(search.trim(), "i");
      query.$or = [{ name: regex }, { email: regex }];
    }
    const users = await User.find(query).sort({ createdAt: -1 });
    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch users",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// User details + their orders
router.get("/users/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      res.status(404).json({ success: false, message: "User not found" });
      return;
    }
    const orders = await Order.find({ buyerId: user._id })
      .populate("listingId", "title price")
      .populate("sellerId", "name businessName")
      .sort({ createdAt: -1 });
    res.json({ success: true, user, orders });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch user details",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Ban / Unban user
router.patch("/users/:id/ban", async (req: Request, res: Response): Promise<void> => {
  try {
    const { isBanned } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isBanned: Boolean(isBanned) },
      { new: true }
    );
    if (!user) {
      res.status(404).json({ success: false, message: "User not found" });
      return;
    }
    res.json({ success: true, message: isBanned ? "User banned" : "User unbanned", user });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update ban status",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Promote user to approved seller
router.patch("/users/:id/promote", async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role: "seller", sellerStatus: "approved" },
      { new: true }
    );
    if (!user) {
      res.status(404).json({ success: false, message: "User not found" });
      return;
    }
    res.json({ success: true, message: "User promoted to approved seller", user });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to promote user",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Manage Sellers: list & filter by sellerStatus
router.get("/sellers", async (req: Request, res: Response): Promise<void> => {
  try {
    const { sellerStatus } = req.query;
    const query: Record<string, unknown> = { role: "seller" };
    if (sellerStatus && typeof sellerStatus === "string") {
      query.sellerStatus = sellerStatus;
    }
    const sellers = await User.find(query).sort({ createdAt: -1 });
    res.json({ success: true, sellers });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch sellers",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Seller details + their listings and sales
router.get("/sellers/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await User.findById(req.params.id);
    if (!seller) {
      res.status(404).json({ success: false, message: "Seller not found" });
      return;
    }
    const [listings, sales] = await Promise.all([
      Listing.find({ sellerId: seller._id }).sort({ createdAt: -1 }),
      Order.find({ sellerId: seller._id })
        .populate("listingId", "title price")
        .populate("buyerId", "name email")
        .sort({ createdAt: -1 }),
    ]);
    res.json({ success: true, seller, listings, sales });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch seller details",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Approve / Reject / Suspend seller
router.patch("/sellers/:id/status", async (req: Request, res: Response): Promise<void> => {
  try {
    const { sellerStatus, isBanned } = req.body;
    const update: Record<string, unknown> = {};
    if (sellerStatus) update.sellerStatus = sellerStatus;
    if (typeof isBanned === "boolean") update.isBanned = isBanned;

    const seller = await User.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!seller) {
      res.status(404).json({ success: false, message: "Seller not found" });
      return;
    }
    if (sellerStatus === "approved" || sellerStatus === "rejected") {
      await Notification.create({
        userId: seller._id,
        type: "seller-application",
        title: sellerStatus === "approved" ? "Seller account approved" : "Seller account rejected",
        message:
          sellerStatus === "approved"
            ? "Your seller account was approved by admin."
            : "Your seller account was rejected by admin.",
        link: sellerStatus === "approved" ? "/dashboard/seller" : "/dashboard/user",
      });
    }

    res.json({ success: true, message: "Seller status updated", seller });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update seller status",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export default router;
