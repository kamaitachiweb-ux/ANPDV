process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:55432/erp_test?schema=public";
process.env.JWT_ACCESS_SECRET = "test-access-secret-com-mais-de-16-chars";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-com-mais-de-16-chars";
process.env.ACCESS_TOKEN_TTL = "15m";
process.env.REFRESH_TOKEN_TTL_DAYS = "7";
process.env.FRONTEND_URL = "http://localhost:3000";
