import mongoose, { Schema, Document } from "mongoose";

export type UserRole = "admin" | "user" | "seller";
export type SellerStatus = "pending" | "approved" | "rejected";

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  profileImage: string;
  phone: string;
  address: string;
  role: UserRole;
  sellerStatus?: SellerStatus;
  businessName?: string;
  businessDescription?: string;
  isBanned: boolean;
  wishlist: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    profileImage: {
      type: String,
      default: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
    },
    phone: { type: String, default: "" },
    address: { type: String, default: "" },
    role: { type: String, enum: ["admin", "user", "seller"], default: "user" },
    sellerStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: undefined,
    },
    businessName: { type: String, default: "" },
    businessDescription: { type: String, default: "" },
    isBanned: { type: Boolean, default: false },
    wishlist: [{ type: Schema.Types.ObjectId, ref: "Listing" }],
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", UserSchema);
