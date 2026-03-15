const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const http = require('http');
const {Server} = require('socket.io');
const cors = require('cors');
const db = require('./config/db');
const app = express();
const morgan = require('morgan');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: 'http://localhost:5173',
        methods: ['GET', 'POST', 'PUT']
    }
});

//middlewares 
app.use(morgan('dev'));
app.use(cors());
app.use(express.json());

//routes 
app.use('/api/notes', require('./routes/notes'));

io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('notes-updated', (note) => {      
        socket.broadcast.emit('notes-updated', note);
    });

    socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.id}`);
    });
});

db.query('select now()', (err, res) => {
    if(err){
        console.error('Error connecting to database:', err);
        process.exit(1);
    }else{
        console.log('Database connected successfully');
    }
});

server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});