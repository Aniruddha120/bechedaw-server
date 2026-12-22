import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { auth } from "../config/auth";
import { User, IUser, UserRole } from "../models/User";

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      res.status(401).json({ success: false, message: "Unauthorized: No token provided" });
      return;
    }

    let userId: string | undefined;
    let email: string | undefined;

    // Verify BetterAuth-issued JWTs via the JWT plugin's JWKS first
    try {
      const verified = await auth.api.verifyJWT({ body: { token } });
      const payload = (verified?.payload ?? verified) as {
        userId?: string;
        sub?: string;
        email?: string;
      } | null;
      if (payload) {
        userId = payload.userId || payload.sub;
        email = payload.email;
      }
    } catch {
      // Fallback for legacy tokens signed with JWT_SECRET
    }

    if (!userId && !email) {
      try {
        const decoded = jwt.verify(token, env.jwtSecret) as {
          userId?: string;
          sub?: string;
          email?: string;
        };
        userId = decoded.userId || decoded.sub;
        email = decoded.email;
      } catch {
        throw new Error("Invalid token");
      }
    }

    const user = userId
      ? await User.findById(userId)
      : email
      ? await User.findOne({ email })
      : null;

    if (!user) {
      res.status(401).json({ success: false, message: "Unauthorized: User not found" });
      return;
    }

    if (user.isBanned) {
      res.status(403).json({ success: false, message: "Forbidden: Your account is banned" });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid or expired token",
      error: error instanceof Error ? error.message : "Token verification failed",
    });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "Forbidden: You do not have permission to access this resource",
      });
      return;
    }
    next();
  };
}

export function requireApprovedSeller(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    res.status(403).json({
      success: false,
      message: "Forbidden: Only approved sellers can perform this action",
    });
    return;
  }
  next();
}
