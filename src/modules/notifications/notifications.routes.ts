import { Router, Response } from "express";
import { Notification } from "../../models/Notification";
import { AuthenticatedRequest, requireAuth } from "../../middleware/auth";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const notifications = await Notification.find({ userId: req.user!._id })
      .sort({ createdAt: -1 })
      .limit(30);
    const unreadCount = await Notification.countDocuments({
      userId: req.user!._id,
      read: false,
    });
    res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

router.patch("/read-all", async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Notification.updateMany({ userId: req.user!._id, read: false }, { read: true });
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update notifications",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

router.patch("/:id/read", async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Notification.updateOne(
      { _id: req.params.id, userId: req.user!._id },
      { read: true }
    );
    res.json({ success: true, message: "Notification marked as read" });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update notification",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export default router;
