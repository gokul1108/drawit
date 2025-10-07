import express from "express";
import { authMiddleware } from "./authMiddleware";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";
import {
  CreateRoomSChema,
  CreateSigninSchema,
  CreateuserSchema
} from "@repo/common/types";
import prismaClient from "@repo/db/client";
import bcrypt from "bcrypt";

const app = express();
app.use(express.json());

app.post("/api/v1/auth/signup", async (req, res) => {
  console.log("Request received at /signup ......",req.body);
  const { email, password, name } = req.body;
  console.log(req.body);
  const result = CreateuserSchema.safeParse({
    email,
    password,
    name,
  });
  try {
    if (!result.success) {

      return res.status(401).json({
        message: "Check your email or password",
        errors: result.error
      });
    }
    const userData = result.data;
    const existingUser = await prismaClient.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "User already exists",
      });
    }
    const hashedPassword = await bcrypt.hash(userData.password, 8);
    const user = await prismaClient.user.create({
      data: {
        email: userData.email,
        password: hashedPassword,
        name: userData.name,
      },
    });
  } catch (err) {
    return res.status(500).json({
      message: "Internal server Error",
    });
  }
  return res.status(200).json({
    message: "User created Successfully",
  });
});

app.post("/api/v1/auth/login", async (req, res) => {
  const { email, password } = req.body;

  const result = CreateSigninSchema.safeParse({
    email,
    password,
  });

  try {
    if (!result.success) {
      return res.status(400).json({
        message: "Check your email and password",
      });
    }
    console.log("Login request body received:");
    const signInData = result.data;
    const user = await prismaClient.user.findUnique({
      where: { 
        email: signInData.email 
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User Does Not exists please Sign Up to continue",
      });
    }
    console.log("User found in database:", user);

    const match = await bcrypt.compare(signInData.password, user.password);
    if (!match) {
      return res.status(401).json({
        message: "Check Your Password and try again",
      });
    }

    const token = jwt.sign(
      {
        userId: user.id,
      },
      JWT_SECRET
    );

    return res.status(200).json({
      message: "user Logged in Successfully",
      token,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Internal server error",
      error
    });
  }
});

app.post("/api/v1/room", authMiddleware, async (req, res) => {
  const result = CreateRoomSChema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      message: "Invalid Data",
      error: result.error
    });
  }
  const roomData = result.data;
  const userId = req.userId;
  if (!userId) {
    return res.status(401).json({
      message: "User Not authorised",
    });
  }
  try {
    const existingRoom = await prismaClient.room.findUnique({
      where: {
        slug: roomData.roomName,
      },
    });
    if (existingRoom) {
      return res.status(409).json({
        message: "Room already exists",
      });
    }
    const room = await prismaClient.room.create({
      data: {
        slug: roomData.roomName,
        adminId: userId,
      },
    });
    return res.status(200).json({
      room,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

app.listen(8081);
