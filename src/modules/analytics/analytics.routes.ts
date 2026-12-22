import { Router, Response } from "express";
import mongoose from "mongoose";
import { User } from "../../models/User";
import { Listing } from "../../models/Listing";
import { Order } from "../../models/Order";
import { Review } from "../../models/Review";
import { SellerApplication } from "../../models/SellerApplication";
import {
  AuthenticatedRequest,
  requireApprovedSeller,
  requireAuth,
  requireRole,
} from "../../middleware/auth";

const router = Router();

// User (Buyer) Dashboard Analytics
router.get(
  "/user",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = new mongoose.Types.ObjectId(String(req.user!._id));

      const [orderStats, recentOrders, recentReviews] = await Promise.all([
        Order.aggregate([
          { $match: { buyerId: userId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalSpent: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
            },
          },
          { $project: { _id: 0, totalOrders: 1, totalSpent: 1 } },
        ]),
        Order.find({ buyerId: userId })
          .populate("listingId", "title images price")
          .sort({ createdAt: -1 })
          .limit(5),
        Review.find({ reviewerId: userId })
          .populate("listingId", "title")
          .sort({ createdAt: -1 })
          .limit(5),
      ]);

      res.json({
        success: true,
        stats: {
          totalOrders: orderStats[0]?.totalOrders || 0,
          totalSpent: orderStats[0]?.totalSpent || 0,
          wishlistCount: req.user!.wishlist?.length || 0,
        },
        recentOrders,
        recentReviews,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch user analytics",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Seller Dashboard Analytics
router.get(
  "/seller",
  requireAuth,
  requireApprovedSeller,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const sellerId = new mongoose.Types.ObjectId(String(req.user!._id));

      const [listingStats, orderStats, monthlyRevenue, recentOrders] = await Promise.all([
        Listing.aggregate([
          { $match: { sellerId } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        Order.aggregate([
          { $match: { sellerId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalRevenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
              pendingShipments: {
                $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] },
              },
            },
          },
          { $project: { _id: 0, totalOrders: 1, totalRevenue: 1, pendingShipments: 1 } },
        ]),
        Order.aggregate([
          { $match: { sellerId, paymentStatus: "paid" } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
              revenue: { $sum: "$amount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: "$_id", revenue: 1, orders: 1 } },
        ]),
        Order.find({ sellerId })
          .populate("listingId", "title price")
          .populate("buyerId", "name email")
          .sort({ createdAt: -1 })
          .limit(5),
      ]);

      const listingsByStatus = listingStats.reduce<Record<string, number>>((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});

      res.json({
        success: true,
        stats: {
          listings: {
            active: (listingsByStatus.approved || 0) + (listingsByStatus.active || 0),
            pending: listingsByStatus.pending || 0,
            sold: listingsByStatus.sold || 0,
          },
          totalOrders: orderStats[0]?.totalOrders || 0,
          totalRevenue: orderStats[0]?.totalRevenue || 0,
          pendingShipments: orderStats[0]?.pendingShipments || 0,
        },
        monthlyRevenue,
        recentOrders,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch seller analytics",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Admin Dashboard Analytics (Challenge 4)
router.get(
  "/admin",
  requireAuth,
  requireRole("admin"),
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const [
        totalUsers,
        totalSellers,
        listingStatusDist,
        orderSummary,
        popularCategories,
        monthlyOrders,
        pendingApplications,
        monthlyListings,
        applicationTrends,
      ] = await Promise.all([
        User.countDocuments({ role: "user" }),
        User.countDocuments({ role: "seller" }),
        Listing.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        Order.aggregate([
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalRevenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
            },
          },
          { $project: { _id: 0, totalOrders: 1, totalRevenue: 1 } },
        ]),
        Listing.aggregate([
          { $group: { _id: "$categoryId", count: { $sum: 1 } } },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          { $unwind: "$category" },
          { $project: { _id: 0, name: "$category.name", count: 1 } },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ]),
        Order.aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
              orders: { $sum: 1 },
              revenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: "$_id", orders: 1, revenue: 1 } },
        ]),
        SellerApplication.countDocuments({ status: "pending" }),
        Listing.aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
              listings: { $sum: 1 },
              approved: {
                $sum: { $cond: [{ $in: ["$status", ["approved", "active"]] }, 1, 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: "$_id", listings: 1, approved: 1 } },
        ]),
        SellerApplication.aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
              total: { $sum: 1 },
              approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
              pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: "$_id", total: 1, approved: 1, pending: 1, rejected: 1 } },
        ]),
      ]);

      const listingsByStatus = listingStatusDist.reduce<Record<string, number>>((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});

      res.json({
        success: true,
        stats: {
          totalUsers,
          totalSellers,
          pendingApplications,
          listings: {
            active: (listingsByStatus.approved || 0) + (listingsByStatus.active || 0),
            pending: listingsByStatus.pending || 0,
            sold: listingsByStatus.sold || 0,
          },
          totalOrders: orderSummary[0]?.totalOrders || 0,
          totalRevenue: orderSummary[0]?.totalRevenue || 0,
        },
        popularCategories,
        monthlyOrders,
        monthlyListings,
        applicationTrends,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch admin analytics",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export default router;
