import "dotenv/config"
import { db } from "./db.js"
const test = await db.execute("SELECT 1")
console.log("DB connected")

import { WebSocketServer } from "ws";
import { v4 as uuidv4 } from "uuid";
const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });
console.log(`WebSocket server running on port ${PORT}`);

const roomClients = new Map()

function getUsernames(room) {
    const clients = roomClients.get(room)
    if (!clients) return []
    return Array.from(clients).map(client => client.username || "Guest")
}

function broadcast(room, payload) {
    const clients = roomClients.get(room)
    if (!clients) return
    clients.forEach(client => {
        if (client.readyState === 1)
            client.send(JSON.stringify(payload))
    })
}

async function createSession(sessionId, userId, username, roomId) {
    await db.execute({
        sql: `INSERT INTO sessions (id,user_id,username,room_id,created_at) VALUES(?,?,?,?,?)`,
        args: [sessionId, userId, username, roomId, Date.now()]
    })
}

async function getSession(sessionId) {
    const result = await db.execute({
        sql: `SELECT * FROM sessions where id=?`,
        args: [sessionId]
    })
    return result.rows[0] || null
}

async function deleteSession(userId, room_id) {
    await db.execute({
        sql: `DELETE FROM sessions where user_id=? AND room_id=?`,
        args: [userId, room_id]
    })
}

async function saveMessage(id, roomId, sender, text, senderSessionId, senderUserId) {
    await db.execute({
        sql: `INSERT INTO messages (id, room_id, sender , text, sender_session_id, user_id, created_at) VALUES (?,?,?,?,?,?,?)`,
        args: [id, roomId, sender, text, senderSessionId, senderUserId, Date.now()]
    })
}

async function getRoomMessages(roomId, limit = 50) {
    const result = await db.execute({
        sql: `
SELECT 
  id,
  sender,
  text,
  created_at,
  sender_session_id as senderSessionId,
  user_id as senderUserId
FROM messages
WHERE room_id=?
ORDER BY created_at ASC
LIMIT ?
`,

        args: [roomId, limit]
    })
    return result.rows
}

async function ensureUser(userId) {
    await db.execute({
        sql: `INSERT OR IGNORE INTO users (id, created_at) VALUES (?, ?)`,
        args: [userId, Date.now()]
    })
}

async function getRoom(roomId) {
    const res = await db.execute({
        sql: `SELECT * FROM rooms where room_id = ?`,
        args: [roomId]
    })
    return res.rows[0]
}

async function createRoom(roomId, userId) {
    await db.execute({
        sql: `INSERT INTO rooms (room_id, user1_id, created_at) VALUES(?,?,?)`,
        args: [roomId, userId, Date.now()]
    })
}

async function addSecondUser(roomId, userId) {
    await db.execute({
        sql: `
          UPDATE rooms
          SET user2_id = ?
          WHERE room_id = ? AND user2_id IS NULL
        `,
        args: [userId, roomId]
    })
}

wss.on("connection", (ws, req) => {
    console.log("client connected");

    (async () => {
        const cookieHeader = req.headers.cookie || "";
        const cookies = Object.fromEntries(
            cookieHeader.split(";").map(c => c.trim().split("="))
        );

        let userId = cookies.userId;

        if (!userId) {
            userId = uuidv4();
            ws.send(JSON.stringify({
                type: "set_user_id",
                userId
            }));
        }

        ws.userId = userId;

        await ensureUser(userId);

    })().catch(err => {
        console.error("WS connection init failed", err);
        ws.close();
    });

    ws.on("message", async (data) => {
        const msg = JSON.parse(data.toString())

        if (msg.type === "join") {
            ws.room = msg.room;

            if (msg.userId) {
                ws.userId = msg.userId
                await ensureUser(ws.userId)
            }

            const roomId = msg.room
            const userId = ws.userId

            let room = await getRoom(roomId)

            if (!room) {
                if (msg.joinMode === "join") {
                    ws.send(JSON.stringify({
                        type: "error",
                        message: "room not found"
                    }))
                    ws.close()
                    return
                }
                if (msg.joinMode === "create") {
                    await createRoom(roomId, userId)
                    room = await getRoom(roomId)
                }
                else {
                    ws.send(JSON.stringify({ type: "error", message: "room not found" }))
                    ws.close()
                    return
                }
            }
            else if (!room.user2_id && room.user1_id !== userId) {
                await addSecondUser(roomId, userId)
                room = await getRoom(roomId)
            }
            else {

                if (!room.user1_id) {
                    await db.execute({
                        sql: `UPDATE rooms SET user1_id=? WHERE room_id=?`,
                        args: [userId, roomId]
                    })
                    room = await getRoom(roomId)
                }

                else if (!room.user2_id && room.user1_id !== userId) {
                    await addSecondUser(roomId, userId)
                }

                if (room.user1_id !== userId && room.user2_id !== userId) {
                    ws.send(JSON.stringify({
                        type: "error",
                        message: "room access denied"
                    }))
                    ws.close()
                    return
                }
            }

            const username = msg.username || "Guest_" + Math.floor(Math.random() * 1000);

            if (!roomClients.has(roomId))
                roomClients.set(roomId, new Set())

            const clients = roomClients.get(roomId)

            const sessionId = uuidv4()
            ws.username = username
            ws.sessionId = sessionId

            await db.execute({
                sql: "DELETE FROM sessions WHERE user_id=? AND room_id=?",
                args: [ws.userId, roomId]
            });
            await createSession(sessionId, ws.userId, username, roomId)

            const joinMessageId = uuidv4()
            await saveMessage(
                joinMessageId,
                roomId,
                "system",
                `${ws.username} joined the room`,
                null,
                null
            )

            clients.add(ws)

            const currentCount = clients.size;
            const statusPayload = { type: "room_status", users: currentCount, usernames: getUsernames(roomId) };

            ws.send(JSON.stringify({
                type: "session",
                sessionId: sessionId,
                username: username
            }))

            ws.send(JSON.stringify(statusPayload));
            broadcast(roomId, statusPayload);

            for (const client of clients) {
                if (client !== ws && client.readyState === 1) {
                    client.send(JSON.stringify({
                        type: "chat",
                        sender: "system",
                        text: `${ws.username} joined the room`,
                        id: joinMessageId
                    }))
                }
            }

            (async () => {
                try {
                    const history = await getRoomMessages(roomId)

                    ws.send(JSON.stringify({
                        type: "history",
                        messages: history
                    }))

                    // clients.forEach(client => {
                    //     if (client !== ws && client.readyState === 1) {
                    //         client.send(JSON.stringify({
                    //             type: "chat",
                    //             sender: "system",
                    //             text: `${ws.username} joined the room`,
                    //             id: joinMessageId
                    //         }))
                    //     }
                    // })

                } catch (error) {
                    console.error("DB Error in join:", error);
                }
            })()
            return
        }

        if (msg.type === "reconnect") {
            try {
                const session = await getSession(msg.sessionId);
                if (!session) {
                    ws.send(JSON.stringify({ type: "error", message: "session expired" }));
                    return;
                }

                ws.userId = session.user_id

                ws.room = session.room_id;
                ws.username = session.username;
                ws.sessionId = session.id;

                if (!roomClients.has(ws.room)) roomClients.set(ws.room, new Set());
                const clients = roomClients.get(ws.room);

                clients.forEach(c => { if (c.sessionId === ws.sessionId) clients.delete(c); });
                clients.add(ws);

                ws.send(JSON.stringify({
                    type: "session",
                    sessionId: ws.sessionId,
                    username: ws.username
                }))

                ws.send(JSON.stringify({ type: "reconnected" }));
                broadcast(ws.room, { type: "room_status", users: clients.size, usernames: getUsernames(ws.room) });

                const history = await getRoomMessages(ws.room);
                ws.send(JSON.stringify({ type: "history", messages: history }));
            } catch (err) {
                console.error("Reconnect Error:", err);
            }
            return;
        }

        if (msg.type === "chat") {
            const room = ws.room
            if (!room)
                return
            const clients = roomClients.get(room)
            if (!clients)
                return
            const session = await getSession(msg.sessionId)
            if (!session) {
                ws.send(JSON.stringify({
                    type: "error",
                    message: "unauthorized"
                }))
                return
            }
            if (session.user_id !== ws.userId) {
                ws.send(JSON.stringify({
                    type: "error",
                    message: "identity mismatch"
                }))
                ws.close()
                return
            }
            const messageId = uuidv4()
            await saveMessage(
                messageId,
                session.room_id,
                session.username,
                msg.text,
                session.id,
                session.user_id
            )
            for (const client of clients) {
                if (client.readyState !== 1) continue

                client.send(JSON.stringify({
                    type: "chat",
                    sender: session.username,
                    senderSessionId: session.id,
                    senderUserId: session.user_id,
                    room: session.room_id,
                    text: msg.text,
                    id: messageId
                }))
            }
        }

        if (msg.type === "typing_start" || msg.type === "typing_stop") {
            const session = await getSession(msg.sessionId)
            if (!session) {
                ws.send(JSON.stringify({
                    type: "error",
                    message: "unauthorized"
                }))
                return
            }
            if (session.user_id !== ws.userId) return
            broadcast(ws.room, {
                type: msg.type,
                username: session.username,
                sessionId: msg.sessionId
            })
            return
        }

    })

    ws.on("close", () => {
        const room = ws.room;
        if (!room) return;

        const clients = roomClients.get(room);
        if (clients) {
            clients.delete(ws);
            if (clients.size === 0) {
                roomClients.delete(room)
            }
        }

        if (!ws.sessionId) return;

        function isSessionActiveInRoom(room, sessionId) {
            const clients = roomClients.get(room)
            if (!clients) return false
            for (const client of clients) {
                if (client.sessionId === sessionId) {
                    return true
                }
            }
            return false
        }

        setTimeout(async () => {
            const stillActive = isSessionActiveInRoom(room, ws.sessionId)
            if (stillActive) return

            const session = await getSession(ws.sessionId)
            if (!session) return

            await deleteSession(ws.userId, ws.room)

            await db.execute({
                sql: `UPDATE rooms SET user1_id = NULL WHERE room_id = ? AND user1_id = ?`,
                args: [room, ws.userId]
            })

            await db.execute({
                sql: `UPDATE rooms SET user2_id = NULL WHERE room_id = ? AND user2_id = ?`,
                args: [room, ws.userId]
            })

            const leaveMessageId = uuidv4()
            await saveMessage(
                leaveMessageId,
                room,
                "system",
                `${ws.username} left the room`,
                null,
                null
            )

            broadcast(room, {
                type: "chat",
                sender: "system",
                text: `${ws.username} left the room`,
                id: Date.now()
            })

            broadcast(room, {
                type: "room_status",
                users: roomClients.get(room)?.size || 0,
                usernames: getUsernames(room)
            })
        }, 3333)

    })
})
