import { WebSocket, WebSocketServer } from "ws";
import jwt, { JwtPayload } from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";
const wss = new WebSocketServer({ port: 8080 });

interface User {
  ws:WebSocket;
  rooms:Set<string>;
  
}

interface Message{
  type: "join_room" | "leave_room" | "chat";
  roomName?: string;
  message?: string;
}

// userId -> User(ws,rooms)
const users = new Map<string,User>();
// roomName -> Set of userIds
// golang -> [123,124,125]
const rooms = new Map<string,Set<string>>();


function authenticateToken(token: string): string | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload | string;

    if (typeof decoded === "string" || !decoded?.userId) {
      return null;
    }

    return decoded.userId as string;
  } catch (error) {
    console.error("JWT verification failed:", error);
    return null;
  }
}

function joinRoom(userId:string,roomName:string,ws:WebSocket){
   users.get(userId)?.rooms.add(roomName);
    if(!rooms.has(roomName)){
      rooms.set(roomName,new Set());
    }
    rooms.get(roomName)?.add(userId);
    ws.send(JSON.stringify({message: `Joined room ${roomName}` }));
}

wss.on("connection", (ws:WebSocket, req) => {
  const url = req.url;
  if (!url) {
    return;
  }
  const queryParams = new URLSearchParams(url.split("?")[1]);
  const token = queryParams.get("token") || "";
  const userId = authenticateToken(token);
  if (!userId) {
    ws.close();
    return;
  }
  
  users.set(userId,{ws,rooms:new Set()});


  ws.on("message", (data) => {

    const parsedData = JSON.parse(data.toString()); 
    const { type, roomName, message } = parsedData as Message;

    if (type === "join_room" && roomName) {
      joinRoom(userId,roomName,ws);
    } else if (type === "leave_room" && roomName) {
      users.get(userId)?.rooms.delete(roomName);
      rooms.get(roomName)?.delete(userId);
      ws.send(JSON.stringify({message: `Left room ${roomName}` }));
    } else if (type === "chat" && roomName && message) {
      const userRooms = users.get(userId)?.rooms;
      if (userRooms?.has(roomName)) {
        const userIds = rooms.get(roomName);
        userIds?.forEach((id) => {
          if (id !== userId) {
            const user = users.get(id);
            user?.ws.send(JSON.stringify({room:roomName,from:userId,message}));
          }
        });
      } else {
        ws.send(JSON.stringify({error: `You are not in room ${roomName}` }));
      }
    } else {
      ws.send(JSON.stringify({error: "Invalid message format or missing fields" }));
    }
  })});