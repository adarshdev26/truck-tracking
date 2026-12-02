import "dotenv/config";
import { PrismaClient, DriverStatus, TruckStatus, UserRole } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not defined");
}

const adapter = new PrismaNeon({ connectionString: DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding demo data...");

  const user = await prisma.user.upsert({
    where: { email: "driver@demo.local" },
    update: {},
    create: {
      name: "Alex Morgan",
      email: "driver@demo.local",
      passwordHash: "demo-hash",
      role: UserRole.DRIVER,
    },
  });

  console.log(`User created/updated: ${user.name} (${user.id})`);

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@demo.local" },
    update: {},
    create: {
      name: "Admin User",
      email: "admin@demo.local",
      passwordHash: "demo-hash",
      role: UserRole.ADMIN,
    },
  });

  console.log(`Admin user created/updated: ${adminUser.name} (${adminUser.id})`);

  const truck = await prisma.truck.upsert({
    where: { registrationNumber: "TRK-4821" },
    update: {},
    create: {
      registrationNumber: "TRK-4821",
      make: "Demo",
      model: "Truck",
      status: TruckStatus.ACTIVE,
    },
  });

  console.log(`Truck created/updated: ${truck.registrationNumber} (${truck.id})`);

  const driver = await prisma.driver.upsert({
    where: { userId: user.id },
    update: {
      phone: "+1-555-0123",
      licenseNumber: "DL-12345678",
      status: DriverStatus.ACTIVE,
      truckId: truck.id,
    },
    create: {
      userId: user.id,
      phone: "+1-555-0123",
      licenseNumber: "DL-12345678",
      status: DriverStatus.ACTIVE,
      truckId: truck.id,
    },
  });

  console.log(`Driver created/updated: ${driver.id}`);
  console.log(`Driver linked to truck: ${truck.registrationNumber}`);

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });