import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env";
import { User, IUser, UserRole } from "../models/User";

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

const jwksUrl = new URL(`${env.betterAuthUrl}/api/auth/jwks`);
const remoteJwks = createRemoteJWKSet(jwksUrl);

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

    try {
      const decoded = jwt.verify(token, env.jwtSecret) as {
        userId?: string;
        sub?: string;
        email?: string;
      };
      userId = decoded.userId || decoded.sub;
      email = decoded.email;
    } catch {
      const { payload } = await jwtVerify(token, remoteJwks);
      userId = typeof payload.sub === "string" ? payload.sub : undefined;
      email = typeof payload.email === "string" ? payload.email : undefined;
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
