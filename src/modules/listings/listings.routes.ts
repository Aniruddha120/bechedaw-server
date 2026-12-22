import { Router, Request, Response } from "express";
import { z } from "zod";
import { Listing } from "../../models/Listing";
import { Order } from "../../models/Order";
import { Review } from "../../models/Review";
import { Notification } from "../../models/Notification";
import { AuthenticatedRequest, requireApprovedSeller, requireAuth, requireRole } from "../../middleware/auth";

const router = Router();

const listingSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  images: z.array(z.string().url("Each image must be a valid URL")).min(1, "At least one image is required"),
  price: z.number().positive("Price must be greater than 0"),
  categoryId: z.string().min(1, "Category is required"),
  condition: z.enum(["new", "like-new", "used", "refurbished"]),
  location: z.string().min(2, "Location is required"),
});

// Public: Browse listings with Challenge 2 advanced search, filter, sort, pagination
router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      search,
      category,
      minPrice,
      maxPrice,
      condition,
      location,
      sort = "newest",
      page = "1",
      limit = "8",
      featured,
    } = req.query;

    const query: Record<string, unknown> = {
      status: { $in: ["approved", "active"] },
    };

    if (search && typeof search === "string" && search.trim()) {
      const regex = new RegExp(search.trim(), "i");
      query.$or = [{ title: regex }, { description: regex }];
    }

    if (category && typeof category === "string") {
      query.categoryId = category;
    }

    if (minPrice || maxPrice) {
      const priceFilter: Record<string, number> = {};
      if (minPrice && !isNaN(Number(minPrice))) priceFilter.$gte = Number(minPrice);
      if (maxPrice && !isNaN(Number(maxPrice))) priceFilter.$lte = Number(maxPrice);
      if (Object.keys(priceFilter).length > 0) query.price = priceFilter;
    }

    if (condition && typeof condition === "string") {
      query.condition = condition;
    }

    if (location && typeof location === "string" && location.trim()) {
      query.location = new RegExp(location.trim(), "i");
    }

    if (featured === "true") {
      query.isFeatured = true;
    }

    let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === "price_asc") sortOption = { price: 1 };
    else if (sort === "price_desc") sortOption = { price: -1 };
    else if (sort === "popular") sortOption = { views: -1 };
    else if (sort === "newest") sortOption = { createdAt: -1 };

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(String(limit), 10) || 8));
    const skip = (pageNum - 1) * limitNum;

    const [listings, total] = await Promise.all([
      Listing.find(query)
        .populate("categoryId", "name")
        .populate("sellerId", "name profileImage businessName")
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum),
      Listing.countDocuments(query),
    ]);

    res.json({
      success: true,
      listings,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch listings",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Seller: Get own listings
router.get(
  "/my-listings",
  requireAuth,
  requireApprovedSeller,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const listings = await Listing.find({ sellerId: req.user!._id })
        .populate("categoryId", "name")
        .sort({ createdAt: -1 });
      res.json({ success: true, listings });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch seller listings",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: Get all listings across platform
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { status, search, sort = "newest" } = req.query;
      const query: Record<string, unknown> = {};
      if (status && typeof status === "string") query.status = status;
      if (search && typeof search === "string" && search.trim()) {
        const regex = new RegExp(search.trim(), "i");
        query.$or = [{ title: regex }, { description: regex }];
      }
      const sortOption: Record<string, 1 | -1> =
        sort === "price_asc"
          ? { price: 1 }
          : sort === "price_desc"
          ? { price: -1 }
          : sort === "oldest"
          ? { createdAt: 1 }
          : { createdAt: -1 };
      const listings = await Listing.find(query)
        .populate("categoryId", "name")
        .populate("sellerId", "name email businessName")
        .sort(sortOption);
      res.json({ success: true, listings });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch all listings",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Public: Single listing details + increment views + seller rating
router.get("/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const listing = await Listing.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { new: true }
    )
      .populate("categoryId", "name")
      .populate("sellerId", "name email profileImage businessName businessDescription phone address");

    if (!listing) {
      res.status(404).json({ success: false, message: "Listing not found" });
      return;
    }

    const sellerReviews = await Review.find({ sellerId: listing.sellerId._id })
      .populate("reviewerId", "name profileImage")
      .sort({ createdAt: -1 })
      .limit(10);

    const avgRating =
      sellerReviews.length > 0
        ? sellerReviews.reduce((acc, r) => acc + r.rating, 0) / sellerReviews.length
        : 0;

    res.json({
      success: true,
      listing,
      sellerStats: {
        averageRating: Number(avgRating.toFixed(1)),
        totalReviews: sellerReviews.length,
        reviews: sellerReviews,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch listing details",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Seller: Create listing (saved as pending for admin approval)
router.post(
  "/",
  requireAuth,
  requireApprovedSeller,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const parsed = listingSchema.safeParse({
        ...req.body,
        price: Number(req.body.price),
      });
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid listing data",
        });
        return;
      }

      const listing = await Listing.create({
        ...parsed.data,
        sellerId: req.user!._id,
        status: "pending",
      });

      res.status(201).json({
        success: true,
        message: "Listing created and submitted for admin approval",
        listing,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to create listing",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Seller: Update own listing
router.patch(
  "/:id",
  requireAuth,
  requireApprovedSeller,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const listing = await Listing.findById(req.params.id);
      if (!listing) {
        res.status(404).json({ success: false, message: "Listing not found" });
        return;
      }
      if (String(listing.sellerId) !== String(req.user!._id)) {
        res.status(403).json({ success: false, message: "Forbidden: Not your listing" });
        return;
      }

      const confirmedOrders = await Order.countDocuments({
        listingId: listing._id,
        status: { $in: ["confirmed", "shipped"] },
      });
      if (confirmedOrders > 0) {
        res.status(400).json({
          success: false,
          message: "Cannot edit listing while it has active confirmed or shipped orders",
        });
        return;
      }

      const { title, description, images, price, categoryId, condition, location } = req.body;
      Object.assign(listing, {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(images !== undefined && { images }),
        ...(price !== undefined && { price: Number(price) }),
        ...(categoryId !== undefined && { categoryId }),
        ...(condition !== undefined && { condition }),
        ...(location !== undefined && { location }),
      });

      await listing.save();
      res.json({ success: true, message: "Listing updated", listing });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update listing",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Seller or Admin: Delete listing (preserve historical orders)
router.delete(
  "/:id",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const listing = await Listing.findById(req.params.id);
      if (!listing) {
        res.status(404).json({ success: false, message: "Listing not found" });
        return;
      }
      const isOwner = String(listing.sellerId) === String(req.user!._id);
      const isAdmin = req.user!.role === "admin";
      if (!isOwner && !isAdmin) {
        res.status(403).json({ success: false, message: "Forbidden" });
        return;
      }

      await Listing.findByIdAndDelete(req.params.id);
      res.json({ success: true, message: "Listing deleted" });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to delete listing",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin: Approve, reject, or feature listing
router.patch(
  "/:id/moderate",
  requireAuth,
  requireRole("admin"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { status, isFeatured } = req.body;
      const update: Record<string, unknown> = {};
      if (status) update.status = status;
      if (typeof isFeatured === "boolean") update.isFeatured = isFeatured;

      const listing = await Listing.findByIdAndUpdate(req.params.id, update, { new: true });
      if (!listing) {
        res.status(404).json({ success: false, message: "Listing not found" });
        return;
      }
      if (status === "approved" || status === "rejected") {
        await Notification.create({
          userId: listing.sellerId,
          type: "listing",
          title: status === "approved" ? "Listing approved" : "Listing rejected",
          message: `Your listing "${listing.title}" was ${status} by admin.`,
          link: "/dashboard/seller/listings",
        });
      }
      res.json({ success: true, message: "Listing moderation updated", listing });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to moderate listing",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
