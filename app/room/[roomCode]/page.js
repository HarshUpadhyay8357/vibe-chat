"use client"
import React from 'react'
import { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams } from 'next/navigation'

function getCookie(name) {
    return document.cookie
        .split("; ")
        .find(row => row.startsWith(name + "="))
        ?.split("=")[1];
}

const page = () => {
    const [message, setmessage] = useState("")
    const [messages, setmessages] = useState([])
    const params = useParams()
    const [isTyping, setisTyping] = useState(false)
    const typingTimeout = useRef(null)
    const [sessionId, setsessionId] = useState(null)
    const [hadSecondUser, setHadSecondUser] = useState(false)
    const [isDenied, setIsDenied] = useState(false)
    const [myUsername, setMyUsername] = useState(null)
    const [usersCount, setUsersCount] = useState(0)
    const isSocketOpen = useRef(false)
    const usernameRef = useRef(null)
    const hasConnectedRef = useRef(false)
    const isWaiting = !isDenied && (usersCount === 0 || usersCount === 1)
    const sessionIdRef = useRef(null);
    const [joinError, setJoinError] = useState(null)
    const [myUserId, setMyUserId] = useState(null)
    const [otherUserName, setOtherUserName] = useState(null)

    const socket = useRef(null)
    useEffect(() => {
        if (hasConnectedRef.current) return
        hasConnectedRef.current = true
        if (!params.roomCode) return;

        if (!getCookie("userId")) {
            const newId = crypto.randomUUID();
            document.cookie = `userId=${newId}; path=/; max-age=31536000`;
        }

        setMyUserId(getCookie("userId"))

        const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080";
        socket.current = new WebSocket(WS_URL);

        socket.current.onmessage = (e) => {
            const data = JSON.parse(e.data)

            if (data.type === "room_status") {
                setUsersCount(data.users)
                if (data.usernames) {
                    const other = data.usernames.find(name => name !== usernameRef.current)
                    if (other) {
                        setOtherUserName(other)
                    }
                }
                return
            }

            if (data.type === "error") {
                if (data.message === "room not found") {
                    alert("This room does not exist. Please create a room first.")
                    window.location.href = "/signIn"
                    return
                }
                if (data.message === "room access denied") {
                    setJoinError("This room is private")
                    socket.current.close()
                    return
                }
            }

            if (data.type === "error" && data.message?.toLowerCase() === "room is full") {
                alert("Room is full. Only 2 users are allowed.")
                setIsDenied(true)
                socket.current.close()
                return
            }

            if (data.type === "error" && data.message === "session expired") {
                sessionStorage.removeItem("sessionId")

                socket.current.send(JSON.stringify({
                    type: "join",
                    room: params.roomCode,
                    userId: getCookie("userId"),
                    username: localStorage.getItem("username") || "You"
                }))
                return
            }

            if (data.type === "chat") {
                setmessages((prev) => [...prev, data])
            }

            if (data.type === "typing_start") {
                const currentSessionId = sessionIdRef.current;
                console.log("typing_start", data.sessionId, currentSessionId)
                if (!currentSessionId) return
                if (data.sessionId !== currentSessionId) {
                    setisTyping(true)
                    return
                }
            }

            if (data.type === "typing_stop") {
                const currentSessionId = sessionIdRef.current;
                console.log("typing_stop", data.sessionId, currentSessionId)
                if (!currentSessionId) return
                if (data.sessionId !== currentSessionId) {
                    setisTyping(false)
                    return
                }
            }

            if (data.type === "session") {
                setsessionId(data.sessionId)
                sessionIdRef.current = data.sessionId
                setMyUsername(data.username)
                usernameRef.current = data.username
                sessionStorage.setItem("sessionId", data.sessionId)
                sessionStorage.removeItem("pendingUsername")
                return
            }

            if (data.type === "reconnected") {
                const savedSession = sessionStorage.getItem("sessionId")
                if (savedSession) setsessionId(savedSession)
                return
            }

            if (data.type === "history") {
                setmessages(data.messages)
                return
            }

            if (data.type === "set_user_id") {
                document.cookie = `userId=${data.userId}; path=/; max-age=31536000`
            }
        }

        socket.current.onopen = () => {
            isSocketOpen.current = true
            const savedSession = sessionStorage.getItem("sessionId")
            const pendingUsername = sessionStorage.getItem("pendingUsername")
            console.log("Connected to WebSocket server");

            if (savedSession) {
                socket.current.send(JSON.stringify({
                    type: "reconnect",
                    sessionId: savedSession,
                    room: params.roomCode
                }))
            }
            else {
                if (socket.current.readyState === WebSocket.OPEN) {
                    const savedName = sessionStorage.getItem("pendingUsername");
                    socket.current.send(JSON.stringify({
                        type: "join",
                        room: params.roomCode,
                        userId: getCookie("userId"),
                        username: savedName || "You",
                        joinMode: sessionStorage.getItem("joinMode")
                    }))
                }
            }
        };

        return () => {
        };
    }, [params.roomCode]);

    useEffect(() => {
        console.log(messages)
    }, [messages])

    const handleChange = (e) => {
        setmessage(e.target.value);

        if (usersCount < 2 || !sessionId) return;

        socket.current.send(JSON.stringify({
            type: "typing_start",
            sessionId
        }));

        clearTimeout(typingTimeout.current);
        typingTimeout.current = setTimeout(() => {
            if (socket.current?.readyState === WebSocket.OPEN) {
                socket.current.send(JSON.stringify({
                    type: "typing_stop",
                    sessionId
                }));
            }
        }, 800);
    };

    const handleSubmit = (e) => {
        e.preventDefault()
        if (!message.trim()) return

        socket.current.send(JSON.stringify({
            type: "typing_stop",
            sessionId
        }))
        socket.current.send(JSON.stringify({
            type: "chat",
            text: message,
            sessionId
        }))
        setmessage("")
    }

    const bottomRef = useRef(null)

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "auto" })
    }, [messages])

    const handleCopy = () => {
        navigator.clipboard.writeText(params.roomCode)
    }

    if (joinError) {
        return (
            <div className="flex h-screen items-center justify-center bg-black text-white">
                <div className="text-center space-y-4">
                    <h1 className="text-2xl font-bold">🚫 Access Denied</h1>
                    <p className="opacity-80">{joinError}</p>

                    <button
                        className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700"
                        onClick={() => window.location.href = "/signIn"}
                    >
                        Go Back
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className='h-dvh w-full bg-linear-to-b from-blue-950 to-black flex flex-col justify-center items-center overflow-hidden'>
            <div className="header flex gap-0 font-bold text-2xl sm:text-3xl md:text-4xl m-2">
                <h1 className='text-white'>Vibe</h1>
                <h1 className='text-cyan-300'>Chat</h1>
            </div>
            <div className='container bg-slate-400/10 flex-1 w-[95%] max-w-9xl rounded-2xl z-0 flex flex-col items-center justify-between gap-4 p-2 mb-2'>
                <div className="heading border-2 border-indigo-500 outline-none p-3 sm:p-4 w-full shrink-0 rounded-xl bg-slate-400/5">
                    <div className='flex flex-col sm:flex-row justify-between items-center w-full gap-2 sm:gap-0'>
                        <div className='flex items-center gap-1'>
                            <div className="roomcode text-white text-lg sm:text-2xl font-medium">Room</div>
                            <div className="roomcode text-cyan-300 text-lg sm:text-2xl font-medium">Code: </div>
                            <div className="code text-white text-lg sm:text-2xl font-bold">{params.roomCode}</div>
                            <button onClick={handleCopy} className="copy p-2 cursor-pointer hover:bg-white/10 rounded-full transition-colors">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="24"
                                    height="24"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="#6366f1"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                                </svg>
                            </button>
                        </div>
                        {otherUserName && (
                            <div className="flex items-center gap-2 bg-black/20 px-3 py-1 rounded-full sm:bg-transparent sm:px-0 sm:py-0">
                                <span className={`font-medium text-sm sm:text-xl ${usersCount < 2 ? "text-slate-500" : "text-cyan-300"}`}>
                                    {usersCount < 2 ? "Offline:" : "Chatting with:"}
                                </span>
                                <span className={`font-bold text-base sm:text-2xl truncate max-w-37.5 sm:max-w-none ${usersCount < 2 ? "text-slate-400" : "text-white"}`}>
                                    {otherUserName}
                                </span>
                                <div className={`h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full shrink-0 ${usersCount === 2
                                    ? "bg-green-500 animate-pulse"
                                    : "bg-red-500"
                                    }`}></div>
                            </div>
                        )}
                    </div>
                </div>
                <div className="chats flex-1 w-full overflow-y-auto px-4 space-y-4 py-4">

                    {messages.map((msg) => {
                        const isSystem = msg.sender === "system"
                        const isMe = (msg.senderUserId && msg.senderUserId === myUserId) || (msg.senderSessionId === sessionId)

                        return (
                            <div
                                key={msg.id}
                                className={`max-w-[80%] sm:max-w-[40%] w-fit text-sm sm:text-base
              ${isSystem
                                        ? "mx-auto text-center text-indigo-500 font-bold"
                                        : isMe
                                            ? "ml-auto bg-indigo-500/20 border border-indigo-500 rounded-2xl p-3 text-cyan-300"
                                            : "mr-auto bg-indigo-500/20 border border-indigo-500 rounded-2xl p-3 text-cyan-300"
                                    }`}
                            >
                                {msg.text}
                            </div>
                        )
                    })}

                    {isWaiting && (
                        <div className="flex flex-col gap-2 items-center justify-center opacity-60">
                            <p className="text-cyan-300 font-medium">
                                {usersCount === 0
                                    ? "Connecting to room..."
                                    : "Waiting for other user to join..."}
                            </p>
                        </div>
                    )}

                    {isDenied && (
                        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50 p-6 text-center">
                            <div className="bg-slate-900 border-2 border-red-500 p-8 rounded-2xl">
                                <h2 className="text-red-500 text-2xl font-bold mb-2">Access Denied</h2>
                                <p className="text-gray-300">Room is full. Only 2 users are allowed.</p>
                            </div>
                        </div>
                    )}

                    <div ref={bottomRef} />
                </div>
                <form onSubmit={handleSubmit} className='w-full' action="submit">
                    {isTyping && usersCount === 2 && (
                        <div className="text-cyan-400 text-sm ml-4 animate-pulse m-4">
                            typing...
                        </div>
                    )}
                    <div className="relative w-full">
                        <input
                            disabled={usersCount < 2}
                            value={message}
                            onChange={handleChange}
                            // Added 'pr-12' to prevent text overlapping the button
                            className='border-2 border-indigo-500 outline-none rounded-xl p-2 pl-4 pr-12 placeholder-cyan-500 w-full bg-transparent text-cyan-300'
                            type="text"
                            placeholder={
                                usersCount === 0
                                    ? "Waiting for users..."
                                    : usersCount === 1
                                        ? "Waiting for the other user to join..."
                                        : "Enter your message..."
                            }
                        />

                        <button
                            type="submit"
                            disabled={usersCount < 2 || !message.trim()}
                            className="absolute right-4 top-1/2 -translate-y-1/2 p-1 hover:bg-indigo-500/20 rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#6366F1"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                width="24"
                                height="24"
                            >
                                <path d="M22 2L11 13" />
                                <path d="M22 2L15 22L11 13L2 9L22 2Z" />
                            </svg>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default page


