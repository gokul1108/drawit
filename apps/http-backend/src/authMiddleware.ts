import { json, NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";

export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = req.headers["authorization"] || "";

  if (!token) {
    res.status(401).json({
      message: "User Not authorised",
    });
  }

  const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  if (!decoded) {
    res.status(401).json({
      message: "User Not authorised",
    });
  }
  req.userId = decoded.userId;
  next();
}
