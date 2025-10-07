const JWT_SECRET = process.env.JWT_SECRET || "default_secret";
console.log("JWT_SECRET:", JWT_SECRET);
export { JWT_SECRET };