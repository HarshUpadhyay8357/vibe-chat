"use client"
import React from 'react'
import { useState, useEffect } from 'react'
import Link from "next/link";
import { useRouter } from "next/navigation"

const generateRoomCode = () => {
  return Math.floor(1000 + Math.random() * 9000).toString()
}

const page = () => {
  const [username, setUsername] = useState("")
  const [roomCode, setRoomCode] = useState("")
  const [error, setError] = useState("")
  const router = useRouter()

  const handleCreateRoom = () => {
    if (!username.trim()) {
      setError("username required to create room")
      return
    }

    const newRoom = generateRoomCode()
    setError("")
    sessionStorage.setItem("pendingUsername", username)
    sessionStorage.setItem("joinMode", "create")
    router.push(`/room/${newRoom}`)
  }

  const handleJoin = (e) => {
  if (e) e.preventDefault()

  if (!username.trim()) {
    setError("username required to join room")
    return
  }
  if (!roomCode.trim()) {
    setError("room code required")
    return
  }
  if (roomCode.length !== 4) {
    setError("room code length must be 4")
    return
  }

  setError("")
  sessionStorage.setItem("pendingUsername", username)
  sessionStorage.setItem("joinMode", "join")
  router.push(`/room/${roomCode}`)
}

  return (
    <div className='h-screen w-full bg-linear-to-b from-blue-950 to-black flex justify-center items-center'>
      <div className='container bg-slate-400/20 min-h-[70vh] w-[90%] max-w-3xl p-6 md:p-8 rounded-2xl z-0 flex flex-col items-center gap-8 md:gap-14'>
        <div className="header flex gap-0 font-bold text-4xl sm:text-5xl md:text-6xl">
          <h1 className='text-white'>Vibe</h1>
          <h1 className='text-cyan-300'>Chat</h1>
        </div>
        <div className="username flex gap-6">
          <input value={username} onChange={(e) => { setUsername(e.target.value) }} className='border-2 border-indigo-500 outline-none rounded-xl p-2 placeholder-cyan-500 w-full sm:w-96' type="text" placeholder='Enter your username' />
        </div>
        <div className="room flex flex-col md:flex-row items-center gap-4 md:gap-6 w-full justify-center">
          <div className="create relative w-full max-w-sm md:w-auto md:min-w-[40%]">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth={1.8}
              className="w-6 h-6  stroke-indigo-500 absolute left-5 top-1/2 -translate-y-1/2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
            <button
              onClick={handleCreateRoom}
              className="border-2 border-indigo-500 rounded-xl font-bold text-cyan-500 p-2 w-full cursor-pointer"
            >
              Create a room
            </button>
          </div>
          <div className="hidden md:block text-5xl text-slate-400">|</div>
          <div className='flex gap-2 w-full max-w-sm md:w-auto'>
            <form onSubmit={handleJoin} className='flex relative flex-1'>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth={1.8}
                className="w-6 h-6 stroke-indigo-500 absolute left-3 top-1/2 -translate-y-1/2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="7" cy="12" r="4" />
                <path d="M11 12h9" />
                <path d="M16 12v3" />
                <path d="M19 12v2" />
              </svg>
              <input value={roomCode} onChange={(e) => { setRoomCode(e.target.value) }} className='border-2 border-indigo-500 outline-none rounded-xl p-2 pl-10 placeholder-cyan-500 w-full min-w-0' type="text" placeholder='Enter room code' />
            </form>
            <button type='button' onClick={handleJoin} className="border-2 border-indigo-500 rounded-xl font-bold text-cyan-500 p-2 px-6 w-auto cursor-pointer">
              Join
            </button>
          </div>
        </div>
        {error && (
          <p className="text-red-400 text-sm font-bold mt-2">
            {error}
          </p>
        )}
        <div className="text-cyan-500 font-medium">
          <p>Need a code? Create a room, share you room id with a friend to join.</p>
        </div>
      </div>
    </div>
  )
}

export default page
