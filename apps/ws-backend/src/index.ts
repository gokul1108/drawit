import { RawData, WebSocket, WebSocketServer } from "ws";
import jwt, { JwtPayload } from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";
const wss = new WebSocketServer({ port: 8080 });

type JoinRoomMessage = {
  type: "join_room";
  roomName: string;
};

type LeaveRoomMessage = {
  type: "leave_room";
  roomName: string;
};

type ChatMessage = {
  type: "chat";
  roomName: string;
  message: string;
};

type ClientMessage = JoinRoomMessage | LeaveRoomMessage | ChatMessage;

interface ConnectionMeta {
  userId: string;
  rooms: Set<string>;
}

const userConnections = new Map<string, Set<WebSocket>>();
const roomMembers = new Map<string, Set<WebSocket>>();
const connectionMeta = new Map<WebSocket, ConnectionMeta>();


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

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function parseMessage(data: RawData): ClientMessage | null {
  try {
    const parsed = JSON.parse(data.toString()) as {
      type?: string;
      roomName?: string;
      message?: string;
    };

    if (!parsed?.type) {
      return null;
    }

    if (
      (parsed.type === "join_room" || parsed.type === "leave_room") &&
      typeof parsed.roomName === "string"
    ) {
      return {
        type: parsed.type,
        roomName: parsed.roomName,
      };
    }

    if (
      parsed.type === "chat" &&
      typeof parsed.roomName === "string" &&
      typeof parsed.message === "string"
    ) {
      return {
        type: "chat",
        roomName: parsed.roomName,
        message: parsed.message,
      };
    }

    return null;
  } catch {
    return null;
  }
}

function addConnection(userId: string, ws: WebSocket) {
  if (!userConnections.has(userId)) {
    userConnections.set(userId, new Set());
  }

  userConnections.get(userId)?.add(ws);
  connectionMeta.set(ws, { userId, rooms: new Set() });
}

function joinRoom(ws: WebSocket, roomName: string): boolean {
  const meta = connectionMeta.get(ws);
  if (!meta) {
    return false;
  }

  if (meta.rooms.has(roomName)) {
    return true;
  }

  meta.rooms.add(roomName);

  if (!roomMembers.has(roomName)) {
    roomMembers.set(roomName, new Set());
  }

  roomMembers.get(roomName)?.add(ws);
  return true;
}

function leaveRoom(ws: WebSocket, roomName: string): boolean {
  const meta = connectionMeta.get(ws);
  if (!meta || !meta.rooms.has(roomName)) {
    return false;
  }

  meta.rooms.delete(roomName);

  const members = roomMembers.get(roomName);
  members?.delete(ws);
  if (members && members.size === 0) {
    roomMembers.delete(roomName);
  }

  return true;
}

function removeConnection(ws: WebSocket) {
  const meta = connectionMeta.get(ws);
  if (!meta) {
    return;
  }

  for (const roomName of meta.rooms) {
    const members = roomMembers.get(roomName);
    members?.delete(ws);
    if (members && members.size === 0) {
      roomMembers.delete(roomName);
    }
  }

  const sockets = userConnections.get(meta.userId);
  sockets?.delete(ws);
  if (sockets && sockets.size === 0) {
    userConnections.delete(meta.userId);
  }

  connectionMeta.delete(ws);
}

function broadcastToRoom(
  senderWs: WebSocket,
  roomName: string,
  payload: Record<string, string>
) {
  const members = roomMembers.get(roomName);
  if (!members) {
    return;
  }

  for (const ws of members) {
    if (ws !== senderWs) {
      sendJson(ws, payload);
    }
  }
}

wss.on("connection", (ws:WebSocket, req) => {
  const url = req.url;
  if (!url) {
    ws.close(1008, "Missing URL");
    return;
  }

  const queryString = url.includes("?") ? url.split("?")[1] : "";
  const queryParams = new URLSearchParams(queryString);
  const token = queryParams.get("token") || "";
  const userId = authenticateToken(token);
  if (!userId) {
    ws.close(1008, "Unauthorized");
    return;
  }

  addConnection(userId, ws);
  

  ws.on("message", (data) => {
    const parsedData = parseMessage(data);
    if (!parsedData) {
      sendJson(ws, { error: "Invalid message format or missing fields" });
      return;
    }

    if (parsedData.type === "join_room") {
      joinRoom(ws, parsedData.roomName);
      sendJson(ws, { message: `Joined room ${parsedData.roomName}` });
      return;
    }

    if (parsedData.type === "leave_room") {
      const left = leaveRoom(ws, parsedData.roomName);
      if (!left) {
        sendJson(ws, { error: `You are not in room ${parsedData.roomName}` });
      } else {
        sendJson(ws, { message: `Left room ${parsedData.roomName}` });
      }
      return;
    }

    const meta = connectionMeta.get(ws);
    if (!meta?.rooms.has(parsedData.roomName)) {
      sendJson(ws, { error: `You are not in room ${parsedData.roomName}` });
      return;
    }

    broadcastToRoom(ws, parsedData.roomName, {
      room: parsedData.roomName,
      from: meta.userId,
      message: parsedData.message,
    });
  });

  ws.on("close", () => {
    removeConnection(ws);
  });

  ws.on("error", () => {
    removeConnection(ws);
  });
});