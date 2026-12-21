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

interface SeedProductSpec {
  name: string;
  categoryId: string;
  brand: string;
  description: string;
  baseImage: string;
  price: number;
  mrp: number;
  stock: number;
}

async function upsertShopProduct(shopId: string, spec: SeedProductSpec) {
  let product = await prisma.product.findFirst({
    where: { name: spec.name },
  });

  if (!product) {
    product = await prisma.product.create({
      data: {
        categoryId: spec.categoryId,
        name: spec.name,
        brand: spec.brand,
        description: spec.description,
        baseImage: spec.baseImage,
      },
    });
  } else {
    product = await prisma.product.update({
      where: { id: product.id },
      data: {
        categoryId: spec.categoryId,
        brand: spec.brand,
        description: spec.description,
        baseImage: spec.baseImage,
      },
    });
  }

  const shopProduct = await prisma.shopProduct.upsert({
    where: {
      shopId_productId: {
        shopId,
        productId: product.id,
      },
    },
    update: {
      price: spec.price,
      mrp: spec.mrp,
      isActive: true,
    },
    create: {
      shopId,
      productId: product.id,
      price: spec.price,
      mrp: spec.mrp,
      isActive: true,
    },
  });

  await prisma.inventory.upsert({
    where: { shopProductId: shopProduct.id },
    update: {
      quantity: spec.stock,
    },
    create: {
      shopProductId: shopProduct.id,
      quantity: spec.stock,
      reservedQuantity: 0,
    },
  });
}

async function syncShopPostgisLocation(shopId: string, lat: number, lng: number) {
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE shops SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      lng,
      lat,
      shopId,
    );
  } catch {
    // PostGIS extension might not be enabled in minimal local setups; lat/lng fallback still works.
  }
}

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
  await prisma.subscriptionPlan.upsert({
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

  await prisma.subscriptionPlan.upsert({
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
  await prisma.serviceArea.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Indiranagar & Koramangala Cluster',
      city: 'Bangalore',
      isActive: true,
    },
  });

  // 5. Seed Vendor Categories with downloaded icons
  console.log('  -> Seeding Vendor Categories with icons...');
  const groceryCategory = await prisma.vendorCategory.upsert({
    where: { slug: 'groceries' },
    update: {
      name: 'Groceries',
      iconUrl: '/assets/categories/groceries.png',
      sortOrder: 1,
      isActive: true,
    },
    create: {
      name: 'Groceries',
      slug: 'groceries',
      iconUrl: '/assets/categories/groceries.png',
      sortOrder: 1,
      isActive: true,
    },
  });

  const fruitsVeggiesCategory = await prisma.vendorCategory.upsert({
    where: { slug: 'fruits-veggies' },
    update: {
      name: 'Fruits & Veg',
      iconUrl: '/assets/categories/fruits-veggies.png',
      sortOrder: 2,
      isActive: true,
    },
    create: {
      name: 'Fruits & Veg',
      slug: 'fruits-veggies',
      iconUrl: '/assets/categories/fruits-veggies.png',
      sortOrder: 2,
      isActive: true,
    },
  });

  const dairyVendorCategory = await prisma.vendorCategory.upsert({
    where: { slug: 'dairy-bakery' },
    update: {
      name: 'Dairy & Bread',
      iconUrl: '/assets/categories/dairy-bakery.png',
      sortOrder: 3,
      isActive: true,
    },
    create: {
      name: 'Dairy & Bread',
      slug: 'dairy-bakery',
      iconUrl: '/assets/categories/dairy-bakery.png',
      sortOrder: 3,
      isActive: true,
    },
  });

  const snacksVendorCategory = await prisma.vendorCategory.upsert({
    where: { slug: 'snacks-beverages' },
    update: {
      name: 'Snacks & Tea',
      iconUrl: '/assets/categories/snacks-beverages.png',
      sortOrder: 4,
      isActive: true,
    },
    create: {
      name: 'Snacks & Tea',
      slug: 'snacks-beverages',
      iconUrl: '/assets/categories/snacks-beverages.png',
      sortOrder: 4,
      isActive: true,
    },
  });

  await prisma.vendorCategory.upsert({
    where: { slug: 'pharmacy' },
    update: {
      name: 'Wellness',
      iconUrl: '/assets/categories/pharmacy.png',
      sortOrder: 5,
      isActive: true,
    },
    create: {
      name: 'Wellness',
      slug: 'pharmacy',
      iconUrl: '/assets/categories/pharmacy.png',
      sortOrder: 5,
      isActive: true,
    },
  });

  await prisma.vendorCategory.upsert({
    where: { slug: 'meat-seafood' },
    update: {
      name: 'Meat & Fish',
      iconUrl: '/assets/categories/meat-seafood.png',
      sortOrder: 6,
      isActive: true,
    },
    create: {
      name: 'Meat & Fish',
      slug: 'meat-seafood',
      iconUrl: '/assets/categories/meat-seafood.png',
      sortOrder: 6,
      isActive: true,
    },
  });

  // 6. Seed Product Categories
  console.log('  -> Seeding Product Categories...');
  const fruitsCategory = await prisma.productCategory.upsert({
    where: { slug: 'fresh-fruits' },
    update: {},
    create: { name: 'Fresh Fruits', slug: 'fresh-fruits' },
  });

  const veggiesCategory = await prisma.productCategory.upsert({
    where: { slug: 'fresh-vegetables' },
    update: {},
    create: { name: 'Fresh Vegetables', slug: 'fresh-vegetables' },
  });

  const dairyCategory = await prisma.productCategory.upsert({
    where: { slug: 'dairy-bakery' },
    update: {},
    create: { name: 'Dairy & Bakery', slug: 'dairy-bakery' },
  });

  const staplesCategory = await prisma.productCategory.upsert({
    where: { slug: 'daily-staples' },
    update: {},
    create: { name: 'Daily Staples & Grains', slug: 'daily-staples' },
  });

  const snacksCategory = await prisma.productCategory.upsert({
    where: { slug: 'snacks-drinks' },
    update: {},
    create: { name: 'Snacks & Beverages', slug: 'snacks-drinks' },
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
        endAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // 8. Seed Pilot Shops with logos & cover banners
  console.log('  -> Seeding Pilot Shops with logos & banners...');
  const shop = await prisma.shop.upsert({
    where: { slug: 'fresh-greens-superstore' },
    update: {
      categoryId: fruitsVeggiesCategory.id,
      logoUrl: '/assets/shops/fresh-greens-logo.png',
      coverImageUrl: '/assets/shops/fresh-greens-cover.jpg',
      isOpen: true,
      isVerified: true,
    },
    create: {
      vendorId: vendor.id,
      categoryId: fruitsVeggiesCategory.id,
      name: 'Fresh Greens Superstore',
      slug: 'fresh-greens-superstore',
      description: 'Farm-fresh organic fruits, crisp greens, and daily pantry essentials delivered in 15 mins.',
      logoUrl: '/assets/shops/fresh-greens-logo.png',
      coverImageUrl: '/assets/shops/fresh-greens-cover.jpg',
      street: '12th Main Road, HAL 2nd Stage, Indiranagar',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560038',
      latitude: 12.9716,
      longitude: 77.5946,
      deliveryRadiusKm: 10.0,
      minOrderAmount: 149.0,
      isOpen: true,
      isVerified: true,
    },
  });
  await syncShopPostgisLocation(shop.id, 12.9716, 77.5946);

  const dairyShop = await prisma.shop.upsert({
    where: { slug: 'indiranagar-dairy-bakehouse' },
    update: {
      categoryId: dairyVendorCategory.id,
      logoUrl: '/assets/shops/dairy-craft-logo.png',
      coverImageUrl: '/assets/shops/dairy-craft-cover.jpg',
      isOpen: true,
      isVerified: true,
    },
    create: {
      vendorId: vendor.id,
      categoryId: dairyVendorCategory.id,
      name: 'Indiranagar Dairy & Bakehouse',
      slug: 'indiranagar-dairy-bakehouse',
      description: 'Morning-fresh A2 milk, artisan sourdough loaves, farm eggs, and cultured butter.',
      logoUrl: '/assets/shops/dairy-craft-logo.png',
      coverImageUrl: '/assets/shops/dairy-craft-cover.jpg',
      street: '100 Feet Road, Indiranagar',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560038',
      latitude: 12.9742,
      longitude: 77.6382,
      deliveryRadiusKm: 10.0,
      minOrderAmount: 99.0,
      isOpen: true,
      isVerified: true,
    },
  });
  await syncShopPostgisLocation(dairyShop.id, 12.9742, 77.6382);

  const snacksShop = await prisma.shop.upsert({
    where: { slug: 'quickbite-snacks-juices' },
    update: {
      categoryId: snacksVendorCategory.id,
      logoUrl: '/assets/shops/snack-hub-logo.png',
      coverImageUrl: '/assets/shops/snack-hub-cover.jpg',
      isOpen: true,
      isVerified: true,
    },
    create: {
      vendorId: vendor.id,
      categoryId: snacksVendorCategory.id,
      name: 'QuickBite Snacks & Juices',
      slug: 'quickbite-snacks-juices',
      description: 'Cold-pressed juices, kettle chips, roasted filter coffee & late-night munchies.',
      logoUrl: '/assets/shops/snack-hub-logo.png',
      coverImageUrl: '/assets/shops/snack-hub-cover.jpg',
      street: 'CMH Road, Indiranagar',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560038',
      latitude: 12.9785,
      longitude: 77.6408,
      deliveryRadiusKm: 10.0,
      minOrderAmount: 99.0,
      isOpen: true,
      isVerified: true,
    },
  });
  await syncShopPostgisLocation(snacksShop.id, 12.9785, 77.6408);

  for (const s of [shop, dairyShop, snacksShop]) {
    for (let day = 0; day <= 6; day++) {
      await prisma.shopHour.upsert({
        where: { shopId_dayOfWeek: { shopId: s.id, dayOfWeek: day } },
        update: {},
        create: {
          shopId: s.id,
          dayOfWeek: day,
          openTime: '07:00',
          closeTime: '23:00',
          isClosed: false,
        },
      });
    }

    await prisma.shopDeliverySetting.upsert({
      where: { shopId: s.id },
      update: {},
      create: {
        shopId: s.id,
        mode: DeliveryMode.YOURMART_MANAGED,
        baseDeliveryFee: 25.0,
        perKmRate: 8.0,
        freeDeliveryThreshold: 399.0,
      },
    });
  }

  // 9. Seed Master Products & Shop Inventory with downloaded product icons
  console.log('  -> Seeding Products & Shelf Inventory with icons...');
  const freshGreensProducts: SeedProductSpec[] = [
    {
      name: 'Organic Alphonso Mango (1 kg)',
      categoryId: fruitsCategory.id,
      brand: 'Ratnagiri Fresh',
      description: 'Handpicked naturally ripened Alphonso mangoes with rich aroma and sweetness.',
      baseImage: '/assets/products/mango.png',
      price: 320.0,
      mrp: 380.0,
      stock: 18,
    },
    {
      name: 'Fresh Tender Coconut (1 Piece)',
      categoryId: fruitsCategory.id,
      brand: 'Mysore Farms',
      description: 'Sweet and hydrating fresh green tender coconut packed with natural electrolytes.',
      baseImage: '/assets/products/coconut.png',
      price: 65.0,
      mrp: 75.0,
      stock: 30,
    },
    {
      name: 'Shimla Royal Apples (1 kg)',
      categoryId: fruitsCategory.id,
      brand: 'Himalayan Orchards',
      description: 'Crisp, juicy hand-sorted Shimla apples bursting with natural crunch.',
      baseImage: '/assets/products/apple.png',
      price: 185.0,
      mrp: 220.0,
      stock: 24,
    },
    {
      name: 'Hass Avocado (1 Piece)',
      categoryId: fruitsCategory.id,
      brand: 'Coorg Organics',
      description: 'Creamy buttery Hass avocado ready to slice for toast or guacamole.',
      baseImage: '/assets/products/avocado.png',
      price: 145.0,
      mrp: 175.0,
      stock: 14,
    },
    {
      name: 'Yelakki Bananas (500 g)',
      categoryId: fruitsCategory.id,
      brand: 'Farm Direct',
      description: 'Naturally sweet small Yelakki bananas sourced fresh every morning.',
      baseImage: '/assets/products/banana.png',
      price: 48.0,
      mrp: 58.0,
      stock: 40,
    },
    {
      name: 'Vine-Ripened Hybrid Tomatoes (1 kg)',
      categoryId: veggiesCategory.id,
      brand: 'Farm Direct',
      description: 'Plump, firm red tomatoes ideal for curries, chutneys, and salads.',
      baseImage: '/assets/products/tomato.png',
      price: 42.0,
      mrp: 55.0,
      stock: 35,
    },
    {
      name: 'Fresh Coriander & Mint Leaves',
      categoryId: veggiesCategory.id,
      brand: 'Farm Direct',
      description: 'Crisp, fragrant coriander and mint bunch sourced directly from local organic farms.',
      baseImage: '/assets/products/coriander.png',
      price: 25.0,
      mrp: 30.0,
      stock: 20,
    },
    {
      name: 'Farm Fresh Cow Milk (500 ml)',
      categoryId: dairyCategory.id,
      brand: 'Nandini',
      description: 'Pasteurized homogenized pure cow milk rich in protein and calcium.',
      baseImage: '/assets/products/milk.png',
      price: 34.0,
      mrp: 34.0,
      stock: 25,
    },
    {
      name: 'Organic Whole Wheat Sharbati Atta (5 kg)',
      categoryId: staplesCategory.id,
      brand: 'Aashirvaad Select',
      description: '100% MP Sharbati wheat flour for soft, golden rotis.',
      baseImage: '/assets/products/wheat-flour.png',
      price: 245.0,
      mrp: 275.0,
      stock: 20,
    },
    {
      name: 'Aged Sona Masoori Rice (5 kg)',
      categoryId: staplesCategory.id,
      brand: 'Royal Harvest',
      description: 'Lightweight aromatic daily rice with fluffy non-sticky grains.',
      baseImage: '/assets/products/rice.png',
      price: 360.0,
      mrp: 410.0,
      stock: 16,
    },
  ];

  for (const spec of freshGreensProducts) {
    await upsertShopProduct(shop.id, spec);
  }

  const dairyShopProducts: SeedProductSpec[] = [
    {
      name: 'Farm Fresh Cow Milk (500 ml)',
      categoryId: dairyCategory.id,
      brand: 'Nandini',
      description: 'Pasteurized homogenized pure cow milk rich in protein and calcium.',
      baseImage: '/assets/products/milk.png',
      price: 34.0,
      mrp: 36.0,
      stock: 40,
    },
    {
      name: 'Artisan Multigrain Sourdough Loaf (400 g)',
      categoryId: dairyCategory.id,
      brand: 'Crust & Crumb',
      description: 'Slow-fermented multigrain bakery bread baked fresh at dawn.',
      baseImage: '/assets/products/bread.png',
      price: 95.0,
      mrp: 110.0,
      stock: 18,
    },
    {
      name: 'Free-Range Brown Eggs (Pack of 6)',
      categoryId: dairyCategory.id,
      brand: 'Happy Hens',
      description: 'High-protein omega-3 rich brown farm eggs.',
      baseImage: '/assets/products/eggs.png',
      price: 84.0,
      mrp: 96.0,
      stock: 30,
    },
    {
      name: 'Cultured Salted Table Butter (100 g)',
      categoryId: dairyCategory.id,
      brand: 'Amul Gold',
      description: 'Rich, creamy pasteurized table butter for toast and baking.',
      baseImage: '/assets/products/butter.png',
      price: 58.0,
      mrp: 62.0,
      stock: 25,
    },
    {
      name: 'Filter Coffee Roast Ground (250 g)',
      categoryId: snacksCategory.id,
      brand: 'Coorg Estate',
      description: 'Authentic South Indian 80:20 Arabica-chicory dark roast.',
      baseImage: '/assets/products/coffee.png',
      price: 165.0,
      mrp: 195.0,
      stock: 22,
    },
  ];

  for (const spec of dairyShopProducts) {
    await upsertShopProduct(dairyShop.id, spec);
  }

  const snacksShopProducts: SeedProductSpec[] = [
    {
      name: 'Sea Salt Kettle Potato Chips (150 g)',
      categoryId: snacksCategory.id,
      brand: 'CrunchCraft',
      description: 'Thick-cut slow-cooked kettle chips dusted with flaky sea salt.',
      baseImage: '/assets/products/chips.png',
      price: 75.0,
      mrp: 90.0,
      stock: 35,
    },
    {
      name: 'Cold-Pressed Valencia Orange Juice (500 ml)',
      categoryId: snacksCategory.id,
      brand: 'Raw Pressery',
      description: '100% pure cold-pressed oranges with zero added sugar or preservatives.',
      baseImage: '/assets/products/juice.png',
      price: 130.0,
      mrp: 150.0,
      stock: 20,
    },
    {
      name: 'Filter Coffee Roast Ground (250 g)',
      categoryId: snacksCategory.id,
      brand: 'Coorg Estate',
      description: 'Authentic South Indian 80:20 Arabica-chicory dark roast.',
      baseImage: '/assets/products/coffee.png',
      price: 165.0,
      mrp: 195.0,
      stock: 18,
    },
    {
      name: 'Hass Avocado (1 Piece)',
      categoryId: fruitsCategory.id,
      brand: 'Coorg Organics',
      description: 'Creamy buttery Hass avocado ready to slice for toast or guacamole.',
      baseImage: '/assets/products/avocado.png',
      price: 145.0,
      mrp: 175.0,
      stock: 15,
    },
  ];

  for (const spec of snacksShopProducts) {
    await upsertShopProduct(snacksShop.id, spec);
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

  const existingPriyaAddr = await prisma.address.findFirst({
    where: { userId: customerUser.id },
  });
  if (!existingPriyaAddr) {
    await prisma.address.create({
      data: {
        userId: customerUser.id,
        label: 'Home',
        street: 'Flat 302, Green Glen Layout, Indiranagar',
        city: 'Bangalore',
        state: 'Karnataka',
        postalCode: '560038',
        latitude: 12.978,
        longitude: 77.601,
        isDefault: true,
      },
    });
  }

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

  // 13. Seed Platform Feature Flags & Mobile App Version Policies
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

  console.log('  -> Seeding Mobile App Version Policies (Android & iOS)...');
  await prisma.mobileAppVersionPolicy.upsert({
    where: { platform: 'android' },
    update: {},
    create: {
      platform: 'android',
      latestVersion: '1.0.0',
      minSupportedVersion: '1.0.0',
      softUpdateEnabled: false,
      forceUpdateEnabled: false,
      storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
      updateTitle: 'Update YourMart App',
      updateMessage:
        'A newer version of YourMart is available with faster checkout, improved tracking, and bug fixes.',
    },
  });

  await prisma.mobileAppVersionPolicy.upsert({
    where: { platform: 'ios' },
    update: {},
    create: {
      platform: 'ios',
      latestVersion: '1.0.0',
      minSupportedVersion: '1.0.0',
      softUpdateEnabled: false,
      forceUpdateEnabled: false,
      storeUrl: 'https://apps.apple.com/app/yourmart/id0000000000',
      updateTitle: 'Update YourMart App',
      updateMessage:
        'A newer version of YourMart is available with faster checkout, improved tracking, and bug fixes.',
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
    update: {
      categoryId: groceryCategory.id,
      logoUrl: '/assets/shops/test-mart-logo.png',
      coverImageUrl: '/assets/shops/test-mart-cover.jpg',
      isOpen: true,
      isVerified: true,
    },
    create: {
      vendorId: testVendor.id,
      categoryId: groceryCategory.id,
      name: 'YourMart Test Mart',
      slug: 'yourmart-test-mart',
      description: 'Neighborhood quick-mart with fresh produce, dairy, bread, snacks & daily staples.',
      logoUrl: '/assets/shops/test-mart-logo.png',
      coverImageUrl: '/assets/shops/test-mart-cover.jpg',
      street: '80 Feet Road, Koramangala 4th Block',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560034',
      latitude: 12.9352,
      longitude: 77.6245,
      deliveryRadiusKm: 12.0,
      minOrderAmount: 50.0,
      isOpen: true,
      isVerified: true,
    },
  });
  await syncShopPostgisLocation(testShop.id, 12.9352, 77.6245);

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

  // Give YourMart Test Mart a rich product catalogue too!
  const testMartProducts: SeedProductSpec[] = [
    ...freshGreensProducts.slice(0, 6),
    ...dairyShopProducts.slice(1, 4),
    ...snacksShopProducts.slice(0, 2),
  ];
  for (const spec of testMartProducts) {
    await upsertShopProduct(testShop.id, spec);
  }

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

  const testPartner = await prisma.deliveryPartner.upsert({
    where: { userId: testDriverUser.id },
    update: {},
    create: {
      userId: testDriverUser.id,
      vehicleType: 'BIKE',
      isOnline: true,
      isVerified: true,
      currentLat: 12.9352,
      currentLng: 77.6245,
      lastLocationAt: new Date(),
    },
  });

  try {
    await prisma.$executeRawUnsafe(
      `UPDATE delivery_partners SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      77.6245,
      12.9352,
      testPartner.id,
    );
  } catch {
    // Ignore if PostGIS extension is unavailable
  }

  // Seed browseable test coupons
  console.log('  -> Seeding promotional test coupons...');
  const validFrom = new Date();
  const validUntil = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
  await prisma.coupon.upsert({
    where: { code: 'WELCOME50' },
    update: { isActive: true, validUntil },
    create: {
      code: 'WELCOME50',
      description: '20% off up to ₹100 on your first YourMart order',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      minOrderValue: 149,
      maxDiscount: 100,
      maxUsesPerUser: 1,
      firstOrderOnly: true,
      validFrom,
      validUntil,
      isActive: true,
    },
  });
  await prisma.coupon.upsert({
    where: { code: 'SAVE30' },
    update: { isActive: true, validUntil },
    create: {
      code: 'SAVE30',
      description: 'Flat ₹30 off on orders above ₹199',
      discountType: 'FIXED',
      discountValue: 30,
      minOrderValue: 199,
      maxUsesPerUser: 5,
      firstOrderOnly: false,
      validFrom,
      validUntil,
      isActive: true,
    },
  });

  // Seed sample product variants on the first Test Mart shop product
  const firstTestProduct = await prisma.shopProduct.findFirst({
    where: { shopId: testShop.id },
    orderBy: { createdAt: 'asc' },
  });
  if (firstTestProduct) {
    const basePrice = Number(firstTestProduct.price);
    await prisma.productVariant.upsert({
      where: { sku: `YM-${firstTestProduct.id.slice(0, 8)}-500G` },
      update: {},
      create: {
        shopProductId: firstTestProduct.id,
        sku: `YM-${firstTestProduct.id.slice(0, 8)}-500G`,
        name: '500g Pack',
        attributes: { weight: '500g' },
        price: basePrice,
      },
    });
    await prisma.productVariant.upsert({
      where: { sku: `YM-${firstTestProduct.id.slice(0, 8)}-1KG` },
      update: {},
      create: {
        shopProductId: firstTestProduct.id,
        sku: `YM-${firstTestProduct.id.slice(0, 8)}-1KG`,
        name: '1kg Value Pack',
        attributes: { weight: '1kg' },
        price: Math.round(basePrice * 1.85 * 100) / 100,
      },
    });
  }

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
