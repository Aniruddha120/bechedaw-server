import { Router, Response } from "express";
import { SellerApplication } from "../../models/SellerApplication";
import { User } from "../../models/User";
import { Notification } from "../../models/Notification";
import { AuthenticatedRequest, requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

// User: Submit seller application
router.post("/", requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { businessName, businessDescription, nidOrDocument } = req.body;
    if (!businessName || !businessDescription || !nidOrDocument) {
      res.status(400).json({
        success: false,
        message: "Business name, description, and NID/document are required",
      });
      return;
    }

    if (req.user!.role === "seller" && req.user!.sellerStatus === "approved") {
      res.status(400).json({ success: false, message: "You are already an approved seller" });
      return;
    }

    const existingPending = await SellerApplication.findOne({
      userId: req.user!._id,
      status: "pending",
    });
    if (existingPending) {
      res.status(409).json({
        success: false,
        message: "You already have a pending seller application",
      });
      return;
    }

    const application = await SellerApplication.create({
      userId: req.user!._id,
      businessName,
      businessDescription,
      nidOrDocument,
      status: "pending",
    });

    res.status(201).json({
      success: true,
      message: "Seller application submitted successfully",
      application,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to submit application",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// User: Get my latest seller application
router.get(
  "/my-application",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const application = await SellerApplication.findOne({ userId: req.user!._id }).sort({
        createdAt: -1,
      });
      res.json({ success: true, application });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch application",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: List all seller applications
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const applications = await SellerApplication.find()
        .populate("userId", "name email profileImage")
        .sort({ createdAt: -1 });
      res.json({ success: true, applications });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch seller applications",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: Approve or reject seller application
router.patch(
  "/:id/review",
  requireAuth,
  requireRole("admin"),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { status } = req.body;
      if (!["approved", "rejected"].includes(status)) {
        res.status(400).json({ success: false, message: "Status must be approved or rejected" });
        return;
      }

      const application = await SellerApplication.findById(req.params.id);
      if (!application) {
        res.status(404).json({ success: false, message: "Application not found" });
        return;
      }

      application.status = status;
      application.reviewedBy = req.user!._id as never;
      application.reviewedAt = new Date();
      await application.save();

      if (status === "approved") {
        await User.findByIdAndUpdate(application.userId, {
          role: "seller",
          sellerStatus: "approved",
          businessName: application.businessName,
          businessDescription: application.businessDescription,
        });
      }

      await Notification.create({
        userId: application.userId,
        type: "seller-application",
        title: status === "approved" ? "Seller application approved" : "Seller application rejected",
        message:
          status === "approved"
            ? "Your seller application was approved. You can now create listings."
            : "Your seller application was rejected. You may submit a new application.",
        link: status === "approved" ? "/dashboard/seller" : "/dashboard/user/become-seller",
      });

      res.json({
        success: true,
        message: `Seller application ${status}`,
        application,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to review application",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
