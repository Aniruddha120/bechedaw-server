import bcrypt from "bcryptjs";
import { connectDatabase } from "./config/db";
import { User } from "./models/User";
import { Category } from "./models/Category";
import { Listing } from "./models/Listing";
import { Order } from "./models/Order";
import { Payment } from "./models/Payment";
import { Review } from "./models/Review";

async function seed() {
  await connectDatabase();

  const existingAdmin = await User.findOne({ email: "admin@bechedaw.com" });
  if (existingAdmin) {
    console.log("Database already seeded.");
    process.exit(0);
  }

  const passwordHash = await bcrypt.hash("Bechedaw123", 10);

  const [admin, buyer, seller] = await User.create([
    {
      name: "Tariq Rahman (Admin)",
      email: "admin@bechedaw.com",
      password: passwordHash,
      role: "admin",
      phone: "+8801711000001",
      address: "Banani, Dhaka",
    },
    {
      name: "Nadia Karim",
      email: "buyer@bechedaw.com",
      password: passwordHash,
      role: "user",
      phone: "+8801711000002",
      address: "Dhanmondi, Dhaka",
    },
    {
      name: "rafiqul Islam",
      email: "seller@bechedaw.com",
      password: passwordHash,
      role: "seller",
      sellerStatus: "approved",
      businessName: "Dhaka Pre-Owned Hub",
      businessDescription: "Verified pre-owned electronics and home gear in Dhaka.",
      phone: "+8801711000003",
      address: "Uttara, Dhaka",
    },
  ]);

  const categories = await Category.create([
    {
      name: "Electronics",
      description: "Smartphones, laptops, cameras, and audio gear",
      image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=500&q=80",
    },
    {
      name: "Furniture",
      description: "Sofas, desks, chairs, and home decor",
      image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=500&q=80",
    },
    {
      name: "Vehicles",
      description: "Motorbikes, bicycles, and car accessories",
      image: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=500&q=80",
    },
    {
      name: "Books",
      description: "Academic textbooks, novels, and tech books",
      image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500&q=80",
    },
    {
      name: "Fashion",
      description: "Watches, jackets, bags, and sneakers",
      image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&q=80",
    },
    {
      name: "Home Appliances",
      description: "Kitchen appliances, fans, and smart home devices",
      image: "https://images.unsplash.com/photo-1586208958839-06c17cacdf08?w=500&q=80",
    },
  ]);

  const listings = await Listing.create([
    {
      title: "iPhone 13 128GB Midnight (PTA/Official)",
      description: "Used for 10 months with 89% battery health. Comes with original box and cable.",
      images: ["https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=600&q=80"],
      price: 28500,
      categoryId: categories[0]._id,
      condition: "like-new",
      location: "Dhaka",
      sellerId: seller._id,
      status: "approved",
      isFeatured: true,
      views: 142,
    },
    {
      title: "MacBook Air M1 8GB/256GB Space Gray",
      description: "Clean condition, cycle count 74. Ideal for students and developers.",
      images: ["https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=80"],
      price: 68000,
      categoryId: categories[0]._id,
      condition: "like-new",
      location: "Dhaka",
      sellerId: seller._id,
      status: "approved",
      isFeatured: true,
      views: 210,
    },
    {
      title: "Ergonomic Mesh Office Chair",
      description: "Adjustable lumbar support and headrest. Lightly used in home office.",
      images: ["https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=600&q=80"],
      price: 8500,
      categoryId: categories[1]._id,
      condition: "used",
      location: "Chattogram",
      sellerId: seller._id,
      status: "approved",
      isFeatured: true,
      views: 88,
    },
    {
      title: "Giant Escape 3 Hybrid Bicycle",
      description: "21-speed Shimano gears, aluminum frame, recently serviced.",
      images: ["https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=600&q=80"],
      price: 22000,
      categoryId: categories[2]._id,
      condition: "used",
      location: "Sylhet",
      sellerId: seller._id,
      status: "approved",
      isFeatured: true,
      views: 64,
    },
    {
      title: "Clean Code & Designing Data-Intensive Applications",
      description: "Both books in crisp condition with zero markings.",
      images: ["https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&q=80"],
      price: 1800,
      categoryId: categories[3]._id,
      condition: "like-new",
      location: "Dhaka",
      sellerId: seller._id,
      status: "approved",
      isFeatured: false,
      views: 53,
    },
    {
      title: "Seiko 5 Automatic Wristwatch",
      description: "Classic stainless steel strap, keeps accurate time.",
      images: ["https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=600&q=80"],
      price: 11500,
      categoryId: categories[4]._id,
      condition: "refurbished",
      location: "Rajshahi",
      sellerId: seller._id,
      status: "approved",
      isFeatured: false,
      views: 75,
    },
  ]);

  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listings[4]._id,
    amount: listings[4].price,
    status: "delivered",
    paymentStatus: "paid",
    shippingAddress: "House 12, Road 5, Dhanmondi, Dhaka",
  });

  await Payment.create({
    orderId: order._id,
    transactionId: "TXN-SEED-0001",
    amount: order.amount,
    method: "stripe",
    status: "paid",
    gatewayResponse: { seeded: true },
  });

  await Review.create({
    orderId: order._id,
    reviewerId: buyer._id,
    sellerId: seller._id,
    listingId: listings[4]._id,
    rating: 5,
    comment: "Books arrived in great condition! Very responsive and trustworthy seller.",
  });

  console.log("Seed completed successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
