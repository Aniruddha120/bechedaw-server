import { Router, Request, Response } from "express";
import { User } from "../../models/User";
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
