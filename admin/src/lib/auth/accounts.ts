export interface DemoAccount {
  username: string;
  password: string;
  email: string;
  role: "ADMIN" | "DRIVER";
}

export function getDemoAccounts(): DemoAccount[] {
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const driverUsername = process.env.DRIVER_USERNAME;
  const driverPassword = process.env.DRIVER_PASSWORD;

  const accounts: DemoAccount[] = [];

  if (adminUsername && adminPassword) {
    accounts.push({
      username: adminUsername,
      password: adminPassword,
      email: "admin@demo.local",
      role: "ADMIN",
    });
  }

  if (driverUsername && driverPassword) {
    accounts.push({
      username: driverUsername,
      password: driverPassword,
      email: "driver@demo.local",
      role: "DRIVER",
    });
  }

  return accounts;
}

export function findAccount(username: string, password: string): DemoAccount | null {
  const accounts = getDemoAccounts();
  return accounts.find((acc) => acc.username === username && acc.password === password) ?? null;
}