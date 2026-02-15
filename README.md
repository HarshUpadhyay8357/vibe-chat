# VibeChat

A modern **real-time private chat application** that allows users to create or join private chat rooms using a unique room code and communicate instantly. This project is built as a learning-focused, resume-ready application demonstrating real-time communication, WebSocket architecture, session management, and cloud database integration.

> **Disclaimer**: This project is built for educational and portfolio purposes. It does not use end-to-end encryption and is not intended for production use.

---

## Features

* Real-time messaging using WebSockets
* Private room system with unique room codes
* Maximum 2 users per room for private communication
* Persistent message history stored in cloud database
* Automatic session recovery and reconnection support
* Live typing indicators
* Online/offline user presence detection
* Secure room access validation
* Fully responsive modern UI

---


## Tech Stack

### Frontend

* Next.js
* React
* Tailwind CSS
* Native WebSocket API

### Backend

* Node.js
* ws (WebSocket library)
* UUID
* dotenv

### Database

* Turso Cloud Database

---


## Project Structure

/app
/signIn
page.js → Username entry and room creation/join

/room/[roomCode]
page.js → Real-time chat interface

/websocket-server
index.js → WebSocket server handling rooms, sessions, and messaging

/db
db.js → Turso database connection

---

## Setup & Installation

### 1️ Clone the Repository

```bash
git clone https://github.com/your-username/vibechat.git
cd vibechat

```

### 2️ Install Dependencies

Frontend:
```bash
npm install
```


Backend:
```bash

npm install ws uuid dotenv
```

### 3️ Environment Variables

Create .env.local in frontend:
```bash
NEXT_PUBLIC_WS_URL=ws://localhost:8080
```

Create .env in backend:
```bash
PORT=8080
TURSO_DATABASE_URL=your_database_url
TURSO_AUTH_TOKEN=your_auth_token
```

### 4️ Run the WebSocket Server
```bash
node index.js
```

### 5️ Run the Development Server
```bash
npm run dev
```


### Open:

http://localhost:3000/signIn to view the website.

---

## Learning Outcomes


* Real-time communication using WebSockets
* Session and identity management
* Cloud database integration using Turso
* Full-stack application architecture
* Handling reconnections and persistent state
* Building modern responsive UI with Next.js and Tailwind CSS

---

## Future Improvements

* Music integration

* End-to-end encryption

* File and image sharing

* Read receipts and message timestamps

---

## License

This project is built for educational and portfolio purposes.