import { Router, Request, Response } from "express";
import { Category } from "../../models/Category";
import { Listing } from "../../models/Listing";
import { requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const filter = includeInactive ? {} : { isActive: true };
    const categories = await Category.find(filter).sort({ name: 1 });
    res.json({ success: true, categories });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, description, image, isActive } = req.body;
      if (!name || !description || !image) {
        res.status(400).json({ success: false, message: "Name, description, and image are required" });
        return;
      }
      const category = await Category.create({ name, description, image, isActive: isActive ?? true });
      res.status(201).json({ success: true, message: "Category created", category });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to create category",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true });
      if (!category) {
        res.status(404).json({ success: false, message: "Category not found" });
        return;
      }
      res.json({ success: true, message: "Category updated", category });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update category",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const attachedListings = await Listing.countDocuments({ categoryId: req.params.id });
      if (attachedListings > 0) {
        res.status(400).json({
          success: false,
          message: `Cannot delete category with ${attachedListings} attached listing(s)`,
        });
        return;
      }
      const deleted = await Category.findByIdAndDelete(req.params.id);
      if (!deleted) {
        res.status(404).json({ success: false, message: "Category not found" });
        return;
      }
      res.json({ success: true, message: "Category deleted" });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to delete category",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
