import { Router, Request, Response } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env";
import { Listing } from "../../models/Listing";
import { Category } from "../../models/Category";

const router = Router();

router.post("/assistant", async (req: Request, res: Response): Promise<void> => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({ success: false, message: "Please provide a message" });
      return;
    }

    const [listings, categories] = await Promise.all([
      Listing.find({ status: { $in: ["approved", "active"] } })
        .populate("categoryId", "name")
        .select("title price condition location categoryId description")
        .sort({ createdAt: -1 })
        .limit(40),
      Category.find({ isActive: true }).select("name description"),
    ]);

    const safeListings = listings.map((item) => ({
      id: String(item._id),
      title: item.title,
      priceBDT: item.price,
      condition: item.condition,
      location: item.location,
      category: (item.categoryId as unknown as { name?: string })?.name || "General",
      description: item.description.slice(0, 140),
    }));

    const safeCategories = categories.map((c) => c.name);

    if (!env.geminiApiKey) {
      // Helpful deterministic fallback when GEMINI_API_KEY is not configured
      const lower = message.toLowerCase();
      const matched = safeListings.filter(
        (l) =>
          l.title.toLowerCase().includes(lower) ||
          l.category.toLowerCase().includes(lower) ||
          l.location.toLowerCase().includes(lower)
      );
      const reply =
        matched.length > 0
          ? `Here are matching listings on Bechedaw.com:\n` +
            matched
              .slice(0, 3)
              .map((m) => `• ${m.title} — ৳${m.priceBDT.toLocaleString()} (${m.condition}, ${m.location})`)
              .join("\n")
          : `I can help you find pre-owned goods on Bechedaw.com! Available categories include: ${safeCategories.join(", ")}. Try asking about a specific item, price range, or location.`;

      res.json({ success: true, reply, recommendedListings: matched.slice(0, 4) });
      return;
    }

    const genAI = new GoogleGenerativeAI(env.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

    const systemPrompt = `You are "Bechedaw Assistant", the AI shopping assistant for Bechedaw.com, a trusted community buy & sell marketplace for pre-owned goods in Bangladesh.
Rules:
1. ONLY recommend listings from the provided JSON list below. NEVER invent listings, prices, or availability.
2. Prices are in BDT (৳).
3. You can also explain how Bechedaw.com works:
   - Verified Sellers: sellers require admin approval before listing.
   - Moderated Listings: listings are reviewed by admin before going live.
   - Secure Payments: online payments via Stripe, verified server-side.
   - Reviews: buyers can leave a 1-5 star review only after an order is delivered.
4. Keep responses concise, friendly, and helpful.

Available Categories: ${JSON.stringify(safeCategories)}
Available Approved Listings: ${JSON.stringify(safeListings)}`;

    const result = await model.generateContent([systemPrompt, `User Question: ${message}`]);
    const reply = result.response.text();

    res.json({ success: true, reply });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Bechedaw Assistant is temporarily unavailable. Please try again.",
      error: error instanceof Error ? error.message : "AI error",
    });
  }
});

export default router;
