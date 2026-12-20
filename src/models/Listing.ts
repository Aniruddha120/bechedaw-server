import mongoose, { Schema, Document } from "mongoose";

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";
export type ListingStatus = "pending" | "approved" | "rejected" | "sold" | "active";

export interface IListing extends Document {
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: mongoose.Types.ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: mongoose.Types.ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

const ListingSchema = new Schema<IListing>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    images: { type: [String], required: true, validate: [(v: string[]) => v.length > 0, "At least one image is required"] },
    price: { type: Number, required: true, min: 0 },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    condition: {
      type: String,
      enum: ["new", "like-new", "used", "refurbished"],
      required: true,
    },
    location: { type: String, required: true, trim: true },
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "sold", "active"],
      default: "pending",
    },
    isFeatured: { type: Boolean, default: false },
    views: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ListingSchema.index({ title: "text", description: "text" });
ListingSchema.index({ categoryId: 1, status: 1, price: 1 });

export const Listing = mongoose.model<IListing>("Listing", ListingSchema);
