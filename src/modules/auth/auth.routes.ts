import { Router, Request, Response } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../../models/User";
import { auth } from "../../config/auth";
import { env } from "../../config/env";
import { AuthenticatedRequest, requireAuth } from "../../middleware/auth";

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter"),
  profileImage: z.string().url().optional().or(z.literal("")),
  accountType: z.enum(["buy", "sell"]).default("buy"),
  businessName: z.string().optional(),
  businessDescription: z.string().optional(),
});

async function signToken(user: { _id: unknown; email: string; role: string }) {
  const { token } = await auth.api.signJWT({
    body: {
      payload: {
        sub: String(user._id),
        userId: String(user._id),
        email: user.email,
        role: user.role,
      },
    },
  });
  return token;
}

router.post("/register", async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || "Validation failed",
      });
      return;
    }

    const { name, email, password, profileImage, accountType, businessName, businessDescription } =
      parsed.data;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      res.status(409).json({ success: false, message: "Email is already registered" });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const isSeller = accountType === "sell";

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
      profileImage:
        profileImage ||
        "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
      role: isSeller ? "seller" : "user",
      sellerStatus: isSeller ? "pending" : undefined,
      businessName: isSeller ? businessName || `${name}'s Store` : "",
      businessDescription: isSeller ? businessDescription || "" : "",
    });

    const token = await signToken(user);

    res.status(201).json({
      success: true,
      message: isSeller
        ? "Seller account created and pending admin approval"
        : "Account created successfully",
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        profileImage: user.profileImage,
        role: user.role,
        sellerStatus: user.sellerStatus,
        businessName: user.businessName,
        businessDescription: user.businessDescription,
        phone: user.phone,
        address: user.address,
        wishlist: user.wishlist,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Registration failed",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

router.post("/login", async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ success: false, message: "Email and password are required" });
      return;
    }

    const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");
    if (!user || !user.password) {
      res.status(401).json({ success: false, message: "Invalid email or password" });
      return;
    }

    if (user.isBanned) {
      res.status(403).json({ success: false, message: "Your account has been banned" });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(401).json({ success: false, message: "Invalid email or password" });
      return;
    }

    const token = await signToken(user);

    res.json({
      success: true,
      message: "Logged in successfully",
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        profileImage: user.profileImage,
        role: user.role,
        sellerStatus: user.sellerStatus,
        businessName: user.businessName,
        businessDescription: user.businessDescription,
        phone: user.phone,
        address: user.address,
        wishlist: user.wishlist,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Login failed",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

router.get("/me", requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  res.json({ success: true, user: req.user });
});

router.patch(
  "/profile",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { name, profileImage, phone, address, businessName, businessDescription } = req.body;
      const updated = await User.findByIdAndUpdate(
        req.user!._id,
        {
          ...(name !== undefined && { name }),
          ...(profileImage !== undefined && { profileImage }),
          ...(phone !== undefined && { phone }),
          ...(address !== undefined && { address }),
          ...(businessName !== undefined && { businessName }),
          ...(businessDescription !== undefined && { businessDescription }),
        },
        { new: true }
      );
      res.json({ success: true, message: "Profile updated", user: updated });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update profile",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

router.post(
  "/wishlist/:listingId",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { listingId } = req.params;
      const user = await User.findById(req.user!._id);
      if (!user) {
        res.status(404).json({ success: false, message: "User not found" });
        return;
      }
      const exists = user.wishlist.some((id) => String(id) === listingId);
      if (exists) {
        user.wishlist = user.wishlist.filter((id) => String(id) !== listingId);
      } else {
        user.wishlist.push(listingId as never);
      }
      await user.save();
      res.json({
        success: true,
        message: exists ? "Removed from wishlist" : "Added to wishlist",
        wishlist: user.wishlist,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update wishlist",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Google OAuth login
function googleRedirectUri(req: Request) {
  return `${req.protocol}://${req.get("host")}/api/v1/auth/google/callback`;
}

router.get("/google", (req: Request, res: Response): void => {
  if (!env.googleClientId || !env.googleClientSecret) {
    res.status(503).json({ success: false, message: "Google login is not configured" });
    return;
  }
  const state = crypto.randomBytes(16).toString("hex");
  res.setHeader(
    "Set-Cookie",
    `bechedaw_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600`
  );
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: googleRedirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get("/google/callback", async (req: Request, res: Response): Promise<void> => {
  const clientUrl = env.clientUrl;
  try {
    const { code, state, error } = req.query;
    if (error || !code || typeof code !== "string") {
      res.redirect(`${clientUrl}/login?authError=${encodeURIComponent("Google login cancelled")}`);
      return;
    }
    const cookieHeader = req.headers.cookie || "";
    const stateCookie = cookieHeader
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith("bechedaw_oauth_state="))
      ?.split("=")[1];
    if (!state || state !== stateCookie) {
      res.redirect(`${clientUrl}/login?authError=${encodeURIComponent("Invalid OAuth state")}`);
      return;
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: googleRedirectUri(req),
        grant_type: "authorization_code",
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      res.redirect(`${clientUrl}/login?authError=${encodeURIComponent("Google token exchange failed")}`);
      return;
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!profile.email) {
      res.redirect(`${clientUrl}/login?authError=${encodeURIComponent("Google account has no email")}`);
      return;
    }

    let user = await User.findOne({ email: profile.email.toLowerCase() });
    if (!user) {
      user = await User.create({
        name: profile.name || profile.email.split("@")[0],
        email: profile.email.toLowerCase(),
        profileImage:
          profile.picture ||
          "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
        role: "user",
      });
    }
    if (user.isBanned) {
      res.redirect(`${clientUrl}/login?authError=${encodeURIComponent("Your account has been banned")}`);
      return;
    }

    const token = await signToken(user);
    res.redirect(`${clientUrl}/login?token=${encodeURIComponent(token)}`);
  } catch (error) {
    res.redirect(
      `${clientUrl}/login?authError=${encodeURIComponent(
        error instanceof Error ? error.message : "Google login failed"
      )}`
    );
  }
});

export default router;
