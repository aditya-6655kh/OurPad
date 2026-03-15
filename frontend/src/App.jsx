import { useState, useEffect } from 'react'
import reactLogo from './assets/react.svg'
import viteLogo from '/vite.svg'
import {io} from "socket.io-client";
import './App.css'
import Editor from './components/Editor'

const socket = io('http://localhost:5000');

function App() {
  useEffect(() => {
    socket.on('connect', () => {
      console.log('Connected to server with ID:', socket.id);
    });

    return () => {
      socket.off('connect');
    }
  }, []);

  return (
    <>
      <div className='max-w-4xl mx-auto mt-10 p-4 font-sans'> 
        <h1 className='text-3xl font-bold text-grey-800 mb-6'>Welcome to OurPad</h1>
        <Editor socket={socket} />
      </div>
    </>
  );
}

export default App
