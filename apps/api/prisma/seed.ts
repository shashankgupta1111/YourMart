import {
  PrismaClient,
  UserRole,
  VerificationStatus,
  SubscriptionTier,
  SubscriptionStatus,
  DeliveryMode,
  AdminRoleType,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting YourMart production-grade database seed...');

  // 1. Seed System Roles
  console.log('  -> Seeding Admin Roles...');
  const superAdminRole = await prisma.role.upsert({
    where: { name: AdminRoleType.SUPER_ADMIN },
    update: {},
    create: {
      name: AdminRoleType.SUPER_ADMIN,
      description: 'Full unrestricted platform access and governance',
    },
  });

  // 2. Seed Super Admin User
  console.log('  -> Seeding Super Admin user...');
  const adminPasswordHash = await bcrypt.hash(
    process.env.ADMIN_SEED_PASSWORD || 'Admin@YourMart2026!',
    10,
  );

  const adminUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '+919999999999',
        role: UserRole.ADMIN,
      },
    },
    update: {
      passwordHash: adminPasswordHash,
    },
    create: {
      phone: '+919999999999',
      email: 'admin@yourmart.com',
      passwordHash: adminPasswordHash,
      name: 'YourMart Super Admin',
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  await prisma.userRoleMapping.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.id,
        roleId: superAdminRole.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: superAdminRole.id,
    },
  });

  // 3. Seed Subscription Plans
  console.log('  -> Seeding Subscription Plans (Starter, Growth, Business)...');
  const starterPlan = await prisma.subscriptionPlan.upsert({
    where: { tier: SubscriptionTier.STARTER },
    update: {},
    create: {
      tier: SubscriptionTier.STARTER,
      name: 'Starter Plan',
      description: 'Ideal for small local neighborhood stores starting online sales.',
      monthlyPrice: 299.0,
      annualPrice: 2990.0,
      maxShops: 1,
      maxProductsPerShop: 100,
      features: {
        deliveryModes: ['VENDOR_MANAGED'],
        analytics: 'BASIC',
        offers: false,
        staffAccounts: 1,
      },
      isActive: true,
    },
  });

  const growthPlan = await prisma.subscriptionPlan.upsert({
    where: { tier: SubscriptionTier.GROWTH },
    update: {},
    create: {
      tier: SubscriptionTier.GROWTH,
      name: 'Growth Plan',
      description: 'For growing merchants with fleet delivery, promotional offers & enhanced reports.',
      monthlyPrice: 599.0,
      annualPrice: 5990.0,
      maxShops: 1,
      maxProductsPerShop: 500,
      features: {
        deliveryModes: ['VENDOR_MANAGED', 'YOURMART_MANAGED'],
        analytics: 'ENHANCED',
        offers: true,
        staffAccounts: 3,
      },
      isActive: true,
    },
  });

  const businessPlan = await prisma.subscriptionPlan.upsert({
    where: { tier: SubscriptionTier.BUSINESS },
    update: {},
    create: {
      tier: SubscriptionTier.BUSINESS,
      name: 'Business Plan',
      description: 'For high-volume retail chains with up to 5 shops and priority fleet fulfillment.',
      monthlyPrice: 999.0,
      annualPrice: 9990.0,
      maxShops: 5,
      maxProductsPerShop: 2000,
      features: {
        deliveryModes: ['VENDOR_MANAGED', 'YOURMART_MANAGED'],
        analytics: 'ADVANCED',
        offers: true,
        staffAccounts: 10,
      },
      isActive: true,
    },
  });

  // 4. Seed Pilot Service Area
  console.log('  -> Seeding Service Area (Bangalore Cluster)...');
  const serviceArea = await prisma.serviceArea.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Indiranagar & Koramangala Cluster',
      city: 'Bangalore',
      isActive: true,
    },
  });

  // 5. Seed Vendor Categories
  console.log('  -> Seeding Vendor Category...');
  const groceryCategory = await prisma.vendorCategory.upsert({
    where: { slug: 'groceries' },
    update: {},
    create: {
      name: 'Groceries & Fresh Produce',
      slug: 'groceries',
      isActive: true,
    },
  });

  // 6. Seed Product Categories
  console.log('  -> Seeding Product Categories...');
  const fruitsCategory = await prisma.productCategory.upsert({
    where: { slug: 'fresh-fruits' },
    update: {},
    create: {
      name: 'Fresh Fruits',
      slug: 'fresh-fruits',
    },
  });

  const dairyCategory = await prisma.productCategory.upsert({
    where: { slug: 'dairy-bakery' },
    update: {},
    create: {
      name: 'Dairy & Milk',
      slug: 'dairy-bakery',
    },
  });

  const staplesCategory = await prisma.productCategory.upsert({
    where: { slug: 'daily-staples' },
    update: {},
    create: {
      name: 'Daily Staples & Grains',
      slug: 'daily-staples',
    },
  });

  // 7. Seed Pilot Vendor User & Profile
  console.log('  -> Seeding Pilot Merchant Profile...');
  const vendorUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '+919845011223',
        role: UserRole.VENDOR,
      },
    },
    update: {},
    create: {
      phone: '+919845011223',
      email: 'manoj@royalfruits.com',
      name: 'Manoj Kumar',
      role: UserRole.VENDOR,
      isActive: true,
    },
  });

  const vendor = await prisma.vendor.upsert({
    where: { userId: vendorUser.id },
    update: {},
    create: {
      userId: vendorUser.id,
      businessName: 'Royal Fruits & Veggies LLP',
      ownerName: 'Manoj Kumar',
      gstin: '29ABCDE1234F1Z5',
      pan: 'ABCDE1234F',
      verificationStatus: VerificationStatus.APPROVED,
    },
  });

  // Active 60-day Growth Subscription for Pilot Vendor
  const activeSub = await prisma.subscription.findFirst({
    where: { vendorId: vendor.id, status: SubscriptionStatus.ACTIVE },
  });

  if (!activeSub) {
    await prisma.subscription.create({
      data: {
        vendorId: vendor.id,
        planId: growthPlan.id,
        status: SubscriptionStatus.ACTIVE,
        startAt: new Date(),
        endAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days pilot
      },
    });
  }

  // 8. Seed Pilot Shop
  console.log('  -> Seeding Pilot Shop (Fresh Greens Superstore)...');
  const shop = await prisma.shop.upsert({
    where: { slug: 'fresh-greens-superstore' },
    update: {},
    create: {
      vendorId: vendor.id,
      categoryId: groceryCategory.id,
      name: 'Fresh Greens Superstore',
      slug: 'fresh-greens-superstore',
      description: 'Finest organic fruits, farm-fresh vegetables and daily dairy essentials.',
      street: '12th Main Road, HAL 2nd Stage, Indiranagar',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560038',
      latitude: 12.9716,
      longitude: 77.5946,
      deliveryRadiusKm: 8.0,
      minOrderAmount: 150.0,
      isOpen: true,
      isVerified: true,
    },
  });

  // Shop Operating Hours (Mon-Sun 08:00 - 22:00)
  for (let day = 0; day <= 6; day++) {
    await prisma.shopHour.upsert({
      where: { shopId_dayOfWeek: { shopId: shop.id, dayOfWeek: day } },
      update: {},
      create: {
        shopId: shop.id,
        dayOfWeek: day,
        openTime: '08:00',
        closeTime: '22:00',
        isClosed: false,
      },
    });
  }

  // Shop Delivery Configuration
  await prisma.shopDeliverySetting.upsert({
    where: { shopId: shop.id },
    update: {},
    create: {
      shopId: shop.id,
      mode: DeliveryMode.YOURMART_MANAGED,
      baseDeliveryFee: 30.0,
      perKmRate: 10.0,
      freeDeliveryThreshold: 500.0,
    },
  });

  // 9. Seed Master Products & Shop Inventory
  console.log('  -> Seeding Products & Shelf Inventory...');
  const productsToSeed = [
    {
      name: 'Organic Alphonso Mango (1 kg)',
      category: fruitsCategory,
      brand: 'Ratnagiri Fresh',
      description: 'Handpicked naturally ripened Alphonso mangoes with rich aroma and sweetness.',
      price: 320.0,
      mrp: 380.0,
      stock: 15,
    },
    {
      name: 'Fresh Tender Coconut (1 Piece)',
      category: fruitsCategory,
      brand: 'Mysore Farms',
      description: 'Sweet and hydrating fresh green tender coconut packed with natural electrolytes.',
      price: 65.0,
      mrp: 75.0,
      stock: 30,
    },
    {
      name: 'Farm Fresh Cow Milk (500 ml)',
      category: dairyCategory,
      brand: 'Nandini',
      description: 'Pasteurized homogenized pure cow milk rich in protein and calcium.',
      price: 34.0,
      mrp: 34.0,
      stock: 25,
    },
    {
      name: 'Fresh Coriander & Mint Leaves',
      category: fruitsCategory,
      brand: 'Farm Direct',
      description: 'Crisp, fragrant coriander and mint bunch sourced directly from local organic farms.',
      price: 25.0,
      mrp: 30.0,
      stock: 10,
    },
    {
      name: 'Organic Whole Wheat Sharbati Atta (5 kg)',
      category: staplesCategory,
      brand: 'Aashirvaad Select',
      description: '100% MP Sharbati wheat flour for soft, golden rotis.',
      price: 245.0,
      mrp: 275.0,
      stock: 20,
    },
  ];

  for (const p of productsToSeed) {
    const product = await prisma.product.create({
      data: {
        categoryId: p.category.id,
        name: p.name,
        brand: p.brand,
        description: p.description,
      },
    });

    const shopProduct = await prisma.shopProduct.create({
      data: {
        shopId: shop.id,
        productId: product.id,
        price: p.price,
        mrp: p.mrp,
        isActive: true,
      },
    });

    await prisma.inventory.create({
      data: {
        shopProductId: shopProduct.id,
        quantity: p.stock,
        reservedQuantity: 0,
      },
    });
  }

  // 10. Seed Customer User & Delivery Address
  console.log('  -> Seeding Pilot Customer Profile & Address...');
  const customerUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '+919876543210',
        role: UserRole.CUSTOMER,
      },
    },
    update: {},
    create: {
      phone: '+919876543210',
      email: 'priya@gmail.com',
      name: 'Priya Sharma',
      role: UserRole.CUSTOMER,
      isActive: true,
    },
  });

  await prisma.address.create({
    data: {
      userId: customerUser.id,
      label: 'Home',
      street: 'Flat 302, Green Glen Layout, Indiranagar',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560038',
      latitude: 12.978,
      longitude: 77.601, // ~1.1 km from shop
      isDefault: true,
    },
  });

  // 11. Seed Delivery Partner
  console.log('  -> Seeding Verified Fleet Driver...');
  const driverUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '+919741088990',
        role: UserRole.DELIVERY_PARTNER,
      },
    },
    update: {},
    create: {
      phone: '+919741088990',
      name: 'Karthik Raja',
      role: UserRole.DELIVERY_PARTNER,
      isActive: true,
    },
  });

  await prisma.deliveryPartner.upsert({
    where: { userId: driverUser.id },
    update: {},
    create: {
      userId: driverUser.id,
      vehicleType: 'BIKE',
      isOnline: true,
      isVerified: true,
      currentLat: 12.972,
      currentLng: 77.595,
      lastLocationAt: new Date(),
    },
  });

  // 12. Seed Promotional Coupons
  console.log('  -> Seeding Promotional Coupons...');
  await prisma.coupon.upsert({
    where: { code: 'WELCOME50' },
    update: {},
    create: {
      code: 'WELCOME50',
      discountType: 'PERCENTAGE',
      discountValue: 50.0,
      minOrderValue: 200.0,
      maxDiscount: 100.0,
      validFrom: new Date(),
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'FREESHIP' },
    update: {},
    create: {
      code: 'FREESHIP',
      discountType: 'FIXED',
      discountValue: 30.0,
      minOrderValue: 350.0,
      validFrom: new Date(),
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
  });

  // 13. Seed Platform Feature Flags
  console.log('  -> Seeding Platform Feature Flags...');
  await prisma.featureFlag.upsert({
    where: { key: 'google_login_enabled' },
    update: {},
    create: {
      key: 'google_login_enabled',
      name: 'Google Login',
      description:
        'Allow users (Admin, Customer, Vendor, Delivery Partner) to sign in with Google OAuth.',
      enabled: false,
    },
  });

  // 14. Seed Quick QA Testing Accounts (9999999999 / 9999999998 / 9999999997 — OTP 000000)
  console.log('  -> Seeding Quick QA Testing Accounts (9999999999 / 9999999998 / 9999999997)...');
  const testCustomer = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '9999999999',
        role: UserRole.CUSTOMER,
      },
    },
    update: {
      name: 'Test Customer',
      email: 'customer.test@yourmart.com',
      isActive: true,
    },
    create: {
      phone: '9999999999',
      email: 'customer.test@yourmart.com',
      name: 'Test Customer',
      role: UserRole.CUSTOMER,
      isActive: true,
    },
  });

  const existingTestAddr = await prisma.address.findFirst({
    where: { userId: testCustomer.id },
  });
  if (!existingTestAddr) {
    await prisma.address.create({
      data: {
        userId: testCustomer.id,
        label: 'Home',
        street: '100 Feet Road, Indiranagar',
        city: 'Bangalore',
        state: 'Karnataka',
        postalCode: '560038',
        latitude: 12.9716,
        longitude: 77.6412,
        isDefault: true,
      },
    });
  }

  const testVendorUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '9999999998',
        role: UserRole.VENDOR,
      },
    },
    update: {
      name: 'Test Vendor',
      email: 'vendor.test@yourmart.com',
      isActive: true,
    },
    create: {
      phone: '9999999998',
      email: 'vendor.test@yourmart.com',
      name: 'Test Vendor',
      role: UserRole.VENDOR,
      isActive: true,
    },
  });

  const testVendor = await prisma.vendor.upsert({
    where: { userId: testVendorUser.id },
    update: {},
    create: {
      userId: testVendorUser.id,
      businessName: 'YourMart Test Mart LLP',
      ownerName: 'Test Vendor',
      gstin: '29TESTV1234F1Z5',
      pan: 'TESTV1234F',
      verificationStatus: VerificationStatus.APPROVED,
    },
  });

  const existingTestSub = await prisma.subscription.findFirst({
    where: { vendorId: testVendor.id, status: SubscriptionStatus.ACTIVE },
  });
  if (!existingTestSub) {
    await prisma.subscription.create({
      data: {
        vendorId: testVendor.id,
        planId: growthPlan.id,
        status: SubscriptionStatus.ACTIVE,
        startAt: new Date(),
        endAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });
  }

  const testShop = await prisma.shop.upsert({
    where: { slug: 'yourmart-test-mart' },
    update: {},
    create: {
      vendorId: testVendor.id,
      categoryId: groceryCategory.id,
      name: 'YourMart Test Mart',
      slug: 'yourmart-test-mart',
      description: 'QA test neighborhood store for fast checkout and order testing.',
      street: '80 Feet Road, Koramangala 4th Block',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560034',
      latitude: 12.9352,
      longitude: 77.6245,
      deliveryRadiusKm: 10.0,
      minOrderAmount: 50.0,
      isOpen: true,
      isVerified: true,
    },
  });

  for (let day = 0; day <= 6; day++) {
    await prisma.shopHour.upsert({
      where: { shopId_dayOfWeek: { shopId: testShop.id, dayOfWeek: day } },
      update: {},
      create: {
        shopId: testShop.id,
        dayOfWeek: day,
        openTime: '06:00',
        closeTime: '23:59',
        isClosed: false,
      },
    });
  }

  await prisma.shopDeliverySetting.upsert({
    where: { shopId: testShop.id },
    update: {},
    create: {
      shopId: testShop.id,
      mode: DeliveryMode.YOURMART_MANAGED,
      baseDeliveryFee: 20.0,
      perKmRate: 8.0,
      freeDeliveryThreshold: 299.0,
    },
  });

  const testDriverUser = await prisma.user.upsert({
    where: {
      phone_role: {
        phone: '9999999997',
        role: UserRole.DELIVERY_PARTNER,
      },
    },
    update: {
      name: 'Test Driver',
      email: 'driver.test@yourmart.com',
      isActive: true,
    },
    create: {
      phone: '9999999997',
      email: 'driver.test@yourmart.com',
      name: 'Test Driver',
      role: UserRole.DELIVERY_PARTNER,
      isActive: true,
    },
  });

  await prisma.deliveryPartner.upsert({
    where: { userId: testDriverUser.id },
    update: {},
    create: {
      userId: testDriverUser.id,
      vehicleType: 'BIKE',
      isOnline: true,
      isVerified: true,
      currentLat: 12.9716,
      currentLng: 77.5946,
      lastLocationAt: new Date(),
    },
  });

  console.log('✅ YourMart database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
