import type { Company, Role, User } from "../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        companyId: string;
        role: Role;
        user: Pick<User, "id" | "name" | "email" | "role" | "companyId" | "active">;
        company: Company;
      };
    }
  }
}

export {};
